import { describe, expect, it } from 'vitest';
import { parseTask } from '../parser/parseTask.js';
import { formatDateTimeKey } from '../parser/date.js';
import type { CourseLike, ParseResult } from '../types.js';

const courses: CourseLike[] = [
  { id: 'c1', name: '高等数学', teacher: '陈老师', location: 'A301', weekday: 3, startTime: '08:00', endTime: '09:40' },
  { id: 'c2', name: '大学物理', teacher: '周老师', location: 'B204', weekday: 2, startTime: '10:00', endTime: '11:40' },
  { id: 'c3', name: '大学英语', teacher: '李老师', location: 'C102', weekday: 4, startTime: '14:00', endTime: '15:40' },
  { id: 'c4', name: '数据结构', teacher: '王老师', location: 'A405', weekday: 5, startTime: '08:00', endTime: '09:40' },
  { id: 'c5', name: '线性代数', teacher: '赵老师', location: 'A302', weekday: 3, startTime: '10:00', endTime: '11:40' },
  { id: 'c6', name: '概率论与数理统计', teacher: '孙老师', location: 'B301', weekday: 5, startTime: '14:00', endTime: '15:40' },
  { id: 'c7', name: '马克思主义基本原理', teacher: '吴老师', location: 'D201', weekday: 1, startTime: '14:00', endTime: '15:40' },
  { id: 'c8', name: '程序设计基础', teacher: '郑老师', location: '机房 3', weekday: 2, startTime: '14:00', endTime: '15:40' },
  { id: 'c9', name: '大学体育', teacher: '钱老师', location: '操场', weekday: 4, startTime: '10:00', endTime: '11:40' },
];

/** 固定基准：2026-12-01 09:30，周二 */
const now = new Date(2026, 11, 1, 9, 30, 0, 0);

interface Case {
  n: number;
  input: string;
  course: string | null;
  type: string | null;
  title: string | null;
  due: string | null;
  confidence: number;
  status: ParseResult['status'];
  courseRaw?: string | null;
  pastDate?: boolean;
  typeInferred?: boolean;
}

const cases: Case[] = [
  // A. 验收标准覆盖
  { n: 1, input: '下周三交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 2, input: '明天晚上英语作文截止', course: '大学英语', type: '作文', title: '英语作文', due: '2026-12-02 23:59', confidence: 1, status: 'ready' },
  { n: 3, input: '下个月初交大物实验报告', course: '大学物理', type: '实验报告', title: '大物实验报告', due: '2027-01-01 23:59', confidence: 1, status: 'ready' },
  { n: 4, input: '高数作业下周三截止', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 5, input: '周三交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-02 23:59', confidence: 1, status: 'ready' },
  { n: 6, input: '周五交数据结构作业', course: '数据结构', type: '作业', title: '数据结构作业', due: '2026-12-04 23:59', confidence: 1, status: 'ready' },
  { n: 7, input: '下周五下午3点前交数据结构实验报告', course: '数据结构', type: '实验报告', title: '数据结构实验报告', due: '2026-12-11 15:00', confidence: 1, status: 'ready' },
  { n: 8, input: '周六晚上8点交英语作文', course: '大学英语', type: '作文', title: '英语作文', due: '2026-12-05 20:00', confidence: 1, status: 'ready' },

  // B. 相对日
  { n: 9, input: '明天上午10点交大物实验报告', course: '大学物理', type: '实验报告', title: '大物实验报告', due: '2026-12-02 10:00', confidence: 1, status: 'ready' },
  { n: 10, input: '后天交线代作业', course: '线性代数', type: '作业', title: '线代作业', due: '2026-12-03 23:59', confidence: 1, status: 'ready' },
  { n: 11, input: '大后天交概率论作业', course: '概率论与数理统计', type: '作业', title: '概率论作业', due: '2026-12-04 23:59', confidence: 1, status: 'ready' },
  { n: 12, input: '三天后交程设上机', course: '程序设计基础', type: '上机', title: '程设上机', due: '2026-12-04 23:59', confidence: 1, status: 'ready' },
  { n: 13, input: '两个小时后交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-01 11:30', confidence: 1, status: 'ready' },
  { n: 14, input: '今晚交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-01 23:59', confidence: 1, status: 'ready' },
  { n: 15, input: '明晚交英语预习', course: '大学英语', type: '预习', title: '英语预习', due: '2026-12-02 23:59', confidence: 1, status: 'ready' },

  // C. 周几
  { n: 16, input: '周一交马原论文', course: '马克思主义基本原理', type: '论文', title: '马原论文', due: '2026-12-07 23:59', confidence: 1, status: 'ready' },
  { n: 17, input: '下周一交马原读书笔记', course: '马克思主义基本原理', type: '读书笔记', title: '马原读书笔记', due: '2026-12-07 23:59', confidence: 1, status: 'ready' },
  { n: 18, input: '本周五交线代作业', course: '线性代数', type: '作业', title: '线代作业', due: '2026-12-04 23:59', confidence: 1, status: 'ready' },
  { n: 19, input: '这周六交概率论作业', course: '概率论与数理统计', type: '作业', title: '概率论作业', due: '2026-12-05 23:59', confidence: 1, status: 'ready' },
  { n: 20, input: '下下周三交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-16 23:59', confidence: 1, status: 'ready' },
  { n: 21, input: '周日交英语预习', course: '大学英语', type: '预习', title: '英语预习', due: '2026-12-06 23:59', confidence: 1, status: 'ready' },
  { n: 22, input: '周日晚上交英语预习', course: '大学英语', type: '预习', title: '英语预习', due: '2026-12-06 23:59', confidence: 1, status: 'ready' },
  { n: 23, input: '周四交数据结构课程设计', course: '数据结构', type: '课程设计', title: '数据结构课程设计', due: '2026-12-03 23:59', confidence: 1, status: 'ready' },

  // D. 月与月底
  { n: 24, input: '12月25日交英语论文', course: '大学英语', type: '论文', title: '英语论文', due: '2026-12-25 23:59', confidence: 1, status: 'ready' },
  { n: 25, input: '1月5日交大物实验报告', course: '大学物理', type: '实验报告', title: '大物实验报告', due: '2027-01-05 23:59', confidence: 1, status: 'ready' },
  { n: 26, input: '月底交体育论文', course: '大学体育', type: '论文', title: '体育论文', due: '2026-12-31 23:59', confidence: 1, status: 'ready' },
  { n: 27, input: '下个月底交大物论文', course: '大学物理', type: '论文', title: '大物论文', due: '2027-01-31 23:59', confidence: 1, status: 'ready' },
  { n: 28, input: '2027年1月5日交高数论文', course: '高等数学', type: '论文', title: '高数论文', due: '2027-01-05 23:59', confidence: 1, status: 'ready' },
  { n: 29, input: '下个月初交英语作文', course: '大学英语', type: '作文', title: '英语作文', due: '2027-01-01 23:59', confidence: 1, status: 'ready' },

  // E. 时刻与课表默认
  { n: 30, input: '周三高数测验', course: '高等数学', type: '测验', title: '高数测验', due: '2026-12-02 08:00', confidence: 1, status: 'ready' },
  { n: 31, input: '下周三高数测验', course: '高等数学', type: '测验', title: '高数测验', due: '2026-12-09 08:00', confidence: 1, status: 'ready' },
  { n: 32, input: '周五数据结构上机', course: '数据结构', type: '上机', title: '数据结构上机', due: '2026-12-04 23:59', confidence: 1, status: 'ready' },
  { n: 33, input: '周三上午交英语作文', course: '大学英语', type: '作文', title: '英语作文', due: '2026-12-02 12:00', confidence: 1, status: 'ready' },
  { n: 34, input: '明天下午英语作文截止', course: '大学英语', type: '作文', title: '英语作文', due: '2026-12-02 18:00', confidence: 1, status: 'ready' },
  { n: 35, input: '下周三下午两点交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-09 14:00', confidence: 1, status: 'ready' },

  // F. 课程别名
  { n: 36, input: '下周三交数学作业', course: '高等数学', type: '作业', title: '数学作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 37, input: '下周三交物理实验报告', course: '大学物理', type: '实验报告', title: '物理实验报告', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 38, input: '下周三交大学物理作业', course: '大学物理', type: '作业', title: '大学物理作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 39, input: '下周三交数构作业', course: '数据结构', type: '作业', title: '数构作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 40, input: '下周三交线代作业', course: '线性代数', type: '作业', title: '线代作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 41, input: '下周三交概率统计作业', course: '概率论与数理统计', type: '作业', title: '概率统计作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 42, input: '下周三交马原作业', course: '马克思主义基本原理', type: '作业', title: '马原作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 43, input: '下周三交体育作业', course: '大学体育', type: '作业', title: '体育作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 44, input: '下周三交C语言作业', course: '程序设计基础', type: '作业', title: 'C语言作业', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },

  // G. 缺要素与拒答
  { n: 45, input: '明天交实验报告', course: null, type: '实验报告', title: '实验报告', due: '2026-12-02 23:59', confidence: 0.65, status: 'needs_confirm' },
  { n: 46, input: '下周三交高数', course: '高等数学', type: '作业', title: '高数作业', due: '2026-12-09 23:59', confidence: 0.79, status: 'needs_confirm', typeInferred: true },
  { n: 47, input: '下周三交光学作业', course: null, type: '作业', title: '光学作业', due: '2026-12-09 23:59', confidence: 0.65, status: 'needs_confirm', courseRaw: '光学' },
  { n: 48, input: '高数作业', course: '高等数学', type: '作业', title: '高数作业', due: null, confidence: 0.7, status: 'reject' },
  { n: 49, input: '随便说点什么', course: null, type: null, title: null, due: null, confidence: 0, status: 'reject' },
  { n: 50, input: '昨天交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-11-30 23:59', confidence: 1, status: 'needs_confirm', pastDate: true },

  // H. 边界补充
  { n: 51, input: '本周一交高数作业', course: '高等数学', type: '作业', title: '高数作业', due: '2026-11-30 23:59', confidence: 1, status: 'needs_confirm', pastDate: true },
  { n: 52, input: '下周三交大物报告', course: '大学物理', type: '实验报告', title: '大物实验报告', due: '2026-12-09 23:59', confidence: 0.97, status: 'ready' },
  { n: 53, input: '下周三交高数课程设计', course: '高等数学', type: '课程设计', title: '高数课程设计', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 54, input: '下周三交英语小组展示', course: '大学英语', type: '小组展示', title: '英语小组展示', due: '2026-12-09 23:59', confidence: 1, status: 'ready' },
  { n: 55, input: '下周三晚上8点半交英语作文', course: '大学英语', type: '作文', title: '英语作文', due: '2026-12-09 20:30', confidence: 1, status: 'ready' },
];

describe('parseTask', () => {
  for (const item of cases) {
    it(`#${item.n} ${item.input}`, () => {
      const result = parseTask(item.input, { now, courses });

      expect(result.entities.courseName).toBe(item.course);
      expect(result.entities.type).toBe(item.type);
      expect(result.entities.title).toBe(item.title);

      const due = result.entities.dueAt
        ? formatDateTimeKey(new Date(result.entities.dueAt))
        : null;
      expect(due).toBe(item.due);

      expect(result.confidence).toBe(item.confidence);
      expect(result.status).toBe(item.status);

      if (item.courseRaw !== undefined) {
        expect(result.entities.courseRaw).toBe(item.courseRaw);
      }
      if (item.pastDate !== undefined) {
        expect(result.pastDate).toBe(item.pastDate);
      }
      if (item.typeInferred !== undefined) {
        expect(result.entities.typeInferred).toBe(item.typeInferred);
      }
    });
  }

  it('第四级验收：两条不同说法输出同一合并键', () => {
    const first = parseTask('下周三交高数作业', { now, courses });
    const second = parseTask('高数作业下周三截止', { now, courses });

    expect(first.entities.courseName).toBe(second.entities.courseName);
    expect(first.entities.type).toBe(second.entities.type);
    expect(first.entities.dueAt).toBe(second.entities.dueAt);
  });

  it('课程未匹配时不能猜测课程', () => {
    const result = parseTask('下周三交光学作业', { now, courses });
    expect(result.entities.courseId).toBeNull();
    expect(result.entities.courseRaw).toBe('光学');
    expect(result.weakFields).toContain('course');
  });

  it('时间缺失必须拒绝，而不是生成半成品', () => {
    const result = parseTask('高数作业', { now, courses });
    expect(result.status).toBe('reject');
    expect(result.errorCode).toBe('TIME_MISSING');
  });
});
