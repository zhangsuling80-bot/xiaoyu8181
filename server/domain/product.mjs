export const PLATFORMS = ['淘宝 / 天猫', '京东', '抖音电商', '小红书'];
export const TONES = ['专业可信', '简洁直接', '温暖自然'];

/** @param {unknown} input */
export function validateProduct(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return '请求必须为商品信息对象。';
  const data = /** @type {Record<string, unknown>} */ (input);
  const fields = /** @type {const} */ ([['name', 2, 60], ['audience', 2, 100], ['sellingPoints', 10, 600]]);
  for (const [key, min, max] of fields) {
    const value = data[key];
    if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) return `字段 ${key} 长度应为 ${min}–${max} 字。`;
  }
  if (typeof data.platform !== 'string' || !PLATFORMS.includes(data.platform)) return '请选择支持的销售平台。';
  if (typeof data.tone !== 'string' || !TONES.includes(data.tone)) return '请选择支持的文案风格。';
  if (Object.keys(data).some(key => !['name', 'audience', 'sellingPoints', 'platform', 'tone'].includes(key))) return '包含不支持的字段。';
  return null;
}
