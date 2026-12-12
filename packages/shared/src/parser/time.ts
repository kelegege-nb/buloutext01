import type { CourseLike, TaskType } from '../types.js';
import { DEADLINE_VERBS } from '../constants.js';
import {
  addDays,
  atTime,
  isoWeekday,
  lastDayOfMonth,
  parseHM,
  startOfDay,
  startOfWeek,
} from './date.js';
import { cnNumber } from './number.js';
import { escapeRegExp } from './normalize.js';

export interface TimeHit {
  start: number;
  end: number;
  dueAt: Date;
  score: number;
  tier: number;
  raw: string;
}

export interface TimeParseResult {
  hit: TimeHit | null;
  /** 所有时间片段的区间，用于回捞课程时把这些字挖掉 */
  spans: Array<[number, number]>;
}

interface DateParts {
  y: number;
  m: number;
  d: number;
  /** 今晚/明晚这类词自带“晚上”语义 */
  evening?: boolean;
}

/**
 * 日期词表。
 * 注意顺序：长的放前面，防止“大后天”被“后天”截胡、“明晚”被“明天”截胡。
 */
const DATE_PATTERN = [
  '大后天',
  '后天',
  '明天',
  '明日',
  '今天',
  '今日',
  '明晚',
  '今晚',
  '昨晚',
  '昨天',
  '前天',
  '(?:下下|下|本|这|上)?(?:周|星期|礼拜)[一二三四五六日天]',
  '\\d{4}年\\d{1,2}月\\d{1,2}[日号]',
  '\\d{1,2}月\\d{1,2}[日号]',
].join('|');

const DATE_ONLY_RE = new RegExp(`(${DATE_PATTERN})`, 'g');
const DATE_PERIOD_RE = new RegExp(
  `(${DATE_PATTERN})\\s*(凌晨|早上|上午|中午|下午|傍晚|晚上|晚)`,
  'g',
);
const DATE_TIME_RE = new RegExp(
  `(${DATE_PATTERN})\\s*(?:(凌晨|早上|上午|中午|下午|傍晚|晚上|晚)\\s*)?` +
    `(\\d{1,2}|[一二两三四五六七八九十]{1,3})\\s*(?:[:：点时])\\s*` +
    `(\\d{1,2}|[一二三四五六七八九十]{1,3})?\\s*(半)?`,
  'g',
);
const TIME_ONLY_RE =
  /(?:(凌晨|早上|上午|中午|下午|傍晚|晚上|晚)\s*)?(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:[:：点时])\s*(\d{1,2}|[一二三四五六七八九十]{1,3})?\s*(半)?/g;

const DAY_DURATION_RE = /(\d{1,3}|[一二两三四五六七八九十]{1,3})\s*(?:天|日)\s*(?:后|之后)/g;
const HOUR_DURATION_RE =
  /(\d{1,3}|[一二两三四五六七八九十]{1,3})\s*个?\s*(?:小时|钟头)\s*(?:后|之后)/g;
const WEEK_DURATION_RE =
  /(\d{1,3}|[一二两三四五六七八九十]{1,3})\s*(?:周|星期|礼拜)\s*(?:后|之后)/g;

const COARSE_RE =
  /(下下(?:个)?月底|下下(?:个)?月初|下下(?:个)?月|下(?:个)?月底|下(?:个)?月初|下(?:个)?月|本(?:个)?月底|这个月底|月底|下下(?:周|星期)|下(?:周|星期)|本(?:周|星期)|这(?:周|星期)|周末)/g;

function fromDate(date: Date): DateParts {
  return { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() };
}

/**
 * 把日期词解析成“年月日”，不决定钟点。
 * 裸“周三”向前滚：截止日期面向未来，已经过去的周几几乎一定指下周。
 * “本周三”不滚：用户明确说了本周，已经过去就应该提示，而不是悄悄改掉。
 */
function resolveDateExpression(raw: string, now: Date): DateParts | null {
  if (raw === '今天' || raw === '今日') return fromDate(now);
  if (raw === '明天' || raw === '明日') return fromDate(addDays(now, 1));
  if (raw === '今晚') return { ...fromDate(now), evening: true };
  if (raw === '明晚') return { ...fromDate(addDays(now, 1)), evening: true };
  if (raw === '后天') return fromDate(addDays(now, 2));
  if (raw === '大后天') return fromDate(addDays(now, 3));
  if (raw === '昨天' || raw === '昨晚') {
    return { ...fromDate(addDays(now, -1)), evening: raw === '昨晚' };
  }
  if (raw === '前天') return fromDate(addDays(now, -2));

  const weekdayMatch = /^(下下|下|本|这|上)?(?:周|星期|礼拜)([一二三四五六日天])$/.exec(raw);
  if (weekdayMatch) {
    const prefix = weekdayMatch[1] ?? '';
    const dayMap: Record<string, number> = {
      一: 1,
      二: 2,
      三: 3,
      四: 4,
      五: 5,
      六: 6,
      日: 7,
      天: 7,
    };
    const offset = dayMap[weekdayMatch[2]];
    let date = addDays(startOfWeek(now), offset - 1);
    if (prefix === '下') date = addDays(date, 7);
    else if (prefix === '下下') date = addDays(date, 14);
    else if (prefix === '上') date = addDays(date, -7);
    else if (prefix === '') {
      if (date.getTime() < startOfDay(now).getTime()) date = addDays(date, 7);
    }
    return fromDate(date);
  }

  const explicit = /^(\d{4})年(\d{1,2})月(\d{1,2})[日号]$/.exec(raw);
  if (explicit) {
    const y = Number(explicit[1]);
    const m = Number(explicit[2]);
    const d = Number(explicit[3]);
    const check = new Date(y, m - 1, d);
    if (check.getFullYear() !== y || check.getMonth() !== m - 1 || check.getDate() !== d) {
      return null;
    }
    return { y, m, d };
  }

  const monthDay = /^(\d{1,2})月(\d{1,2})[日号]$/.exec(raw);
  if (monthDay) {
    let y = now.getFullYear();
    const m = Number(monthDay[1]);
    const d = Number(monthDay[2]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    let date = new Date(y, m - 1, d);
    if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
    // 学年跨 12—1 月：12 月说“1月5日”一定指明年，不让它变成过去时间
    if (date.getTime() < startOfDay(now).getTime()) {
      y += 1;
      date = new Date(y, m - 1, d);
    }
    return { y, m, d };
  }

  return null;
}

function parseClock(
  period: string | undefined,
  hourRaw: string,
  minuteRaw?: string,
  half?: string,
): { h: number; m: number } | null {
  let h = cnNumber(hourRaw);
  let m = minuteRaw ? cnNumber(minuteRaw) : 0;
  if (h === null || m === null) return null;

  if (half) m += 30;
  if (m >= 60) {
    h += 1;
    m -= 60;
  }

  switch (period) {
    case '凌晨':
      if (h === 12) h = 0;
      break;
    case '早上':
    case '上午':
      break;
    case '中午':
      if (h <= 1) h += 12;
      break;
    case '下午':
    case '傍晚':
      if (h < 12) h += 12;
      break;
    case '晚上':
    case '晚':
      if (h < 12) h += 12;
      if (h === 12) {
        h = 23;
        m = 59;
      }
      break;
    default:
      break;
  }

  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { h, m };
}

function periodDefault(period: string): [number, number] {
  switch (period) {
    case '凌晨':
      return [6, 0];
    case '早上':
    case '上午':
      return [12, 0];
    case '中午':
      return [13, 0];
    case '下午':
      return [18, 0];
    case '傍晚':
      return [19, 0];
    case '晚上':
    case '晚':
      return [23, 59];
    default:
      return [23, 59];
  }
}

/** 没有明确钟点时按任务类型给默认值：测验/考试用上课时间，其余 23:59。 */
function defaultDueForDate(
  parts: DateParts,
  type: TaskType | null,
  course: CourseLike | null,
): { due: Date; score: number } {
  const base = new Date(parts.y, parts.m - 1, parts.d);
  if ((type === '测验' || type === '考试') && course) {
    const hm = parseHM(course.startTime) ?? [23, 59];
    const due = atTime(base, hm[0], hm[1]);
    return { due, score: isoWeekday(due) === course.weekday ? 1 : 0.85 };
  }
  if (type === '测验' || type === '考试') {
    return { due: atTime(base, 23, 59), score: 0.85 };
  }
  return { due: atTime(base, 23, 59), score: 1 };
}

function monthEdge(now: Date, shift: number, edge: 'first' | 'last'): Date {
  const base = new Date(now.getFullYear(), now.getMonth() + shift, 1);
  if (edge === 'first') return atTime(base, 23, 59);
  const last = lastDayOfMonth(base.getFullYear(), base.getMonth());
  return atTime(new Date(base.getFullYear(), base.getMonth(), last), 23, 59);
}

function resolveCoarse(raw: string, now: Date): { due: Date; score: number } | null {
  if (raw === '月底') return { due: monthEdge(now, 0, 'last'), score: 1 };
  if (raw === '本月底' || raw === '本个月底' || raw === '这个月底') {
    return { due: monthEdge(now, 0, 'last'), score: 1 };
  }
  if (raw === '下个月' || raw === '下月') return { due: monthEdge(now, 1, 'last'), score: 0.7 };
  if (raw === '下个月底' || raw === '下月底') return { due: monthEdge(now, 1, 'last'), score: 1 };
  if (raw === '下个月初' || raw === '下月初') return { due: monthEdge(now, 1, 'first'), score: 1 };
  if (raw === '下下个月' || raw === '下下月') {
    return { due: monthEdge(now, 2, 'last'), score: 0.7 };
  }
  if (raw === '下下个月底' || raw === '下下月底') {
    return { due: monthEdge(now, 2, 'last'), score: 1 };
  }
  if (raw === '下下个月初' || raw === '下下月初') {
    return { due: monthEdge(now, 2, 'first'), score: 1 };
  }

  const sunday = addDays(startOfWeek(now), 6);
  const todayStart = startOfDay(now);
  if (raw === '周末') {
    let date = sunday;
    if (date.getTime() < todayStart.getTime()) date = addDays(date, 7);
    return { due: atTime(date, 23, 59), score: 0.9 };
  }
  if (['本周', '这周', '本星期', '这星期'].includes(raw)) {
    return { due: atTime(sunday, 23, 59), score: 0.85 };
  }
  if (raw === '下周' || raw === '下星期') {
    return { due: atTime(addDays(sunday, 7), 23, 59), score: 0.8 };
  }
  if (raw === '下下周' || raw === '下下星期') {
    return { due: atTime(addDays(sunday, 14), 23, 59), score: 0.8 };
  }
  return null;
}

function mergeSpans(spans: Array<[number, number]>): Array<[number, number]> {
  const sorted = [...spans].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const span of sorted) {
    const last = merged[merged.length - 1];
    if (last && span[0] <= last[1]) {
      last[1] = Math.max(last[1], span[1]);
    } else {
      merged.push([span[0], span[1]]);
    }
  }
  return merged;
}

function cueIndices(text: string): number[] {
  const pattern = new RegExp(DEADLINE_VERBS.map(escapeRegExp).join('|'), 'g');
  return [...text.matchAll(pattern)].map((match) => match.index ?? 0);
}

/**
 * 收集所有时间候选，再按“层级 → 离截止动词的距离 → 长度 → 位置”选一个。
 * 这样“下下周三”不会被“下周三”抢走，“明天下午”也不会输给“明天”的 23:59。
 */
export function findTime(
  text: string,
  now: Date,
  type: TaskType | null,
  course: CourseLike | null,
): TimeParseResult {
  const hits: TimeHit[] = [];
  const push = (
    match: RegExpMatchArray,
    dueAt: Date,
    score: number,
    tier: number,
  ): void => {
    hits.push({
      start: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length,
      dueAt,
      score,
      tier,
      raw: match[0],
    });
  };

  // 1. 明确日期 + 明确时刻
  for (const match of text.matchAll(DATE_TIME_RE)) {
    const parts = resolveDateExpression(match[1], now);
    if (!parts) continue;
    let period = match[2] || undefined;
    if (!period && parts.evening) period = '晚上';
    const clock = parseClock(period, match[3], match[4], match[5]);
    if (!clock) continue;
    push(
      match,
      new Date(parts.y, parts.m - 1, parts.d, clock.h, clock.m, 0, 0),
      1,
      1,
    );
  }

  // 2. 明确日期 + 时间段（上午/下午/晚上）
  for (const match of text.matchAll(DATE_PERIOD_RE)) {
    const parts = resolveDateExpression(match[1], now);
    if (!parts) continue;
    const [h, m] = periodDefault(match[2]);
    push(match, new Date(parts.y, parts.m - 1, parts.d, h, m, 0, 0), 1, 2);
  }

  // 3. 只有日期：按任务类型补默认时刻
  for (const match of text.matchAll(DATE_ONLY_RE)) {
    const parts = resolveDateExpression(match[1], now);
    if (!parts) continue;
    const { due, score } = defaultDueForDate(parts, type, course);
    push(match, due, score, 2);
  }

  // 4. 只有时刻：“8点交”默认今天，已过则明天
  for (const match of text.matchAll(TIME_ONLY_RE)) {
    const clock = parseClock(match[1] || undefined, match[2], match[3], match[4]);
    if (!clock) continue;
    let due = atTime(now, clock.h, clock.m);
    if (due.getTime() <= now.getTime()) due = addDays(due, 1);
    push(match, due, 0.8, 2);
  }

  // 5. 相对偏移
  for (const match of text.matchAll(DAY_DURATION_RE)) {
    const n = cnNumber(match[1]);
    if (n === null || n <= 0 || n > 365) continue;
    push(match, atTime(addDays(now, n), 23, 59), 1, 3);
  }
  for (const match of text.matchAll(HOUR_DURATION_RE)) {
    const n = cnNumber(match[1]);
    if (n === null || n <= 0 || n > 720) continue;
    const due = new Date(now.getTime() + n * 3_600_000);
    due.setSeconds(0, 0);
    push(match, due, 1, 3);
  }
  for (const match of text.matchAll(WEEK_DURATION_RE)) {
    const n = cnNumber(match[1]);
    if (n === null || n <= 0 || n > 52) continue;
    push(match, atTime(addDays(now, n * 7), 23, 59), 1, 3);
  }

  // 6. 粗粒度
  for (const match of text.matchAll(COARSE_RE)) {
    const resolved = resolveCoarse(match[1], now);
    if (!resolved) continue;
    push(match, resolved.due, resolved.score, 4);
  }

  if (!hits.length) return { hit: null, spans: [] };

  const spans = mergeSpans(hits.map((hit) => [hit.start, hit.end]));
  const cues = cueIndices(text);
  const distance = (hit: TimeHit): number => {
    if (!cues.length) return 0;
    return Math.min(...cues.map((cue) => Math.abs(cue - hit.end)));
  };

  const sorted = [...hits].sort(
    (a, b) =>
      a.tier - b.tier ||
      distance(a) - distance(b) ||
      b.end - b.start - (a.end - a.start) ||
      a.start - b.start,
  );

  return { hit: sorted[0] ?? null, spans };
}
