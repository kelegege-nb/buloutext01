const CN_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

/**
 * 中文数字转阿拉伯数字，覆盖 0~99。
 * 只服务于“三天后”“十点”“二十号”这类短数字，不追求通用中文数字解析。
 */
export function cnNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number.parseInt(raw, 10);
  if (raw === '十') return 10;
  if (raw.length === 1) {
    const value = CN_DIGITS[raw];
    return value === undefined ? null : value;
  }
  if (raw.startsWith('十')) {
    const rest = CN_DIGITS[raw[1]];
    return rest === undefined ? null : 10 + rest;
  }
  if (raw.endsWith('十')) {
    const head = CN_DIGITS[raw[0]];
    return head === undefined ? null : head * 10;
  }
  const parts = raw.split('十');
  if (parts.length === 2) {
    const head = parts[0] === '' ? 1 : CN_DIGITS[parts[0]];
    const tail = parts[1] === '' ? 0 : CN_DIGITS[parts[1]];
    if (head === undefined || tail === undefined) return null;
    return head * 10 + tail;
  }
  return null;
}
