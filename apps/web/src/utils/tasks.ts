import { getUrgency, type UrgencyLevel } from '@bulou/shared';
import type { TaskDto } from '@/api/types';
import { addDays, isSameDay, startOfWeek } from './date';

const RANK: Record<UrgencyLevel, number> = {
  overdue: 0,
  critical: 1,
  tense: 2,
  near: 3,
  calm: 4,
};

export function sortByUrgency(tasks: TaskDto[], now: Date): TaskDto[] {
  return [...tasks].sort((a, b) => {
    const levelA = getUrgency(a.dueAt, now).level;
    const levelB = getUrgency(b.dueAt, now).level;
    return (
      RANK[levelA] - RANK[levelB] ||
      new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    );
  });
}

export interface TaskStats {
  week: number;
  today: number;
  overdue: number;
}

export function getTaskStats(tasks: TaskDto[], now: Date): TaskStats {
  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 7);
  let week = 0;
  let today = 0;
  let overdue = 0;

  for (const task of tasks) {
    if (task.myDone) continue;
    const due = new Date(task.dueAt);
    if (due >= weekStart && due < weekEnd) week += 1;
    if (isSameDay(due, now)) today += 1;
    if (due.getTime() < now.getTime()) overdue += 1;
  }

  return { week, today, overdue };
}

export interface TaskSplit {
  soon: TaskDto[];
  far: TaskDto[];
  done: TaskDto[];
}

export function splitTasks(tasks: TaskDto[], now: Date): TaskSplit {
  const active = tasks.filter((task) => !task.myDone);
  const done = tasks.filter((task) => task.myDone);
  const horizon = now.getTime() + 14 * 86_400_000;

  return {
    soon: sortByUrgency(
      active.filter((task) => new Date(task.dueAt).getTime() <= horizon),
      now,
    ),
    far: sortByUrgency(
      active.filter((task) => new Date(task.dueAt).getTime() > horizon),
      now,
    ),
    done: [...done].sort(
      (a, b) => new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime(),
    ),
  };
}

export function taskProgress(task: TaskDto): number {
  if (!task.memberCount) return 0;
  return Math.min(1, task.doneCount / task.memberCount);
}
