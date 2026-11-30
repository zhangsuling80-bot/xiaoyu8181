/**
 * 卖点图卡渲染：1080×1080，纯 Canvas，不依赖后端或第三方图片服务。
 * 版式先在离线环境用同样的坐标验证过，改这里的数字时请保持比例。
 */

const SIZE = 1080;
const PAD = 96;
const PUNCT = '，。、；：！？';

export interface CardInput {
  index: number;
  total: number;
  text: string;
  product: string;
  platform: string;
}

const FONT_STACK = '"Microsoft YaHei","PingFang SC","Hiragino Sans GB",sans-serif';

/** 按标点切段，保留句末标点。 */
function splitByPunct(text: string): string[] {
  return text.match(/[^，。、；：！？]*[，。、；：！？]?/g)?.filter(Boolean) ?? [text];
}

/**
 * 把文案排成 n 行：优先在标点处断，过长再从中间拆（双字词尽量不被拆散）。
 * 放不下时返回 null，调用方据此缩小字号。
 */
function wrapTo(ctx: CanvasRenderingContext2D, text: string, n: number, maxWidth: number): string[] | null {
  const segs = splitByPunct(text);

  while (segs.length > n) {
    let best = 0;
    let bestLen = Infinity;
    for (let i = 0; i < segs.length - 1; i += 1) {
      const len = segs[i].length + segs[i + 1].length;
      if (len < bestLen) { bestLen = len; best = i; }
    }
    segs.splice(best, 2, segs[best] + segs[best + 1]);
  }

  while (segs.length < n) {
    let longest = 0;
    for (let i = 0; i < segs.length; i += 1) {
      if (ctx.measureText(segs[i]).width > ctx.measureText(segs[longest]).width) longest = i;
    }
    const seg = segs[longest];
    if (seg.length < 4) break;
    // 取接近一半的偶数位置，减少把双字词劈开
    let mid = Math.round(seg.length / 2 / 2) * 2;
    if (mid <= 0 || mid >= seg.length) mid = Math.floor(seg.length / 2);
    segs.splice(longest, 1, seg.slice(0, mid), seg.slice(mid));
  }

  if (segs.some((s) => ctx.measureText(s).width > maxWidth)) return null;
  return segs;
}

function pickLayout(ctx: CanvasRenderingContext2D, text: string) {
  const maxWidth = SIZE - PAD * 2 - 40;
  for (let size = 100; size >= 52; size -= 2) {
    ctx.font = `700 ${size}px ${FONT_STACK}`;
    for (const lines of [1, 2, 3]) {
      const wrapped = wrapTo(ctx, text, lines, maxWidth);
      if (wrapped) return { size, lines: wrapped };
    }
  }
  // 兜底：用户手改过的超长文案，按字符硬切到画布内，最多 4 行，超出补省略号。
  ctx.font = `700 52px ${FONT_STACK}`;
  const maxLines = 4;
  const hardLines: string[] = [];
  let current = '';
  let truncated = false;

  for (const char of text) {
    if (ctx.measureText(current + char).width > maxWidth) {
      if (hardLines.length === maxLines - 1) { truncated = true; break; }
      hardLines.push(current);
      current = char;
    } else {
      current += char;
    }
  }

  if (truncated) {
    let last = current;
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    hardLines.push(`${last}…`);
  } else if (current) {
    hardLines.push(current);
  }

  return { size: 52, lines: hardLines.length > 0 ? hardLines : [text] };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 把一张卖点卡画到给定 canvas 上（canvas 会被设为 1080×1080）。 */
export function renderCard(canvas: HTMLCanvasElement, input: CardInput) {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 背景：竖向浅渐变 + 右上柔光（用径向渐变，避免出现硬边圆弧）
  const bg = ctx.createLinearGradient(0, 0, 0, SIZE);
  bg.addColorStop(0, '#f4fafc');
  bg.addColorStop(1, '#eef8fb');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const glow = ctx.createRadialGradient(SIZE * 1.0, -SIZE * 0.05, 0, SIZE * 1.0, -SIZE * 0.05, SIZE * 0.62);
  glow.addColorStop(0, 'rgba(203,232,242,0.85)');
  glow.addColorStop(1, 'rgba(203,232,242,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // 顶部品牌
  ctx.font = `400 30px ${FONT_STACK}`;
  ctx.fillStyle = '#5c7d8e';
  ctx.fillText('上架快写', PAD, PAD);

  // 右上平台标签
  ctx.font = `400 28px ${FONT_STACK}`;
  const tagWidth = ctx.measureText(input.platform).width;
  const tagX = SIZE - PAD - tagWidth - 44;
  roundRect(ctx, tagX, PAD - 10, tagWidth + 44, 54, 27);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cfe6ee';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0b7f9b';
  ctx.fillText(input.platform, tagX + 22, PAD + 2);

  // 主文案
  const { size, lines } = pickLayout(ctx, input.text);
  ctx.font = `700 ${size}px ${FONT_STACK}`;
  const lineHeight = Math.round(size * 1.45);
  const totalHeight = lineHeight * lines.length;
  const top = Math.round((SIZE - totalHeight) / 2);

  ctx.fillStyle = '#0b8aa6';
  roundRect(ctx, PAD - 30, top + 14, 14, totalHeight - 30, 7);
  ctx.fill();

  ctx.fillStyle = '#12384a';
  lines.forEach((line, i) => ctx.fillText(line, PAD, top + i * lineHeight));

  // 底部商品与说明
  ctx.font = `700 46px ${FONT_STACK}`;
  ctx.fillStyle = '#24566b';
  ctx.fillText(input.product, PAD, SIZE - PAD - 92);

  ctx.font = `400 26px ${FONT_STACK}`;
  ctx.fillStyle = '#8aa3b0';
  ctx.fillText('以商品页参数为准', PAD, SIZE - PAD - 28);

  // 右下序号
  const label = `${String(input.index).padStart(2, '0')} / ${String(input.total).padStart(2, '0')}`;
  ctx.font = `700 30px ${FONT_STACK}`;
  ctx.fillStyle = '#9fb8c4';
  ctx.textAlign = 'right';
  ctx.fillText(label, SIZE - PAD, SIZE - PAD - 28);
  ctx.textAlign = 'left';
}

/** 触发浏览器下载单张卡片。 */
export function downloadCard(input: CardInput, filename: string) {
  const canvas = document.createElement('canvas');
  renderCard(canvas, input);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, 'image/png');
}
