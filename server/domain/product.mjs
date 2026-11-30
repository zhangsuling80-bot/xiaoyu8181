export const PLATFORMS = ['淘宝 / 天猫', '京东', '拼多多', '抖音电商', '小红书'];
export const TONES = ['专业可信', '简洁直接', '温暖自然'];

/**
 * 受众与卖点在"有图"时是可选的，客户端可能整个字段都不传。
 * 统一补成空字符串，避免下游拿到 undefined。
 * @param {Record<string, any>} body
 */
export function normalizeProductInput(body) {
  const out = { ...body };
  if (typeof out.audience !== 'string') out.audience = '';
  if (typeof out.sellingPoints !== 'string') out.sellingPoints = '';
  return out;
}

/**
 * @param {unknown} input
 * @param {{ hasImage?: boolean }} [options] 提供图片时，受众与卖点可以留空（由图片补足事实）
 */
export function validateProduct(input, options = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return '请求必须为商品信息对象。';
  const data = /** @type {Record<string, unknown>} */ (input);
  const hasImage = Boolean(options.hasImage);

  const rules = /** @type {const} */ ([
    ['name', 2, 60],
    ['audience', hasImage ? 0 : 2, 100],
    ['sellingPoints', hasImage ? 0 : 10, 600],
  ]);
  for (const [key, min, max] of rules) {
    const value = data[key];
    if (typeof value !== 'string') return `字段 ${key} 必须是文本。`;
    if (value.trim().length < min || value.trim().length > max) return `字段 ${key} 长度应为 ${min}–${max} 字。`;
  }
  if (typeof data.platform !== 'string' || !PLATFORMS.includes(data.platform)) return '请选择支持的销售平台。';
  if (typeof data.tone !== 'string' || !TONES.includes(data.tone)) return '请选择支持的文案风格。';
  if (data.emoji !== undefined && typeof data.emoji !== 'boolean') return '字段 emoji 必须是布尔值。';
  if (Object.keys(data).some(key => !['name', 'audience', 'sellingPoints', 'platform', 'tone', 'emoji'].includes(key))) return '包含不支持的字段。';
  return null;
}

const IMAGE_PREFIX = /^data:image\/(jpeg|png|webp);base64,/;
/** base64 体积上限 ≈ 1.6MB，对应约 1200KB 原始图。 */
const IMAGE_MAX_CHARS = 2_200_000;

/**
 * 校验商品图（data URL）。图片只在本次生成中使用，不落盘。
 * @param {unknown} image
 * @returns {string | null} 错误信息，null 表示通过
 */
export function validateImage(image) {
  if (typeof image !== 'string' || !image) return '图片格式不正确。';
  if (!IMAGE_PREFIX.test(image)) return '只支持 JPEG、PNG 或 WebP 图片。';
  if (image.length > IMAGE_MAX_CHARS) return '图片太大了，请压缩后重试（建议 1.5MB 以内）。';
  return null;
}
