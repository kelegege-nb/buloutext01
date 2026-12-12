import type { UrgencyInfo, UrgencyLevel } from './types.js';
import { URGENCY_COLORS } from './constants.js';

/**
 * 紧急度边界：
 * h ≤ 0 逾期；0 < h ≤ 6 告急；6 < h ≤ 24 紧张；24 < h ≤ 72 临近；h > 72 从容。
 * 边界值特意固定，前端、接口、周报共用这一个函数。
 */
export function getUrgency(dueAt: Date | string, now: Date = new Date()): UrgencyInfo {
  const due = typeof dueAt === 'string' ? new Date(dueAt) : dueAt;
  const hoursLeft = (due.getTime() - now.getTime()) / 3_600_000;

  let level: UrgencyLevel;
  if (hoursLeft <= 0) level = 'overdue';
  else if (hoursLeft <= 6) level = 'critical';
  else if (hoursLeft <= 24) level = 'tense';
  else if (hoursLeft <= 72) level = 'near';
  else level = 'calm';

  const labels: Record<UrgencyLevel, UrgencyInfo['label']> = {
    calm: '从容',
    near: '临近',
    tense: '紧张',
    critical: '告急',
    overdue: '逾期',
  };

  return {
    level,
    label: labels[level],
    color: URGENCY_COLORS[level],
    hoursLeft,
    isOverdue: hoursLeft <= 0,
  };
}

/** 倒计时/相对时间的人话描述。 */
export function formatRemaining(dueAt: Date | string, now: Date = new Date()): string {
  const due = typeof dueAt === 'string' ? new Date(dueAt) : dueAt;
  const diff = due.getTime() - now.getTime();
  const abs = Math.abs(diff);
  const minutes = Math.floor(abs / 60_000);
  const hours = Math.floor(abs / 3_600_000);
  const days = Math.floor(abs / 86_400_000);

  let text: string;
  if (minutes < 60) text = `${Math.max(1, minutes)} 分钟`;
  else if (hours < 24) text = `${hours} 小时`;
  else text = `${days} 天`;

  return diff >= 0 ? `还有 ${text}` : `已逾期 ${text}`;
}
