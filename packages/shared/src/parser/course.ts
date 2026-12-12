import type { CourseLike } from '../types.js';
import { COURSE_ALIAS_HINTS } from '../constants.js';
import { normalizeText } from './normalize.js';

export interface CourseHit {
  course: CourseLike;
  start: number;
  end: number;
  score: number;
}

interface AliasEntry {
  alias: string;
  course: CourseLike;
  score: number;
  isFull: boolean;
}

/**
 * 从班级课表动态生成课程词典。
 * 三个来源：课程全名、通用简称提示、自动去前缀（大学/高等）。
 * 同一个别名如果对应两门课，直接判为歧义并跳过，宁可让用户手选，也不猜。
 */
function buildCourseAliases(courses: CourseLike[]): AliasEntry[] {
  const map = new Map<string, AliasEntry[]>();

  const add = (alias: string, course: CourseLike, score: number, isFull: boolean): void => {
    const normalized = normalizeText(alias).trim();
    if (!normalized) return;
    const list = map.get(normalized) ?? [];
    const existing = list.find((entry) => entry.course.id === course.id);
    if (existing) {
      existing.score = Math.max(existing.score, score);
      existing.isFull = existing.isFull || isFull;
    } else {
      list.push({ alias: normalized, course, score, isFull });
    }
    map.set(normalized, list);
  };

  for (const course of courses) {
    add(course.name, course, 1, true);
    for (const hint of COURSE_ALIAS_HINTS[course.name] ?? []) {
      add(hint, course, 1, false);
    }
    if ((course.name.startsWith('大学') || course.name.startsWith('高等')) && course.name.length > 2) {
      add(course.name.slice(2), course, 0.9, false);
    }
    if (course.name.endsWith('课') && course.name.length > 2) {
      add(course.name.slice(0, -1), course, 0.9, false);
    }
  }

  const fullNames = courses.map((course) => normalizeText(course.name).trim());
  const result: AliasEntry[] = [];

  for (const [alias, entries] of map) {
    if (entries.length > 1) continue;
    const entry = entries[0];
    const ownName = normalizeText(entry.course.name).trim();
    // “数学”这种短别名如果也是另一门课全名的一部分，就可能误伤，交给模糊匹配处理
    const conflicts = fullNames.some((full) => full !== ownName && full.includes(alias));
    if (!entry.isFull && conflicts) continue;
    result.push(entry);
  }

  return result.sort((a, b) => b.alias.length - a.alias.length);
}

export function findCourse(text: string, courses: CourseLike[]): CourseHit | null {
  const aliases = buildCourseAliases(courses);
  const hits: CourseHit[] = [];

  for (const entry of aliases) {
    let index = text.indexOf(entry.alias);
    while (index !== -1) {
      hits.push({
        course: entry.course,
        start: index,
        end: index + entry.alias.length,
        score: entry.score,
      });
      index = text.indexOf(entry.alias, index + 1);
    }
  }

  if (!hits.length) return null;
  hits.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) || b.score - a.score || a.start - b.start,
  );
  return hits[0];
}

function bigramCounts(value: string): Map<string, number> {
  const result = new Map<string, number>();
  for (let i = 0; i < value.length - 1; i += 1) {
    const gram = value.slice(i, i + 2);
    result.set(gram, (result.get(gram) ?? 0) + 1);
  }
  return result;
}

export function diceCoefficient(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const aMap = bigramCounts(a);
  const bMap = bigramCounts(b);
  let intersection = 0;
  for (const [gram, count] of aMap) {
    intersection += Math.min(count, bMap.get(gram) ?? 0);
  }
  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

/** 课程词典没命中时，用二元组相似度兜底；阈值 0.6，避免“物理”误吃“物理化学”。 */
export function fuzzyCourse(
  raw: string,
  courses: CourseLike[],
): { course: CourseLike; score: number } | null {
  let best: { course: CourseLike; score: number; dice: number } | null = null;
  for (const course of courses) {
    const name = normalizeText(course.name).trim();
    if (name === raw) return { course, score: 0.9 };
    const dice = diceCoefficient(raw, name);
    if (dice >= 0.6 && (!best || dice > best.dice)) {
      best = { course, score: 0.75, dice };
    }
  }
  return best ? { course: best.course, score: best.score } : null;
}
