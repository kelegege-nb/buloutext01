/**
 * 「不漏」共享领域类型。
 * 字段名与数据库模型保持一致：Task 用 type / dueAt / courseId / title，不另造别名。
 */

export const TASK_TYPES = [
  '作业',
  '实验报告',
  '论文',
  '作文',
  '预习',
  '复习',
  '小组展示',
  '上机',
  '测验',
  '考试',
  '课程设计',
  '读书笔记',
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export const SUBMIT_METHODS = ['online', 'offline'] as const;
export type SubmitMethod = (typeof SUBMIT_METHODS)[number];

/** 解析器只依赖课程的最小子集，方便前后端共用与单测。 */
export interface CourseLike {
  id: string;
  classId?: string;
  name: string;
  teacher?: string | null;
  location?: string | null;
  color?: string | null;
  /** 1=周一 … 7=周日 */
  weekday: number;
  startTime: string;
  endTime: string;
}

export interface ParseContext {
  /** 注入当前时间，测试固定为 2026-12-01 09:30 */
  now: Date;
  courses: CourseLike[];
}

export interface ParseEntities {
  courseId: string | null;
  courseName: string | null;
  /** 原句里实际出现的课程写法，例如“高数”“C语言” */
  courseSurface: string | null;
  /** 课程词典没命中时回捞出的候选词，例如“光学” */
  courseRaw: string | null;
  type: TaskType | null;
  /** 是否由“交/截止”等动词推断为作业 */
  typeInferred: boolean;
  title: string | null;
  dueAt: string | null;
  timeRaw: string | null;
}

export type ParseErrorCode = 'TOO_VAGUE' | 'TIME_MISSING' | null;

export interface ParseResult {
  status: 'ready' | 'needs_confirm' | 'reject';
  /** 0~1，展示时保留两位 */
  confidence: number;
  scores: { course: number; type: number; time: number };
  entities: ParseEntities;
  weakFields: Array<'course' | 'type' | 'time'>;
  pastDate: boolean;
  errorCode: ParseErrorCode;
  message: string | null;
}

export type UrgencyLevel = 'calm' | 'near' | 'tense' | 'critical' | 'overdue';

export interface UrgencyInfo {
  level: UrgencyLevel;
  label: '从容' | '临近' | '紧张' | '告急' | '逾期';
  color: string;
  hoursLeft: number;
  isOverdue: boolean;
}

export interface MergeComparable {
  id?: string;
  courseName: string;
  type: string;
  dueAt: Date | string;
}
