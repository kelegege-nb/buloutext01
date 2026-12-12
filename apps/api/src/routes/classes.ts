import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import {
  ApiError,
  assertInClass,
  asyncRoute,
  getClassByCode,
  isCreator,
  ok,
  requireMember,
} from '../http.js';
import {
  computeSuspected,
  serializeClass,
  serializeCourse,
  serializeMember,
  serializeTask,
} from '../dto.js';
import {
  addDays,
  colorForId,
  isSixDigitCode,
  isoWeekNumber,
  makeAvatarSeed,
  optionalString,
  parseDateInput,
  parseJsonObject,
  requireString,
  startOfWeek,
} from '../util.js';

const TASK_INCLUDE = {
  course: true,
  confirms: { include: { member: true }, orderBy: { createdAt: 'asc' } },
  dones: true,
} satisfies Prisma.TaskInclude;

async function generateCode(): Promise<string> {
  for (let i = 0; i < 30; i += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const exists = await prisma.class.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  throw new ApiError(500, 'CODE_FAILED', '班级码生成失败，请重试');
}

function isUniqueError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

function isValidTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function parseCourseBody(body: unknown) {
  const data = (body ?? {}) as Record<string, unknown>;
  const name = requireString(data.name, '课程名', 30);
  const teacher = optionalString(data.teacher, 20) ?? '';
  const location = optionalString(data.location, 30) ?? '';
  const weekday = Number(data.weekday);
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
    throw new ApiError(400, 'VALIDATION', '星期要是 1 到 7');
  }
  const startTime = requireString(data.startTime, '开始时间', 5);
  const endTime = requireString(data.endTime, '结束时间', 5);
  if (!isValidTime(startTime) || !isValidTime(endTime)) {
    throw new ApiError(400, 'VALIDATION', '时间要写成 08:00 这种格式');
  }
  if (startTime >= endTime) {
    throw new ApiError(400, 'VALIDATION', '下课时间要晚于上课时间');
  }
  const weeks = Array.isArray(data.weeks)
    ? data.weeks
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 1 && value <= 30)
    : [];
  return { name, teacher, location, weekday, startTime, endTime, weeks };
}

async function loadClassData(classId: string) {
  const [members, courses, tasks] = await Promise.all([
    prisma.member.findMany({ where: { classId }, orderBy: { joinedAt: 'asc' } }),
    prisma.course.findMany({
      where: { classId },
      orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
    }),
    prisma.task.findMany({
      where: { classId, status: 'active' },
      include: TASK_INCLUDE,
      orderBy: { dueAt: 'asc' },
    }),
  ]);
  return { members, courses, tasks };
}

export const classesRouter = Router();

classesRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const name = requireString(req.body?.name, '班级名称', 40);
    const school = requireString(req.body?.school, '学校', 40);
    const nickname = requireString(req.body?.nickname, '昵称', 20);
    const termStart = parseDateInput(req.body?.termStart, '学期开始');
    const termEnd = parseDateInput(req.body?.termEnd, '学期结束');
    if (termEnd <= termStart) {
      throw new ApiError(400, 'VALIDATION', '学期结束要晚于学期开始');
    }

    const code = await generateCode();
    const result = await prisma.$transaction(async (tx) => {
      const cls = await tx.class.create({
        data: {
          code,
          name,
          school,
          termStart,
          termEnd,
          creatorNickname: nickname,
        },
      });
      const member = await tx.member.create({
        data: {
          classId: cls.id,
          nickname,
          avatarSeed: makeAvatarSeed(nickname),
        },
      });
      return { cls, member };
    });

    ok(
      res,
      { class: serializeClass(result.cls), member: serializeMember(result.member) },
      201,
    );
  }),
);

classesRouter.post(
  '/join',
  asyncRoute(async (req, res) => {
    const code = requireString(req.body?.code, '班级码', 6);
    if (!isSixDigitCode(code)) {
      throw new ApiError(400, 'BAD_CODE', '班级码是六位数字');
    }
    const nickname = requireString(req.body?.nickname, '昵称', 20);
    const cls = await getClassByCode(code);

    let member = await prisma.member.findUnique({
      where: { classId_nickname: { classId: cls.id, nickname } },
    });

    if (member) {
      member = await prisma.member.update({
        where: { id: member.id },
        data: { lastActiveAt: new Date() },
      });
    } else {
      const count = await prisma.member.count({ where: { classId: cls.id } });
      if (count >= 200) {
        throw new ApiError(400, 'CLASS_FULL', '班级人数已满 200 人，请联系创建者');
      }
      try {
        member = await prisma.member.create({
          data: { classId: cls.id, nickname, avatarSeed: makeAvatarSeed(nickname) },
        });
      } catch (error) {
        if (!isUniqueError(error)) throw error;
        member = await prisma.member.findUnique({
          where: { classId_nickname: { classId: cls.id, nickname } },
        });
        if (!member) throw error;
      }
    }

    ok(res, { class: serializeClass(cls), member: serializeMember(member) });
  }),
);

classesRouter.get(
  '/:code/bootstrap',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);

    await prisma.member.update({
      where: { id: me.id },
      data: { lastActiveAt: new Date() },
    });

    const { members, courses, tasks } = await loadClassData(cls.id);
    const suspected = computeSuspected(tasks);

    ok(res, {
      class: serializeClass(cls),
      me: serializeMember(me),
      members: members.map((member) => serializeMember(member)),
      courses: courses.map((course) => serializeCourse(course)),
      tasks: tasks.map((task) =>
        serializeTask(task, members, me.id, members.length, suspected.has(task.id)),
      ),
      serverNow: new Date().toISOString(),
    });
  }),
);

classesRouter.get(
  '/:code/tasks',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);

    const [members, tasks] = await Promise.all([
      prisma.member.findMany({ where: { classId: cls.id } }),
      prisma.task.findMany({
        where: { classId: cls.id, status: 'active' },
        include: TASK_INCLUDE,
        orderBy: { dueAt: 'asc' },
      }),
    ]);
    const suspected = computeSuspected(tasks);

    ok(res, {
      tasks: tasks.map((task) =>
        serializeTask(task, members, me.id, members.length, suspected.has(task.id)),
      ),
      serverNow: new Date().toISOString(),
    });
  }),
);

classesRouter.post(
  '/:code/courses',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);

    const data = parseCourseBody(req.body);
    const existing = await prisma.course.findUnique({
      where: {
        classId_name_weekday_startTime: {
          classId: cls.id,
          name: data.name,
          weekday: data.weekday,
          startTime: data.startTime,
        },
      },
    });
    if (existing) {
      throw new ApiError(409, 'COURSE_EXISTS', '这门课这个时段已经在课表里了');
    }

    const created = await prisma.course.create({
      data: {
        classId: cls.id,
        name: data.name,
        teacher: data.teacher,
        location: data.location,
        color: '#6E9BD1',
        weekday: data.weekday,
        startTime: data.startTime,
        endTime: data.endTime,
        weeks: JSON.stringify(data.weeks),
      },
    });
    const colored = await prisma.course.update({
      where: { id: created.id },
      data: { color: colorForId(created.id) },
    });

    ok(res, { course: serializeCourse(colored) }, 201);
  }),
);

classesRouter.post(
  '/:code/courses/import',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) throw new ApiError(400, 'VALIDATION', '没有可导入的课表行');
    if (rows.length > 100) throw new ApiError(400, 'VALIDATION', '一次最多导入 100 行');

    const existingCourses = await prisma.course.findMany({
      where: { classId: cls.id },
      select: { name: true, weekday: true, startTime: true },
    });
    const existingKeys = new Set(
      existingCourses.map((course) => `${course.name}::${course.weekday}::${course.startTime}`),
    );

    let created = 0;
    let skipped = 0;
    const createdCourses = [];

    for (let index = 0; index < rows.length; index += 1) {
      let data: ReturnType<typeof parseCourseBody>;
      try {
        data = parseCourseBody(rows[index]);
      } catch (error) {
        if (error instanceof ApiError) {
          throw new ApiError(400, 'VALIDATION', `第 ${index + 1} 行：${error.message}`);
        }
        throw error;
      }

      const key = `${data.name}::${data.weekday}::${data.startTime}`;
      if (existingKeys.has(key)) {
        skipped += 1;
        continue;
      }

      const course = await prisma.course.create({
        data: {
          classId: cls.id,
          name: data.name,
          teacher: data.teacher,
          location: data.location,
          color: '#6E9BD1',
          weekday: data.weekday,
          startTime: data.startTime,
          endTime: data.endTime,
          weeks: JSON.stringify(data.weeks),
        },
      });
      const colored = await prisma.course.update({
        where: { id: course.id },
        data: { color: colorForId(course.id) },
      });
      createdCourses.push(colored);
      existingKeys.add(key);
      created += 1;
    }

    ok(res, {
      created,
      skipped,
      courses: createdCourses.map((course) => serializeCourse(course)),
    });
  }),
);

classesRouter.patch(
  '/:code',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);
    if (!isCreator(me, cls)) {
      throw new ApiError(403, 'CREATOR_ONLY', '只有创建者能修改班级信息');
    }

    const data: {
      name?: string;
      school?: string;
      termStart?: Date;
      termEnd?: Date;
    } = {};

    if (req.body?.name !== undefined) data.name = requireString(req.body.name, '班级名称', 40);
    if (req.body?.school !== undefined) data.school = requireString(req.body.school, '学校', 40);
    if (req.body?.termStart !== undefined) data.termStart = parseDateInput(req.body.termStart, '学期开始');
    if (req.body?.termEnd !== undefined) data.termEnd = parseDateInput(req.body.termEnd, '学期结束');

    const nextStart = data.termStart ?? cls.termStart;
    const nextEnd = data.termEnd ?? cls.termEnd;
    if (nextEnd <= nextStart) {
      throw new ApiError(400, 'VALIDATION', '学期结束要晚于学期开始');
    }

    const updated = await prisma.class.update({ where: { id: cls.id }, data });
    ok(res, { class: serializeClass(updated) });
  }),
);

classesRouter.delete(
  '/:code/members/:memberId',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);
    if (!isCreator(me, cls)) {
      throw new ApiError(403, 'CREATOR_ONLY', '只有创建者能移除成员');
    }
    if (req.params.memberId === me.id) {
      throw new ApiError(400, 'CANNOT_KICK_SELF', '不能移除自己');
    }

    const target = await prisma.member.findFirst({
      where: { id: req.params.memberId, classId: cls.id },
    });
    if (!target) throw new ApiError(404, 'MEMBER_NOT_FOUND', '成员不存在');
    if (target.nickname === cls.creatorNickname) {
      throw new ApiError(400, 'CANNOT_KICK_CREATOR', '不能移除创建者');
    }

    await prisma.$transaction(async (tx) => {
      const affected = await tx.task.findMany({
        where: { classId: cls.id, status: 'active', confirms: { some: { memberId: target.id } } },
        select: { id: true, createdBy: true },
      });

      await tx.auditLog.create({
        data: {
          classId: cls.id,
          actorId: me.id,
          action: 'member.kick',
          targetType: 'member',
          targetId: target.id,
          detail: JSON.stringify({ nickname: target.nickname }),
        },
      });

      await tx.member.delete({ where: { id: target.id } });

      for (const task of affected) {
        const confirms = await tx.confirm.findMany({
          where: { taskId: task.id },
          select: { memberId: true },
        });
        const distinct = new Set(confirms.map((confirm) => confirm.memberId)).size;
        const stillThere = await tx.task.findUnique({
          where: { id: task.id },
          select: { createdBy: true, status: true },
        });
        if (!stillThere || stillThere.status !== 'active') continue;

        if (stillThere.createdBy === target.id && distinct === 0) {
          await tx.task.update({
            where: { id: task.id },
            data: { status: 'deleted', confirmCount: 0 },
          });
        } else {
          await tx.task.update({
            where: { id: task.id },
            data: { confirmCount: distinct },
          });
        }
      }
    });

    ok(res, { removed: target.id });
  }),
);

classesRouter.get(
  '/:code/audit',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);
    if (!isCreator(me, cls)) {
      throw new ApiError(403, 'CREATOR_ONLY', '只有创建者能查看操作记录');
    }

    const logs = await prisma.auditLog.findMany({
      where: { classId: cls.id },
      include: { actor: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    ok(res, {
      logs: logs.map((log) => ({
        id: log.id,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        detail: parseJsonObject(log.detail),
        actorId: log.actorId,
        actorNickname: log.actor.nickname,
        createdAt: log.createdAt.toISOString(),
      })),
    });
  }),
);

classesRouter.get(
  '/:code/report/weekly',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);

    const now = new Date();
    const requested = req.query.weekStart ? new Date(String(req.query.weekStart)) : now;
    if (Number.isNaN(requested.getTime())) {
      throw new ApiError(400, 'VALIDATION', 'weekStart 不是有效日期');
    }
    const weekStart = startOfWeek(requested);
    const weekEnd = addDays(weekStart, 7);

    const [memberCount, tasks] = await Promise.all([
      prisma.member.count({ where: { classId: cls.id } }),
      prisma.task.findMany({
        where: { classId: cls.id, status: 'active' },
        include: { dones: true },
      }),
    ]);

    const inWeek = tasks.filter((task) => task.dueAt >= weekStart && task.dueAt < weekEnd);

    const myCompleted = tasks.reduce((count, task) => {
      return (
        count +
        task.dones.filter(
          (done) => done.memberId === me.id && done.doneAt >= weekStart && done.doneAt < weekEnd,
        ).length
      );
    }, 0);

    const overdue = tasks.filter(
      (task) => task.dueAt < now && !task.dones.some((done) => done.memberId === me.id),
    ).length;

    const totalDone = inWeek.reduce((sum, task) => sum + task.dones.length, 0);
    const classAverage =
      inWeek.length && memberCount
        ? Math.round((totalDone / (inWeek.length * memberCount)) * 100)
        : 0;

    // 连续未逾期周数：从本周往前推，遇到“有任务且当时没交”的周就停。
    let streakWeeks = 0;
    for (let index = 0; index < 26; index += 1) {
      const start = addDays(weekStart, -7 * index);
      const end = addDays(start, 7);
      const weekTasks = tasks.filter((task) => task.dueAt >= start && task.dueAt < end);
      if (!weekTasks.length) break;

      const hasOverdue = weekTasks.some((task) => {
        const myDone = task.dones.find((done) => done.memberId === me.id);
        if (index === 0) {
          return task.dueAt < now && !myDone;
        }
        return !myDone || myDone.doneAt >= end;
      });
      if (hasOverdue) break;
      streakWeeks += 1;
    }

    ok(res, {
      weekLabel: `第 ${isoWeekNumber(weekStart)} 周`,
      range: { start: weekStart.toISOString(), end: weekEnd.toISOString() },
      myCompleted,
      overdue,
      classAverage,
      streakWeeks,
      memberCount,
      taskCount: inWeek.length,
      className: cls.name,
      classCode: cls.code,
    });
  }),
);
