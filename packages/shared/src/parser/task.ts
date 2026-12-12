import type { TaskType } from '../types.js';
import { DEADLINE_VERBS, TASK_TYPE_LEXICON } from '../constants.js';
import { escapeRegExp } from './normalize.js';

export interface TaskHit {
  type: TaskType;
  start: number;
  end: number;
  surface: string;
  score: number;
}

export interface TaskMatch {
  best: TaskHit | null;
  spans: Array<[number, number]>;
  inferred: boolean;
  type: TaskType | null;
  score: number;
}

function isContainedShorter(
  start: number,
  end: number,
  span: [number, number],
): boolean {
  const [spanStart, spanEnd] = span;
  return start >= spanStart && end <= spanEnd && end - start < spanEnd - spanStart;
}

/**
 * 任务词扫描。
 * 命中多个时按“长词 → 高分 → 靠前”排序，保证“实验报告”优先于“报告”。
 * 如果任务词完全落在课程名内部（比如课程“实验心理学”里的“实验”），把它排除。
 */
export function findTask(text: string, courseSpans: Array<[number, number]> = []): TaskMatch {
  const hits: TaskHit[] = [];

  for (const entry of TASK_TYPE_LEXICON) {
    let index = text.indexOf(entry.surface);
    while (index !== -1) {
      const end = index + entry.surface.length;
      const trapped = courseSpans.some((span) => isContainedShorter(index, end, span));
      if (!trapped) {
        hits.push({
          type: entry.type,
          start: index,
          end,
          surface: entry.surface,
          score: entry.score,
        });
      }
      index = text.indexOf(entry.surface, index + 1);
    }
  }

  hits.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) || b.score - a.score || a.start - b.start,
  );

  const best = hits[0] ?? null;
  const spans = hits.map((hit) => [hit.start, hit.end] as [number, number]);

  if (best) {
    return { best, spans, inferred: false, type: best.type, score: best.score };
  }

  const inferred = hasDeadlineVerb(text, courseSpans);
  return {
    best: null,
    spans: [],
    inferred,
    type: inferred ? '作业' : null,
    score: inferred ? 0.4 : 0,
  };
}

/**
 * 只有“交/提交/截止”这些动词时，推断为作业，但只给 0.4 分，
 * 让预览卡明确告诉用户“类型是猜的”。
 */
export function hasDeadlineVerb(
  text: string,
  excludeSpans: Array<[number, number]> = [],
): boolean {
  const pattern = new RegExp(DEADLINE_VERBS.map(escapeRegExp).join('|'), 'g');
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const excluded = excludeSpans.some(([spanStart, spanEnd]) => start >= spanStart && end <= spanEnd);
    if (!excluded) return true;
  }
  return false;
}
