import { useEffect, useState } from 'react';

/**
 * 生成过程中的等待提示。
 * 只展示真实经过的秒数，不做假的阶段推进——后端是一次请求返回，
 * 分不出"正在写标题"还是"正在写详情"，假装分步反而是误导。
 */
export function GenerationProgress({ label = '正在写', hint }: { label?: string; hint?: string }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="gen-panel" role="status" aria-live="polite">
      <div className="gen-head">
        <span className="gen-pulse" aria-hidden="true" />
        <h2>{label}</h2>
        <span className="gen-percent">{seconds}s</span>
      </div>

      <div className="gen-track gen-indeterminate" aria-hidden="true">
        <span className="gen-fill" />
      </div>

      <p className="fine">
        {hint ?? '通常 3–6 秒。生成完成后会自动跳到结果页，请不要关闭页面。'}
        {seconds >= 12 ? ' 这次比平时慢一些，仍在生成中。' : ''}
      </p>

      <div className="gen-skeleton" aria-hidden="true">
        <div className="skeleton sk-line" />
        <div className="skeleton sk-line short" />
        <div className="skeleton sk-block" />
      </div>
    </div>
  );
}
