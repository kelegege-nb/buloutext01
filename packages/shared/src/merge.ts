import type { MergeComparable } from './types.js';

const HOUR = 3_600_000;

function normalizeCourseName(name: string): string {
  return name.replace(/\s+/g, '').toLowerCase();
}

function toTime(value: Date | string): number {
  return (typeof value === 'string' ? new Date(value) : value).getTime();
}

/**
 * 去重合并：课程相同 + 类型相同 + 截止时间相差 ≤ 24 小时。
 * 这里比较课程名而不是 courseId，因为 Course 表按“课程-时段”存行，
 * 同一门课一周两次会有两个 id，用 id 比较会把同一件事拆开。
 */
export function findMergeTarget<T extends MergeComparable>(
  candidate: MergeComparable,
  existing: T[],
): T | null {
  const target = existing.find((task) => {
    if (normalizeCourseName(task.courseName) !== normalizeCourseName(candidate.courseName)) return false;
    if (task.type !== candidate.type) return false;
    return Math.abs(toTime(task.dueAt) - toTime(candidate.dueAt)) <= 24 * HOUR;
  });
  return target ?? null;
}

/** 课程与类型相同，但时间差超过 24 小时：两条都标“疑似重复”，不合并。 */
export function isSuspectedDuplicate(a: MergeComparable, b: MergeComparable): boolean {
  if (normalizeCourseName(a.courseName) !== normalizeCourseName(b.courseName)) return false;
  if (a.type !== b.type) return false;
  return Math.abs(toTime(a.dueAt) - toTime(b.dueAt)) > 24 * HOUR;
}
