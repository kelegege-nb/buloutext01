import type { TaskType } from '@bulou/shared';

export interface ClassDto {
  id: string;
  code: string;
  name: string;
  school: string;
  termStart: string;
  termEnd: string;
  creatorNickname: string;
  createdAt: string;
}

export interface MemberDto {
  id: string;
  classId: string;
  nickname: string;
  avatarSeed: string;
  joinedAt: string;
  lastActiveAt: string;
}

export interface CourseDto {
  id: string;
  classId: string;
  name: string;
  teacher: string;
  location: string;
  color: string;
  weekday: number;
  startTime: string;
  endTime: string;
  weeks: number[];
}

export interface ConfirmDto {
  id: string;
  memberId: string;
  nickname: string;
  avatarSeed: string;
  rawText: string;
  createdAt: string;
}

export interface TaskDto {
  id: string;
  classId: string;
  courseId: string;
  courseName: string;
  courseColor: string;
  courseTeacher: string;
  courseLocation: string;
  title: string;
  type: TaskType;
  dueAt: string;
  submitMethod: string;
  submitLocation: string | null;
  note: string | null;
  status: string;
  rawTexts: string[];
  confirmCount: number;
  confirms: ConfirmDto[];
  doneCount: number;
  memberCount: number;
  myDone: boolean;
  createdBy: string;
  createdByNickname: string;
  createdAt: string;
  updatedAt: string;
  suspectedDuplicate: boolean;
  /** 前端本地待同步任务专用 */
  pending?: boolean;
  localId?: string;
}

export interface BootstrapDto {
  class: ClassDto;
  me: MemberDto;
  members: MemberDto[];
  courses: CourseDto[];
  tasks: TaskDto[];
  serverNow: string;
}

export interface JoinDto {
  class: ClassDto;
  member: MemberDto;
}

export interface TaskPayload {
  courseId: string;
  title: string;
  type: TaskType;
  dueAt: string;
  submitMethod: 'online' | 'offline';
  submitLocation?: string | null;
  note?: string | null;
  rawText: string;
}

export interface CreateTaskResult {
  task: TaskDto;
  merged: boolean;
  ignored: boolean;
}

export interface DoneResult {
  doneCount: number;
  memberCount: number;
  myDone: boolean;
}

export interface WeeklyReportDto {
  weekLabel: string;
  range: { start: string; end: string };
  myCompleted: number;
  overdue: number;
  classAverage: number;
  streakWeeks: number;
  memberCount: number;
  taskCount: number;
  className: string;
  classCode: string;
}

export interface AuditLogDto {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown>;
  actorId: string;
  actorNickname: string;
  createdAt: string;
}

export interface CourseInput {
  name: string;
  teacher?: string;
  location?: string;
  weekday: number;
  startTime: string;
  endTime: string;
  weeks?: number[];
}

export interface ImportCourseResult {
  created: number;
  skipped: number;
  courses: CourseDto[];
}
