import { useEffect, useRef, useState } from 'react';
import { renderCard, downloadCard, type CardInput } from '../utils/cards';

interface Props {
  points: string[];
  product: string;
  platform: string;
  onClose: () => void;
}

/** 卖点图卡预览与下载。渲染全部在本地完成，图片不会上传。 */
export function CardStudio({ points, product, platform, onClose }: Props) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const key = points.join('|');

  const inputs: CardInput[] = points.map((text, index) => ({
    index: index + 1,
    total: points.length,
    text,
    product,
    platform,
  }));

  useEffect(() => {
    inputs.forEach((input, index) => {
      const canvas = refs.current[index];
      if (canvas) renderCard(canvas, input);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, product, platform]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  async function downloadAll() {
    setBusy(true);
    try {
      for (let i = 0; i < inputs.length; i += 1) {
        downloadCard(inputs[i], `卖点图卡-${i + 1}.png`);
        // 浏览器对连续下载有节流，间隔一下更稳。
        await new Promise((resolve) => window.setTimeout(resolve, 280));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-mask" role="dialog" aria-modal="true" aria-label="卖点图卡">
      <div className="modal">
        <header className="modal-head">
          <div>
            <h2>卖点图卡</h2>
            <p className="fine">1080×1080，可直接发小红书或朋友圈。全部在本机渲染，图片不会上传。</p>
          </div>
          <button className="text-button" type="button" onClick={onClose}>关闭</button>
        </header>

        <div className="card-grid">
          {inputs.map((input, index) => (
            <figure className="card-item" key={input.text}>
              <canvas
                className="card-canvas"
                ref={(element) => { refs.current[index] = element; }}
                aria-label={`第 ${index + 1} 张卖点图卡`}
              />
              <figcaption>
                <span className="fine">第 {index + 1} 张</span>
                <button
                  className="button small secondary"
                  type="button"
                  onClick={() => downloadCard(input, `卖点图卡-${index + 1}.png`)}
                >
                  下载
                </button>
              </figcaption>
            </figure>
          ))}
        </div>

        <footer className="modal-foot">
          <button className="button" type="button" disabled={busy} onClick={() => void downloadAll()}>
            {busy ? '正在下载…' : `下载全部 ${inputs.length} 张`}
          </button>
          <span className="fine">批量下载时浏览器可能会询问是否允许多文件下载。</span>
        </footer>
      </div>
    </div>
  );
}
