const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_SIDE = 1024;

/**
 * 把用户选择的图片压缩成 JPEG data URL：限制长边 1024px，
 * 既够模型识别，也避免请求体过大。
 * @param {File} file
 * @returns {Promise<string>}
 */
export async function toCompressedDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件。');
  if (file.size > MAX_SOURCE_BYTES) throw new Error('图片超过 8MB，请换一张更小的。');

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('这张图片无法读取，请换一张试试。');
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器不支持图片处理。');

  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** data URL 的大致字节数。 */
export function dataUrlBytes(dataUrl: string) {
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.round((base64.length * 3) / 4);
}
