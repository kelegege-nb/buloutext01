export function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function asDate(value: Date | string): Date {
  return typeof value === 'string' ? new Date(value) : value;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function dayDiff(target: Date, base: Date): number {
  const a = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const b = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

export function formatMonthDay(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function weekdayCn(date: Date): string {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
}

export function formatClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function relativeDay(date: Date, now: Date): string {
  const diff = dayDiff(date, now);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  if (diff === -1) return '昨天';
  if (diff > 2 && diff < 7) return weekdayCn(date);
  if (diff < -1 && diff > -7) return weekdayCn(date);
  return formatMonthDay(date);
}

export function formatDue(date: Date, now: Date): string {
  return `${relativeDay(date, now)} ${formatClock(date)}`;
}

export function formatDueDetailed(date: Date, now: Date): string {
  return `${formatMonthDay(date)} ${weekdayCn(date)} ${formatClock(date)}`;
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  overdue: boolean;
}

export function countdownParts(dueAt: Date | string, now: Date): CountdownParts {
  const diff = asDate(dueAt).getTime() - now.getTime();
  const absolute = Math.abs(diff);
  const days = Math.floor(absolute / 86_400_000);
  const hours = Math.floor((absolute % 86_400_000) / 3_600_000);
  const minutes = Math.floor((absolute % 3_600_000) / 60_000);
  const seconds = Math.floor((absolute % 60_000) / 1000);
  return { days, hours, minutes, seconds, overdue: diff <= 0 };
}

export function startOfWeek(date: Date): Date {
  const day = ((date.getDay() + 6) % 7) + 1;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - (day - 1), 0, 0, 0, 0);
}

export function addDays(date: Date, days: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
}

export function isoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export function toDateTimeInput(value: string | Date): string {
  const date = asDate(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function toDateInput(value: string | Date): string {
  const date = asDate(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDateTimeInput(value: string): string {
  return new Date(value).toISOString();
}

export function formatDateRange(start: string | Date, end: string | Date): string {
  const a = asDate(start);
  const b = asDate(end);
  return `${a.getFullYear()}.${pad(a.getMonth() + 1)}.${pad(a.getDate())} — ${b.getFullYear()}.${pad(
    b.getMonth() + 1,
  )}.${pad(b.getDate())}`;
}

export function formatJoinedAt(value: string): string {
  const date = new Date(value);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日加入`;
}

export function nextCourseDate(weekday: number, now: Date): Date {
  const current = ((now.getDay() + 6) % 7) + 1;
  let diff = weekday - current;
  if (diff < 0) diff += 7;
  // 今天有课但已经过了 23:59 的情况不存在；默认下一次上课日
  const target = addDays(now, diff);
  return new Date(target.getFullYear(), target.getMonth(), target.getDate(), 23, 59, 0, 0);
}
