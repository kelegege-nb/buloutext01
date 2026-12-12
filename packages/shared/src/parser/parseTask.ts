import type {
  ParseContext,
  ParseEntities,
  ParseErrorCode,
  ParseResult,
} from '../types.js';
import { DEADLINE_VERBS, FILLER_WORDS } from '../constants.js';
import { escapeRegExp, normalizeText } from './normalize.js';
import { findCourse, fuzzyCourse } from './course.js';
import { findTask } from './task.js';
import { findTime } from './time.js';

function emptyResult(code: ParseErrorCode, message: string): ParseResult {
  const entities: ParseEntities = {
    courseId: null,
    courseName: null,
    courseSurface: null,
    courseRaw: null,
    type: null,
    typeInferred: false,
    title: null,
    dueAt: null,
    timeRaw: null,
  };
  return {
    status: 'reject',
    confidence: 0,
    scores: { course: 0, type: 0, time: 0 },
    entities,
    weakFields: ['course', 'type', 'time'],
    pastDate: false,
    errorCode: code,
    message,
  };
}

/**
 * 课程词典没命中时，把时间、任务、动词、噪声全部挖掉，剩下的连续片段就是课程候选。
 * 例如“下周三交光学作业” → “光学”。
 * 这里用等长替换（每个字符换成一个空格），保证下标还能映射回原句，标题不会变成小写。
 */
function extractCourseRaw(
  text: string,
  original: string,
  removalSpans: Array<[number, number]>,
): string | null {
  const chars = text.split('');
  for (const [start, end] of removalSpans) {
    for (let i = start; i < end; i += 1) chars[i] = ' ';
  }

  let masked = chars.join('');
  const noise = [...FILLER_WORDS, ...DEADLINE_VERBS, '和', '与', '及', '还有', '另外', '顺便']
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  masked = masked.replace(new RegExp(noise, 'g'), (match) => ' '.repeat(match.length));
  masked = masked.replace(/[^\u4e00-\u9fa5a-z0-9]/g, ' ');

  const runs = [...masked.matchAll(/[\u4e00-\u9fa5a-z0-9]{2,10}/g)];
  if (!runs.length) return null;
  runs.sort(
    (a, b) => b[0].length - a[0].length || (a.index ?? 0) - (b.index ?? 0),
  );

  const run = runs[0];
  const start = run.index ?? 0;
  return original.slice(start, start + run[0].length).trim();
}

/**
 * 一句话 → 结构化任务。
 *
 * 解析顺序：课程 → 任务 → 时间 → 课程回捞 → 置信度。
 * 先锁课程是为了让“大学物理”这种长名字不被后面的任务词拆掉；
 * 任务词再做一次“被课程名包含”的排除，避免课程“实验心理学”里的“实验”被当成实验报告。
 */
export function parseTask(input: string, ctx: ParseContext): ParseResult {
  const original = (input ?? '').trim();
  const text = normalizeText(original);

  if (!original || text.replace(/\s/g, '').length < 2) {
    return emptyResult('TOO_VAGUE', '信息太少，补一句课程和任务再试');
  }

  const courseHit = findCourse(text, ctx.courses);
  const courseSpans: Array<[number, number]> = courseHit
    ? [[courseHit.start, courseHit.end]]
    : [];

  const taskMatch = findTask(text, courseSpans);
  const timeInfo = findTime(
    text,
    ctx.now,
    taskMatch.type,
    courseHit?.course ?? null,
  );

  let courseId = courseHit?.course.id ?? null;
  let courseName = courseHit?.course.name ?? null;
  let courseSurface = courseHit
    ? original.slice(courseHit.start, courseHit.end).trim()
    : null;
  let courseRaw: string | null = null;
  let courseScore = courseHit?.score ?? 0;

  if (!courseHit && (taskMatch.type || timeInfo.hit)) {
    const removalSpans = [...timeInfo.spans, ...taskMatch.spans];
    courseRaw = extractCourseRaw(text, original, removalSpans);

    if (courseRaw) {
      const fuzzy = fuzzyCourse(normalizeText(courseRaw), ctx.courses);
      if (fuzzy) {
        courseId = fuzzy.course.id;
        courseName = fuzzy.course.name;
        courseSurface = courseRaw;
        courseScore = fuzzy.score;
        courseRaw = null;
      }
    }
  }

  const type = taskMatch.type;
  const typeScore = taskMatch.score;
  const typeInferred = taskMatch.inferred;

  const dueAt = timeInfo.hit?.dueAt ?? null;
  const timeScore = timeInfo.hit?.score ?? 0;
  const timeRaw = timeInfo.hit
    ? original.slice(timeInfo.hit.start, timeInfo.hit.end).trim()
    : null;

  const courseLabel = courseSurface ?? courseRaw ?? '';
  let title: string | null;
  if (type) {
    title = `${courseLabel}${type}`.trim();
  } else if (courseLabel) {
    title = `${courseLabel}任务`;
  } else {
    title = null;
  }

  const totalRaw = 0.35 * courseScore + 0.35 * typeScore + 0.3 * timeScore;
  const confidence = Math.round(totalRaw * 100) / 100;

  const missingCount =
    (courseScore > 0 ? 0 : 1) + (typeScore > 0 ? 0 : 1) + (timeScore > 0 ? 0 : 1);
  const presentScores = [courseScore, typeScore, timeScore].filter((score) => score > 0);
  const minPresent = presentScores.length ? Math.min(...presentScores) : 0;
  const pastDate = dueAt ? dueAt.getTime() < ctx.now.getTime() : false;

  let status: ParseResult['status'];
  let errorCode: ParseErrorCode = null;

  if (!courseScore && !typeScore) {
    status = 'reject';
    errorCode = 'TOO_VAGUE';
  } else if (!dueAt) {
    // 时间是硬条件：没有时间就不生成任务，哪怕课程和任务都识别对了
    status = 'reject';
    errorCode = 'TIME_MISSING';
  } else if (missingCount >= 2) {
    status = 'reject';
    errorCode = 'TOO_VAGUE';
  } else if (totalRaw < 0.5) {
    status = 'reject';
    errorCode = 'TOO_VAGUE';
  } else if (totalRaw >= 0.8 && minPresent >= 0.85 && !pastDate) {
    status = 'ready';
  } else {
    status = 'needs_confirm';
  }

  const weakFields: ParseResult['weakFields'] = [];
  if (courseScore < 0.85) weakFields.push('course');
  if (typeScore < 0.85) weakFields.push('type');
  if (timeScore < 0.85) weakFields.push('time');

  let message: string | null = null;
  if (status === 'reject') {
    message =
      errorCode === 'TIME_MISSING'
        ? '没看懂时间，试试写成“下周三交高数作业”'
        : '信息太少，补一句课程和任务再试';
  } else if (pastDate) {
    message = '这个时间已经过去了，是不是写错了';
  } else if (!courseScore) {
    message = '课程没匹配上，从课表里选一个';
  } else if (courseScore > 0 && courseScore < 0.85) {
    message = '课程是近似匹配的，确认一下';
  } else if (typeInferred) {
    message = '任务类型是猜的，确认一下';
  } else if (timeScore > 0 && timeScore < 0.85) {
    message = '时间有点模糊，确认一下';
  }

  const entities: ParseEntities = {
    courseId,
    courseName,
    courseSurface,
    courseRaw,
    type,
    typeInferred,
    title,
    dueAt: dueAt ? dueAt.toISOString() : null,
    timeRaw,
  };

  return {
    status,
    confidence,
    scores: { course: courseScore, type: typeScore, time: timeScore },
    entities,
    weakFields,
    pastDate,
    errorCode,
    message,
  };
}
