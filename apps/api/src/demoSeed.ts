import { prisma } from './db.js';
import { colorForId, makeAvatarSeed } from './util.js';

export const DEMO_CLASS_CODE = '202601';

/**
 * 示例班级。服务启动时若不存在会自动创建；`npm run db:seed` 会强制重建。
 * 目的只有一个：评审打开页面就能看到有数据的看板，而不是空状态。
 */
export async function ensureDemoClass(reset = false): Promise<void> {
  const existing = await prisma.class.findUnique({ where: { code: DEMO_CLASS_CODE } });
  if (existing && !reset) return;

  if (existing) {
    // 先按依赖顺序清掉，避免 SQLite 外键在级联删除时先删 Course 后删 Task
    await prisma.auditLog.deleteMany({ where: { classId: existing.id } });
    await prisma.reminder.deleteMany({ where: { task: { classId: existing.id } } });
    await prisma.done.deleteMany({ where: { task: { classId: existing.id } } });
    await prisma.confirm.deleteMany({ where: { task: { classId: existing.id } } });
    await prisma.task.deleteMany({ where: { classId: existing.id } });
    await prisma.course.deleteMany({ where: { classId: existing.id } });
    await prisma.member.deleteMany({ where: { classId: existing.id } });
    await prisma.class.delete({ where: { id: existing.id } });
  }

  const now = new Date();
  const academicYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const termStart = new Date(academicYear, 8, 1);
  const termEnd = new Date(academicYear + 1, 0, 20);

  const cls = await prisma.class.create({
    data: {
      code: DEMO_CLASS_CODE,
      name: '软件 2301',
      school: '示例大学',
      termStart,
      termEnd,
      creatorNickname: '学委',
    },
  });

  const nicknames = [
    '学委',
    '林一',
    '陈二',
    '周叁',
    '吴肆',
    '郑伍',
    '孙陆',
    '钱柒',
    '赵八',
    '许九',
    '何十',
    '罗十一',
  ];

  const members = [];
  for (let index = 0; index < nicknames.length; index += 1) {
    const nickname = nicknames[index];
    const member = await prisma.member.create({
      data: {
        classId: cls.id,
        nickname,
        avatarSeed: makeAvatarSeed(nickname),
        joinedAt: new Date(now.getTime() - (nicknames.length - index) * 2 * 86_400_000),
      },
    });
    members.push(member);
  }
  const memberByNickname = new Map(members.map((member) => [member.nickname, member]));
  const creator = memberByNickname.get('学委');
  if (!creator) throw new Error('示例班级缺少创建者');

  const courseDefs = [
    { name: '高等数学', teacher: '陈老师', location: 'A301', weekday: 3, startTime: '08:00', endTime: '09:40' },
    { name: '大学物理', teacher: '周老师', location: 'B204', weekday: 2, startTime: '10:00', endTime: '11:40' },
    { name: '大学英语', teacher: '李老师', location: 'C102', weekday: 4, startTime: '14:00', endTime: '15:40' },
    { name: '数据结构', teacher: '王老师', location: 'A405', weekday: 5, startTime: '08:00', endTime: '09:40' },
    { name: '线性代数', teacher: '赵老师', location: 'A302', weekday: 3, startTime: '10:00', endTime: '11:40' },
    { name: '概率论与数理统计', teacher: '孙老师', location: 'B301', weekday: 5, startTime: '14:00', endTime: '15:40' },
    { name: '马克思主义基本原理', teacher: '吴老师', location: 'D201', weekday: 1, startTime: '14:00', endTime: '15:40' },
    { name: '程序设计基础', teacher: '郑老师', location: '机房 3', weekday: 2, startTime: '14:00', endTime: '15:40' },
    { name: '大学体育', teacher: '钱老师', location: '操场', weekday: 4, startTime: '10:00', endTime: '11:40' },
  ];

  const courses = [];
  for (const def of courseDefs) {
    const created = await prisma.course.create({
      data: {
        classId: cls.id,
        name: def.name,
        teacher: def.teacher,
        location: def.location,
        color: '#6E9BD1',
        weekday: def.weekday,
        startTime: def.startTime,
        endTime: def.endTime,
        weeks: '[]',
      },
    });
    courses.push(
      await prisma.course.update({
        where: { id: created.id },
        data: { color: colorForId(created.id) },
      }),
    );
  }
  const courseByName = new Map(courses.map((course) => [course.name, course]));

  const at = (dayOffset: number, hour: number, minute = 0): Date =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, minute, 0, 0);
  const plusHours = (hours: number): Date => new Date(now.getTime() + hours * 3_600_000);

  const taskDefs = [
    {
      course: '高等数学',
      title: '高数作业',
      type: '作业',
      dueAt: plusHours(2.2),
      rawTexts: ['今晚交高数作业', '高数作业今晚截止', '高数作业今晚交'],
      confirms: ['学委', '林一', '陈二'],
      dones: ['林一', '陈二', '周叁', '吴肆', '郑伍', '孙陆', '钱柒', '赵八'],
      submitMethod: 'online',
      submitLocation: '学习通',
      note: '第三章习题，老师说要写过程，不要只写答案。',
    },
    {
      course: '大学英语',
      title: '英语作文',
      type: '作文',
      dueAt: plusHours(19),
      rawTexts: ['明天晚上英语作文截止', '英语作文明晚截止'],
      confirms: ['陈二', '周叁'],
      dones: ['林一', '陈二', '吴肆', '钱柒', '许九'],
      submitMethod: 'online',
      submitLocation: '批改网',
      note: null,
    },
    {
      course: '大学物理',
      title: '大物实验报告',
      type: '实验报告',
      dueAt: at(2, 23, 59),
      rawTexts: ['后天交大物实验报告', '大物实验报告后天截止'],
      confirms: ['周叁', '吴肆'],
      dones: ['学委', '周叁', '郑伍', '何十'],
      submitMethod: 'offline',
      submitLocation: '实验楼 302',
      note: '老师说可以延到周五，报告在实验室 302 打印。',
    },
    {
      course: '数据结构',
      title: '数据结构课程设计',
      type: '课程设计',
      dueAt: at(6, 23, 59),
      rawTexts: ['下周三交数据结构课程设计'],
      confirms: ['吴肆'],
      dones: ['郑伍'],
      submitMethod: 'online',
      submitLocation: 'OJ 系统',
      note: null,
    },
    {
      course: '线性代数',
      title: '线代作业',
      type: '作业',
      dueAt: at(-1, 23, 59),
      rawTexts: ['本周一交线代作业', '线代作业周一截止'],
      confirms: ['林一', '郑伍'],
      dones: ['学委', '林一', '陈二', '周叁', '吴肆', '郑伍', '孙陆', '钱柒', '赵八'],
      submitMethod: 'online',
      submitLocation: '雨课堂',
      note: null,
    },
    {
      course: '概率论与数理统计',
      title: '概率论作业',
      type: '作业',
      dueAt: at(1, 23, 59),
      rawTexts: ['明天晚上概率论作业', '概率论作业明晚交'],
      confirms: ['孙陆'],
      dones: ['学委', '孙陆', '钱柒', '赵八', '许九', '何十'],
      submitMethod: 'offline',
      submitLocation: '课代表收',
      note: null,
    },
    {
      course: '马克思主义基本原理',
      title: '马原论文',
      type: '论文',
      dueAt: at(4, 23, 59),
      rawTexts: ['这周日交马原论文'],
      confirms: ['钱柒', '赵八'],
      dones: ['赵八', '许九', '何十'],
      submitMethod: 'online',
      submitLocation: '邮箱',
      note: null,
    },
    {
      course: '大学体育',
      title: '体育论文',
      type: '论文',
      dueAt: at(9, 23, 59),
      rawTexts: ['下下周交体育论文'],
      confirms: ['许九'],
      dones: ['许九', '何十'],
      submitMethod: 'online',
      submitLocation: '体育部邮箱',
      note: null,
    },
    {
      course: '程序设计基础',
      title: '程设上机',
      type: '上机',
      dueAt: at(1, 14, 0),
      rawTexts: ['明天下午交程设上机'],
      confirms: ['何十'],
      dones: ['林一', '陈二', '周叁', '吴肆', '郑伍', '何十', '罗十一'],
      submitMethod: 'offline',
      submitLocation: '机房 3',
      note: null,
    },
    {
      course: '大学物理',
      title: '大物测验',
      type: '测验',
      dueAt: at(1, 10, 0),
      rawTexts: ['明天上午大物测验'],
      confirms: ['罗十一'],
      dones: ['学委', '林一', '陈二', '周叁', '吴肆', '郑伍', '孙陆', '钱柒', '赵八', '许九'],
      submitMethod: 'offline',
      submitLocation: 'B204',
      note: '随堂测验，带计算器。',
    },
  ] as const;

  const tasks = [];
  for (let index = 0; index < taskDefs.length; index += 1) {
    const def = taskDefs[index];
    const course = courseByName.get(def.course);
    if (!course) throw new Error(`示例课表缺少课程：${def.course}`);

    const createdAt = new Date(now.getTime() - (taskDefs.length - index) * 6 * 3_600_000);
    const confirmMembers = def.confirms
      .map((nickname) => memberByNickname.get(nickname))
      .filter((member): member is NonNullable<typeof member> => Boolean(member));
    const distinctConfirmers = new Set(confirmMembers.map((member) => member.id));

    const task = await prisma.task.create({
      data: {
        classId: cls.id,
        courseId: course.id,
        title: def.title,
        type: def.type,
        dueAt: def.dueAt,
        submitMethod: def.submitMethod,
        submitLocation: def.submitLocation,
        note: def.note,
        status: 'active',
        rawTexts: JSON.stringify([...def.rawTexts]),
        confirmCount: distinctConfirmers.size,
        createdBy: confirmMembers[0]?.id ?? creator.id,
        createdAt,
      },
    });

    if (confirmMembers.length) {
      await prisma.confirm.createMany({
        data: confirmMembers.map((member, confirmIndex) => ({
          taskId: task.id,
          memberId: member.id,
          rawText: def.rawTexts[confirmIndex] ?? def.rawTexts[0],
          createdAt: new Date(createdAt.getTime() + (confirmIndex + 1) * 20 * 60_000),
        })),
      });
    }

    const doneMembers = def.dones
      .map((nickname) => memberByNickname.get(nickname))
      .filter((member) => member !== undefined);

    if (doneMembers.length) {
      await prisma.done.createMany({
        data: doneMembers.map((member, doneIndex) => ({
          taskId: task.id,
          memberId: member.id,
          // 统一放在最近几小时，保证周报打开就有“本周完成”的数字
          doneAt: new Date(now.getTime() - (doneIndex + 1) * 18 * 60_000),
        })),
      });
    }

    tasks.push(task);
  }

  // 一条已删除任务 + 审计日志，用来展示 FR-08 的“记录是谁删的”
  const deletedTask = await prisma.task.create({
    data: {
      classId: cls.id,
      courseId: courseByName.get('高等数学')!.id,
      title: '高数第三章作业',
      type: '作业',
      dueAt: at(-3, 23, 59),
      submitMethod: 'online',
      submitLocation: '学习通',
      note: null,
      status: 'deleted',
      rawTexts: JSON.stringify(['上周五交高数第三章作业']),
      confirmCount: 1,
      createdBy: creator.id,
      createdAt: new Date(now.getTime() - 5 * 86_400_000),
    },
  });

  await prisma.auditLog.create({
    data: {
      classId: cls.id,
      actorId: creator.id,
      action: 'task.delete',
      targetType: 'task',
      targetId: deletedTask.id,
      detail: JSON.stringify({ title: deletedTask.title, dueAt: deletedTask.dueAt.toISOString() }),
      createdAt: new Date(now.getTime() - 4 * 86_400_000),
    },
  });

  // 一条举报记录，创建者可以在班级页看到
  const reported = tasks[1];
  if (reported) {
    const reporter = memberByNickname.get('林一') ?? creator;
    await prisma.auditLog.create({
      data: {
        classId: cls.id,
        actorId: reporter.id,
        action: 'task.report',
        targetType: 'task',
        targetId: reported.id,
        detail: JSON.stringify({
          reason: '截止时间好像和老师说的不一致',
          title: reported.title,
        }),
        createdAt: new Date(now.getTime() - 2 * 3_600_000),
      },
    });
  }
}
