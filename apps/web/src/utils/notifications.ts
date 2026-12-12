import { formatRemaining } from '@bulou/shared';
import type { TaskDto } from '@/api/types';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { readJson, STORAGE, writeJson } from '@/utils/storage';

const OFFSETS = [72, 24, 3] as const;

interface NotifiedMap {
  [key: string]: number;
}

let timer: number | undefined;
let started = false;

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 开发环境或非安全上下文注册失败不影响主流程
    });
  });
}

export function startReminderScheduler(): void {
  if (started) return;
  started = true;

  const tick = (): void => {
    void checkReminders().catch(() => {
      // 通知失败不影响主流程
    });
  };

  timer = window.setInterval(tick, 60_000);
  window.addEventListener('focus', tick);
  document.addEventListener('visibilitychange', tick);
  window.setTimeout(tick, 2200);
}

export function stopReminderScheduler(): void {
  if (timer) window.clearInterval(timer);
  timer = undefined;
  started = false;
}

/** 用户刚点完“开启提醒”时立刻补一次检查，不用等 60 秒。 */
export function runReminderCheck(): void {
  void checkReminders().catch(() => {
    // 用户刚授权时补检查一次，失败不打断界面
  });
}

async function checkReminders(): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  const app = useAppStore();
  const ui = useUiStore();
  if (!app.identity || !app.allTasks.length) return;

  const now = Date.now();
  const notified = readJson<NotifiedMap>(STORAGE.notified, {});
  let changed = false;

  for (const task of app.allTasks) {
    if (task.pending || task.myDone) continue;
    if (ui.isSnoozed(task.id)) continue;

    const due = new Date(task.dueAt).getTime();
    if (due <= now) continue;

    // 找出已经进入提醒窗口、且用户没关掉的档位，取最紧迫的一档
    const applicable = OFFSETS.filter((offset) => {
      if (!ui.reminderPrefs[offset]) return false;
      const windowStart = due - offset * 3_600_000;
      return now >= windowStart && !notified[`${task.id}:${offset}`];
    });

    if (!applicable.length) continue;

    const offset = applicable[applicable.length - 1];
    // 同一时刻只发最紧迫的一档，其余档位一起标记，避免打开应用时连弹三条
    for (const item of applicable) {
      notified[`${task.id}:${item}`] = now;
    }
    changed = true;

    await showTaskNotification(task, offset);
    void markReminderFired(task.id, offset);
  }

  if (changed) writeJson(STORAGE.notified, notified);
}

async function showTaskNotification(task: TaskDto, offset: number): Promise<void> {
  const remaining = formatRemaining(task.dueAt, new Date());
  const title = task.title;
  const body = `${remaining}截止，班里 ${task.doneCount} 人已完成`;
  const options: NotificationOptions = {
    body,
    tag: `task-${task.id}-${offset}`,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    data: { url: `/task/${task.id}` },
  };

  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    // 回落到普通 Notification
  }

  if (typeof Notification !== 'undefined') {
    try {
      const notification = new Notification(title, options);
      notification.onclick = () => {
        window.focus();
        window.location.assign(`/task/${task.id}`);
      };
    } catch {
      // 某些浏览器只允许通过 Service Worker 展示通知
    }
  }
}

function markReminderFired(taskId: string, offsetHours: number): void {
  const app = useAppStore();
  if (!app.identity) return;
  void apiRequest(`/tasks/${taskId}/reminders`, {
    method: 'PUT',
    memberId: app.identity.memberId,
    body: { offsetHours, fired: true },
  }).catch(() => {
    // 提醒已经展示，日志失败不打断用户
  });
}
