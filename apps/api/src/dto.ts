import type { Class, Course, Done, Member, Task } from '@prisma/client';
import { parseJsonArray } from './util.js';

export interface ConfirmWithMember {
  id: string;
  taskId: string;
  memberId: string;
  rawText: string;
  createdAt: Date;
  member: Member;
}

export type TaskFull = Task & {
  course: Course;
  confirms: ConfirmWithMember[];
  dones: Done[];
};

export interface TaskDto {
  id: string;
  classId: string;
  courseId: string;
  courseName: string;
  courseColor: string;
  courseTeacher: string;
  courseLocation: string;
  title: string;
  type: string;
  dueAt: string;
  submitMethod: string;
  submitLocation: string | null;
  note: string | null;
  status: string;
  rawTexts: string[];
  confirmCount: number;
  confirms: Array<{
    id: string;
    memberId: string;
    nickname: string;
    avatarSeed: string;
    rawText: string;
    createdAt: string;
  }>;
  doneCount: number;
  memberCount: number;
  myDone: boolean;
  createdBy: string;
  createdByNickname: string;
  createdAt: string;
  updatedAt: string;
  suspectedDuplicate: boolean;
}

export function serializeClass(cls: Class) {
  return {
    id: cls.id,
    code: cls.code,
    name: cls.name,
    school: cls.school,
    termStart: cls.termStart.toISOString(),
    termEnd: cls.termEnd.toISOString(),
    creatorNickname: cls.creatorNickname,
    createdAt: cls.createdAt.toISOString(),
  };
}

export function serializeMember(member: Member) {
  return {
    id: member.id,
    classId: member.classId,
    nickname: member.nickname,
    avatarSeed: member.avatarSeed,
    joinedAt: member.joinedAt.toISOString(),
    lastActiveAt: member.lastActiveAt.toISOString(),
  };
}

export function serializeCourse(course: Course) {
  return {
    id: course.id,
    classId: course.classId,
    name: course.name,
    teacher: course.teacher,
    location: course.location,
    color: course.color,
    weekday: course.weekday,
    startTime: course.startTime,
    endTime: course.endTime,
    weeks: parseJsonArray<number>(course.weeks),
  };
}

export function serializeTask(
  task: TaskFull,
  members: Member[],
  meId: string,
  memberCount: number,
  suspected: boolean,
): TaskDto {
  const memberMap = new Map(members.map((member) => [member.id, member]));
  const distinctConfirmers = new Set(task.confirms.map((confirm) => confirm.memberId));
  const confirmCount = distinctConfirmers.size || task.confirmCount;

  const rawTexts = Array.from(
    new Set(
      [...parseJsonArray<string>(task.rawTexts), ...task.confirms.map((confirm) => confirm.rawText)]
        .map((text) => text.trim())
        .filter(Boolean),
    ),
  );

  return {
    id: task.id,
    classId: task.classId,
    courseId: task.courseId,
    courseName: task.course.name,
    courseColor: task.course.color,
    courseTeacher: task.course.teacher,
    courseLocation: task.course.location,
    title: task.title,
    type: task.type,
    dueAt: task.dueAt.toISOString(),
    submitMethod: task.submitMethod,
    submitLocation: task.submitLocation,
    note: task.note,
    status: task.status,
    rawTexts,
    confirmCount,
    confirms: [...task.confirms]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((confirm) => {
        const member = memberMap.get(confirm.memberId);
        return {
          id: confirm.id,
          memberId: confirm.memberId,
          nickname: member?.nickname ?? '已离开的成员',
          avatarSeed: member?.avatarSeed ?? '0',
          rawText: confirm.rawText,
          createdAt: confirm.createdAt.toISOString(),
        };
      }),
    doneCount: task.dones.length,
    memberCount,
    myDone: task.dones.some((done) => done.memberId === meId),
    createdBy: task.createdBy,
    createdByNickname: memberMap.get(task.createdBy)?.nickname ?? '已离开的成员',
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    suspectedDuplicate: suspected,
  };
}

export interface SuspectInput {
  id: string;
  type: string;
  dueAt: Date;
  course: { name: string };
}

/**
 * 同课程 + 同类型 + 任意两条时间差超过 24 小时 → 整组标“疑似重复”。
 * 只读时计算，不写数据库，保持 Task 表字段不变。
 */
export function computeSuspected(tasks: SuspectInput[]): Set<string> {
  const groups = new Map<string, SuspectInput[]>();
  for (const task of tasks) {
    const key = `${task.course.name}::${task.type}`;
    const list = groups.get(key) ?? [];
    list.push(task);
    groups.set(key, list);
  }

  const result = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const times = group.map((task) => task.dueAt.getTime());
    const span = Math.max(...times) - Math.min(...times);
    if (span > 24 * 3_600_000) {
      for (const task of group) result.add(task.id);
    }
  }
  return result;
}
