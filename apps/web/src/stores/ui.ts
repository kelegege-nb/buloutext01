import { defineStore } from 'pinia';
import { readJson, STORAGE, writeJson } from '@/utils/storage';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ReminderPrefs {
  [key: number]: boolean;
  72: boolean;
  24: boolean;
  3: boolean;
}

let toastSequence = 0;

export const useUiStore = defineStore('ui', {
  state: () => ({
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    toasts: [] as ToastItem[],
    notificationPermission: (
      typeof Notification === 'undefined' ? 'denied' : Notification.permission
    ) as NotificationPermission,
    snoozed: readJson<Record<string, number>>(STORAGE.snooze, {}),
    reminderPrefs: readJson<ReminderPrefs>(STORAGE.reminders, {
      72: true,
      24: true,
      3: true,
    }),
  }),

  actions: {
    toast(message: string, tone: ToastTone = 'info', duration = 2600): number {
      const id = (toastSequence += 1);
      // 同一时刻只显示一条，避免连续操作时把顶部堆满
      this.toasts = [{ id, message, tone }];
      window.setTimeout(() => this.dismiss(id), duration);
      return id;
    },

    dismiss(id: number): void {
      this.toasts = this.toasts.filter((item) => item.id !== id);
    },

    setOnline(value: boolean): void {
      this.online = value;
    },

    snooze(taskId: string, minutes = 60): void {
      this.snoozed[taskId] = Date.now() + minutes * 60_000;
      writeJson(STORAGE.snooze, this.snoozed);
      this.toast(minutes >= 60 ? '1 小时内不再提醒这条' : `${minutes} 分钟内不再提醒这条`);
    },

    isSnoozed(taskId: string): boolean {
      return (this.snoozed[taskId] ?? 0) > Date.now();
    },

    setReminder(offset: number, enabled: boolean): void {
      (this.reminderPrefs as Record<number, boolean>)[offset] = enabled;
      writeJson(STORAGE.reminders, this.reminderPrefs);
    },

    refreshPermission(): void {
      if (typeof Notification !== 'undefined') {
        this.notificationPermission = Notification.permission;
      }
    },

    async enableNotifications(): Promise<boolean> {
      if (typeof Notification === 'undefined') {
        this.toast('这个浏览器不支持通知', 'error');
        return false;
      }
      const permission = await Notification.requestPermission();
      this.notificationPermission = permission;
      if (permission === 'granted') {
        this.toast('提醒已开启', 'success');
        return true;
      }
      if (permission === 'denied') {
        this.toast('通知被浏览器拦截了，去浏览器设置里打开', 'error');
        return false;
      }
      return false;
    },
  },
});
