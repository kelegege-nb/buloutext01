import type { TaskType } from './types.js';

/**
 * 任务词词典。
 * 扫描时按 surface 长度倒序优先，保证“实验报告”不会被拆成“实验”+“报告”。
 */
export const TASK_TYPE_LEXICON: Array<{
  surface: string;
  type: TaskType;
  score: number;
}> = [
  { surface: '实验报告', type: '实验报告', score: 1 },
  { surface: '小组展示', type: '小组展示', score: 1 },
  { surface: '课程设计', type: '课程设计', score: 1 },
  { surface: '读书笔记', type: '读书笔记', score: 1 },
  { surface: '随堂测试', type: '测验', score: 0.95 },
  { surface: '读书报告', type: '读书笔记', score: 0.9 },
  { surface: '练习题', type: '作业', score: 0.9 },
  { surface: '大作业', type: '作业', score: 0.95 },
  { surface: '随堂测', type: '测验', score: 0.95 },
  { surface: '期末考', type: '考试', score: 0.95 },
  { surface: '期中考', type: '考试', score: 0.95 },
  { surface: 'PPT展示', type: '小组展示', score: 0.95 },
  { surface: '报告', type: '实验报告', score: 0.9 },
  { surface: '实验', type: '实验报告', score: 0.9 },
  { surface: '论文', type: '论文', score: 1 },
  { surface: '作文', type: '作文', score: 1 },
  { surface: '写作', type: '作文', score: 0.9 },
  { surface: '作业', type: '作业', score: 1 },
  { surface: '习题', type: '作业', score: 0.95 },
  { surface: '预习', type: '预习', score: 1 },
  { surface: '复习', type: '复习', score: 1 },
  { surface: '展示', type: '小组展示', score: 0.9 },
  { surface: '汇报', type: '小组展示', score: 0.9 },
  { surface: '上机', type: '上机', score: 1 },
  { surface: '测验', type: '测验', score: 1 },
  { surface: '小测', type: '测验', score: 0.95 },
  { surface: '考试', type: '考试', score: 1 },
  { surface: '课设', type: '课程设计', score: 0.9 },
];

/**
 * 常见课程别名提示。
 * 这层只针对“高数/大物”这类全校通用简称，不改变 Course 表结构。
 */
export const COURSE_ALIAS_HINTS: Record<string, string[]> = {
  高等数学: ['高数', '数学'],
  大学物理: ['大物', '物理'],
  大学英语: ['英语', '大英'],
  数据结构: ['数构'],
  线性代数: ['线代'],
  概率论与数理统计: ['概率论', '概率统计', '概统'],
  马克思主义基本原理: ['马原'],
  程序设计基础: ['程设', 'C语言', '程序设计'],
  大学体育: ['体育'],
};

/** 课程色块：八种柔和色，按课程 id 取模分配。 */
export const COURSE_COLORS = [
  '#6E9BD1',
  '#5FB3B3',
  '#7FB685',
  '#D9B45B',
  '#E09A62',
  '#D98BA6',
  '#9B8FD1',
  '#9AA3AD',
] as const;

/** 四档紧急度 + 逾期，颜色与规格严格一致。 */
export const URGENCY_COLORS = {
  calm: '#4CAF7D',
  near: '#E8A33D',
  tense: '#F07A3C',
  critical: '#E5484D',
  overdue: '#8B3A3A',
} as const;

export const PRIMARY_COLOR = '#2B6DE5';
export const BG_COLOR = '#F7F8FA';

/** 截止动词：既用于推断任务类型，也用于时间候选消歧。 */
export const DEADLINE_VERBS = ['提交', '上交', '截止', '截至', '交', '完成', '做完', '上传'];

/** 回捞课程时剔掉的口语噪声。 */
export const FILLER_WORDS = [
  '提交',
  '上交',
  '截止',
  '截至',
  '之前',
  '交',
  '要',
  '需要',
  '记得',
  '别忘',
  '完成',
  '做完',
  '写',
  '做',
  '发',
  '上传',
  '打印',
  '抄写',
  '背诵',
  '准备',
  '带',
  '买',
  '看书',
  '通知',
  '说',
  '一下',
  '大家',
  '同学',
  '老师',
  '群里',
  '我们',
  '我',
  '的',
  '了',
  '吧',
  '啊',
  '呢',
  '请',
  '把',
  '给',
];
