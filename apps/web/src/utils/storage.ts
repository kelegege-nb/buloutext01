export const STORAGE = {
  identity: 'bulou.identity.v1',
  cache: 'bulou.cache.v1',
  pending: 'bulou.pending.v1',
  snooze: 'bulou.snooze.v1',
  reminders: 'bulou.reminders.v1',
  notified: 'bulou.notified.v1',
} as const;

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 隐私模式下 localStorage 可能不可写，静默降级
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
