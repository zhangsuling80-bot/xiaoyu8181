import { useEffect, useState } from 'react';

const DEFAULT_STEPS = [
  '正在理解商品信息',
  '正在生成标题候选',
  '正在组织详情页结构',
  '正在准备买家问答',
];

/**
 * 生成过程的阶段动画。注意：这只是过程呈现，不代表后端真的分四步执行。
 */
export function GenerationProgress({ steps = DEFAULT_STEPS }: { steps?: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current < steps.length - 1 ? current + 1 : current));
    }, 1500);
    return () => window.clearInterval(timer);
  }, [steps.length]);

  // 大模型通常需要 5–20 秒；进度条最多到 92%，避免提前"跑满"后一直停着不动。
  const progress = Math.min(92, Math.round(((index + 1) / steps.length) * 100));
  const waiting = index >= steps.length - 1;

  return (
    <div className="gen-panel" role="status" aria-live="polite">
      <div className="gen-head">
        <span className="gen-pulse" aria-hidden="true" />
        <h2>正在写</h2>
        <span className="gen-percent">{progress}%</span>
      </div>
      <div className="gen-track">
        <span className="gen-fill" style={{ width: `${progress}%` }} />
      </div>
      <ol className="gen-steps">
        {steps.map((step, position) => (
          <li
            key={step}
            className={position < index ? 'done' : position === index ? 'active' : ''}
          >
            <span className="gen-dot" aria-hidden="true" />
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div className="gen-skeleton" aria-hidden="true">
        <div className="skeleton sk-line" />
        <div className="skeleton sk-line short" />
        <div className="skeleton sk-block" />
      </div>
      <p className="fine">
        {waiting ? '大模型还在生成，通常需要十几秒，请不要关闭页面。' : '生成通常需要几秒，完成后会自动跳到结果页。'}
      </p>
    </div>
  );
}
