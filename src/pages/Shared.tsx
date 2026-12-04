import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getShared, ApiError } from '../services/api';
import type { SharedCopy } from '../types';

export function Shared() {
  const { token = '' } = useParams();
  const [data, setData] = useState<SharedCopy | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    getShared(token)
      .then((result) => { if (alive) setData(result); })
      .catch((caught) => {
        if (alive) setError(caught instanceof ApiError ? caught.message : '分享内容加载失败。');
      });
    return () => { alive = false; };
  }, [token]);

  if (error) {
    return (
      <section className="panel empty-state">
        <span className="eyebrow">分享</span>
        <h1>链接打不开了</h1>
        <p>{error}</p>
        <Link className="button" to="/">了解上架快写</Link>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="panel" aria-busy="true">
        <div className="skeleton sk-title" />
        <div className="skeleton sk-line" />
        <div className="skeleton sk-block" />
      </section>
    );
  }

  return (
    <article className="share-page">
      <header className="share-head">
        <span className="eyebrow">分享的文案</span>
        <h1>{data.product.name}</h1>
        <div className="chip-row"><span className="chip">{data.product.platform}</span><span className="chip">{data.product.tone}</span></div>
      </header>

      <section className="panel share-card">
        <div className="copy-head">
          <h2>标题</h2>
          {data.titleStyle && <span className="chip style-chip">{data.titleStyle}</span>}
        </div>
        <p className="share-title">{data.title}</p>

        <h3 className="share-sub">核心卖点</h3>
        <ul className="share-points">
          {data.points.map((point, index) => (
            <li key={index} className="fade-item" style={{ animationDelay: `${index * 80}ms` }}>{point}</li>
          ))}
        </ul>

        <p className="fine">
          分享页只展示预览部分。完整文案还有 5 个标题（五种结构）、5 条卖点、详情页文案和买家问答。
        </p>
      </section>

      <section className="panel pricing-strip">
        <div>
          <h2>给你的商品也写一套</h2>
          <p className="muted">一条 ¥3.00</p>
        </div>
        <div className="actions">
          <Link className="button" to="/workbench">免费试一次 →</Link>
        </div>
      </section>

      <p className="fine share-meta">由上架快写生成 · 已被浏览 {data.views} 次</p>
    </article>
  );
}
