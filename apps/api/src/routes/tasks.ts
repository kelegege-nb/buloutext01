import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { findMergeTarget, TASK_TYPES } from '@bulou/shared';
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
import { computeSuspected, serializeTask, type TaskFull } from '../dto.js';
import {
  optionalString,
  parseDateInput,
  parseJsonArray,
  requireString,
} from '../util.js';

const TASK_INCLUDE = {
  course: true,
  confirms: { include: { member: true }, orderBy: { createdAt: 'asc' } },
  dones: true,
} satisfies Prisma.TaskInclude;

const TASK_TYPE_SET = new Set<string>(TASK_TYPES);

function formatNote(note: string | null, nickname: string): string | null {
  if (!note) return null;
  return note.startsWith(`${nickname}：`) ? note : `${nickname}：${note}`;
}

async function loadActiveTask(id: string): Promise<TaskFull> {
  const task = await prisma.task.findUnique({ where: { id }, include: TASK_INCLUDE });
  if (!task || task.status !== 'active') {
    throw new ApiError(404, 'TASK_NOT_FOUND', '任务不存在或已被删除');
  }
  return task;
}

async function loadTaskClass(task: TaskFull) {
  const cls = await prisma.class.findUnique({ where: { id: task.classId } });
  if (!cls) throw new ApiError(404, 'CLASS_NOT_FOUND', '班级不存在');
  return cls;
}

async function serializeForTask(task: TaskFull, meId: string, classId: string) {
  const [members, peers] = await Promise.all([
    prisma.member.findMany({ where: { classId } }),
    prisma.task.findMany({
      where: { classId, status: 'active' },
      select: { id: true, type: true, dueAt: true, course: { select: { name: true } } },
    }),
  ]);
  const suspected = computeSuspected(peers);
  return serializeTask(task, members, meId, members.length, suspected.has(task.id));
}

async function getTaskContext(req: Parameters<typeof requireMember>[0]) {
  const me = await requireMember(req);
  const task = await loadActiveTask(req.params.id);
  const cls = await loadTaskClass(task);
  assertInClass(me, cls);
  return { me, task, cls };
}

export const tasksRouter = Router();

tasksRouter.post(
  '/classes/:code/tasks',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const cls = await getClassByCode(req.params.code);
    assertInClass(me, cls);

    const courseId = requireString(req.body?.courseId, '课程', 40);
    const title = requireString(req.body?.title, '任务名', 60);
    const type = requireString(req.body?.type, '任务类型', 10);
    if (!TASK_TYPE_SET.has(type)) {
      throw new ApiError(400, 'VALIDATION', '任务类型不在允许范围内');
    }
    const dueAt = parseDateInput(req.body?.dueAt, '截止时间');
    const submitMethod = req.body?.submitMethod === 'offline' ? 'offline' : 'online';
    const submitLocation = optionalString(req.body?.submitLocation, 100);
    const noteInput = optionalString(req.body?.note, 200);
    const note = formatNote(noteInput, me.nickname);
    const rawText = optionalString(req.body?.rawText, 220) ?? `${title}（手动录入）`;

    const course = await prisma.course.findFirst({
      where: { id: courseId, classId: cls.id },
    });
    if (!course) {
      throw new ApiError(404, 'COURSE_NOT_FOUND', '课程不在这个班级的课表里');
    }

    // 同一成员十分钟内提交同一句话：直接忽略，不弹提示
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const duplicate = await prisma.confirm.findFirst({
      where: {
        memberId: me.id,
        rawText,
        createdAt: { gte: tenMinutesAgo },
        task: { classId: cls.id, status: 'active' },
      },
      orderBy: { createdAt: 'desc' },
      include: { task: { include: TASK_INCLUDE } },
    });
    if (duplicate) {
      const dto = await serializeForTask(duplicate.task, me.id, cls.id);
      ok(res, { task: dto, merged: false, ignored: true });
      return;
    }

    const existing = await prisma.task.findMany({
      where: { classId: cls.id, status: 'active' },
      include: TASK_INCLUDE,
    });
    const candidates = existing.map((task) => ({
      ...task,
      courseName: task.course.name,
    }));
    const target = findMergeTarget(
      { courseName: course.name, type, dueAt },
      candidates,
    );

    if (target) {
      await prisma.$transaction(async (tx) => {
        await tx.confirm.create({
          data: { taskId: target.id, memberId: me.id, rawText },
        });
        const confirms = await tx.confirm.findMany({
          where: { taskId: target.id },
          select: { memberId: true },
        });
        const distinct = new Set(confirms.map((confirm) => confirm.memberId)).size;
        const rawTexts = parseJsonArray<string>(target.rawTexts);
        if (!rawTexts.includes(rawText)) rawTexts.push(rawText);

        await tx.task.update({
          where: { id: target.id },
          data: {
            confirmCount: distinct,
            rawTexts: JSON.stringify(rawTexts),
          },
        });
      });

      const updated = await prisma.task.findUnique({
        where: { id: target.id },
        include: TASK_INCLUDE,
      });
      if (!updated) throw new ApiError(404, 'TASK_NOT_FOUND', '任务不存在');
      const dto = await serializeForTask(updated, me.id, cls.id);
      ok(res, { task: dto, merged: true, ignored: false });
      return;
    }

    const created = await prisma.task.create({
      data: {
        classId: cls.id,
        courseId: course.id,
        title,
        type,
        dueAt,
        submitMethod,
        submitLocation,
        note,
        status: 'active',
        rawTexts: JSON.stringify([rawText]),
        confirmCount: 1,
        createdBy: me.id,
        confirms: { create: { memberId: me.id, rawText } },
      },
      include: TASK_INCLUDE,
    });
    const dto = await serializeForTask(created, me.id, cls.id);
    ok(res, { task: dto, merged: false, ignored: false }, 201);
  }),
);

tasksRouter.get(
  '/tasks/:id',
  asyncRoute(async (req, res) => {
    const me = await requireMember(req);
    const task = await loadActiveTask(req.params.id);
    const cls = await loadTaskClass(task);
    assertInClass(me, cls);

    const dto = await serializeForTask(task, me.id, cls.id);
    const creator = isCreator(me, cls);
    ok(res, {
      task: dto,
      canEdit: creator || task.createdBy === me.id,
      canDelete: creator,
      isCreator: creator,
    });
  }),
);

tasksRouter.patch(
  '/tasks/:id',
  asyncRoute(async (req, res) => {
    const { me, task, cls } = await getTaskContext(req);

    const body = (req.body ?? {}) as Record<string, unknown>;
    const keys = Object.keys(body);
    const noteOnly = keys.length === 1 && keys[0] === 'note';
    const creator = isCreator(me, cls);
    if (!noteOnly && !creator && task.createdBy !== me.id) {
      throw new ApiError(403, 'FORBIDDEN', '只有录入者或创建者能修改任务内容');
    }

    const data: Prisma.TaskUncheckedUpdateInput = {};

    if (body.title !== undefined) {
      data.title = requireString(body.title, '任务名', 60);
    }
    if (body.type !== undefined) {
      const type = requireString(body.type, '任务类型', 10);
      if (!TASK_TYPE_SET.has(type)) {
        throw new ApiError(400, 'VALIDATION', '任务类型不在允许范围内');
      }
      data.type = type;
    }
    if (body.dueAt !== undefined) {
      data.dueAt = parseDateInput(body.dueAt, '截止时间');
    }
    if (body.courseId !== undefined) {
      const courseId = requireString(body.courseId, '课程', 40);
      const course = await prisma.course.findFirst({
        where: { id: courseId, classId: cls.id },
      });
      if (!course) {
        throw new ApiError(404, 'COURSE_NOT_FOUND', '课程不在这个班级的课表里');
      }
      data.courseId = course.id;
    }
    if (body.submitMethod !== undefined) {
      data.submitMethod = body.submitMethod === 'offline' ? 'offline' : 'online';
    }
    if (body.submitLocation !== undefined) {
      data.submitLocation = optionalString(body.submitLocation, 100);
    }
    if (body.note !== undefined) {
      data.note = formatNote(optionalString(body.note, 200), me.nickname);
    }

    const updated = await prisma.task.update({
      where: { id: task.id },
      data,
      include: TASK_INCLUDE,
    });
    const dto = await serializeForTask(updated, me.id, cls.id);
    ok(res, { task: dto });
  }),
);

tasksRouter.delete(
  '/tasks/:id',
  asyncRoute(async (req, res) => {
    const { me, task, cls } = await getTaskContext(req);
    if (!isCreator(me, cls)) {
      throw new ApiError(403, 'CREATOR_ONLY', '只有创建者能删除任务');
    }
    if (req.body?.confirm !== true) {
      throw new ApiError(400, 'NEED_CONFIRM', '删除需要二次确认');
    }

    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          classId: cls.id,
          actorId: me.id,
          action: 'task.delete',
          targetType: 'task',
          targetId: task.id,
          detail: JSON.stringify({ title: task.title, dueAt: task.dueAt.toISOString() }),
        },
      });
      await tx.task.update({
        where: { id: task.id },
        data: { status: 'deleted' },
      });
    });

    ok(res, { deleted: task.id });
  }),
);

tasksRouter.post(
  '/tasks/:id/done',
  asyncRoute(async (req, res) => {
    const { me, task, cls } = await getTaskContext(req);

    await prisma.done.upsert({
      where: { taskId_memberId: { taskId: task.id, memberId: me.id } },
      create: { taskId: task.id, memberId: me.id, doneAt: new Date() },
      update: {},
    });

    const [doneCount, memberCount] = await Promise.all([
      prisma.done.count({ where: { taskId: task.id } }),
      prisma.member.count({ where: { classId: cls.id } }),
    ]);

    ok(res, { doneCount, memberCount, myDone: true });
  }),
);

tasksRouter.delete(
  '/tasks/:id/done',
  asyncRoute(async (req, res) => {
    const { me, task, cls } = await getTaskContext(req);

    await prisma.done.deleteMany({ where: { taskId: task.id, memberId: me.id } });

    const [doneCount, memberCount] = await Promise.all([
      prisma.done.count({ where: { taskId: task.id } }),
      prisma.member.count({ where: { classId: cls.id } }),
    ]);

    ok(res, { doneCount, memberCount, myDone: false });
  }),
);

tasksRouter.put(
  '/tasks/:id/reminders',
  asyncRoute(async (req, res) => {
    const { me, task } = await getTaskContext(req);

    const offsetHours = Number(req.body?.offsetHours);
    if (![3, 24, 72].includes(offsetHours)) {
      throw new ApiError(400, 'VALIDATION', '提醒档位只能是 3、24、72 小时');
    }
    const fired = req.body?.fired === true;

    await prisma.reminder.upsert({
      where: {
        taskId_memberId_offsetHours: {
          taskId: task.id,
          memberId: me.id,
          offsetHours,
        },
      },
      create: {
        taskId: task.id,
        memberId: me.id,
        offsetHours,
        status: fired ? 'fired' : 'pending',
        firedAt: fired ? new Date() : null,
      },
      update: {
        status: fired ? 'fired' : 'pending',
        firedAt: fired ? new Date() : null,
      },
    });

    ok(res, { offsetHours, fired });
  }),
);

tasksRouter.post(
  '/tasks/:id/report',
  asyncRoute(async (req, res) => {
    const { me, task, cls } = await getTaskContext(req);
    const reason = requireString(req.body?.reason, '举报原因', 200);

    await prisma.auditLog.create({
      data: {
        classId: cls.id,
        actorId: me.id,
        action: 'task.report',
        targetType: 'task',
        targetId: task.id,
        detail: JSON.stringify({ reason, title: task.title }),
      },
    });

    ok(res, { reported: true });
  }),
);
