/**
 * 1:1 归一化。
 * 只做“全角→半角”和“ASCII 大写→小写”，保证字符下标不变，
 * 这样实体在原句中的位置可以直接用于截取标题和课程写法。
 */
export function normalizeText(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 0x3000) {
      out += ' ';
    } else if (code >= 0xff01 && code <= 0xff5e) {
      out += String.fromCharCode(code - 0xfee0);
    } else if (code >= 65 && code <= 90) {
      out += String.fromCharCode(code + 32);
    } else {
      out += input[i];
    }
  }
  return out;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
