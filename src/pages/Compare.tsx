import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getBatch, ApiError } from '../services/api';
import { platformHint } from '../data/platforms';
import type { BatchResult } from '../types';

export function Compare() {
  const { batchId = '' } = useParams();
  const [batch, setBatch] = useState<BatchResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setBatch(null);
    setError('');
    getBatch(batchId)
      .then((value) => { if (active) setBatch(value); })
      .catch((caught: Error) => {
        if (active) setError(caught instanceof ApiError ? caught.message : '无法加载这个批次。');
      });
    return () => { active = false; };
  }, [batchId]);

  if (error) {
    return (
      <section className="panel empty-state">
        <span className="eyebrow">COMPARE</span>
        <h1>无法加载对照</h1>
        <p>{error}</p>
        <Link className="button secondary" to="/workbench">回到工作台</Link>
      </section>
    );
  }

  if (!batch) {
    return (
      <section className="panel" aria-busy="true" aria-label="正在加载对照">
        <div className="skeleton sk-title" />
        <div className="skeleton sk-line" />
        <div className="skeleton sk-block" />
      </section>
    );
  }

  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">COMPARE / 五平台对照</span>
        <h1>{batch.input.name}</h1>
        <p className="muted">
          同一件商品，按各平台规则分别生成。每张卡都能单独解锁完整文案。
        </p>
      </div>

      <div className="diff-strip" aria-label="平台写法差异">
        {batch.jobs.map((job) => (
          <span className="diff-chip" key={job.id}>
            <b>{job.platform}</b>
            {platformHint(job.platform).short}
          </span>
        ))}
      </div>

      <div className="compare-grid compare-grid-wide">
        {batch.jobs.map((job) => (
          <article className="compare-card compare-result" key={job.id}>
            <header>
              <h3>{job.platform}</h3>
              <span className="compare-note">标题上限 {platformLimit(job.platform)} 字 · {job.status === 'unlocked' ? '已解锁' : '仅预览'}</span>
            </header>

            <div className="compare-title">{job.preview.title}</div>

            <ul className="compare-points">
              {job.preview.points.slice(0, 2).map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>

            <footer className="compare-foot">
              <Link className="text-button" to={`/result/${job.id}`}>
                {job.status === 'unlocked' ? '查看完整文案 →' : '查看并解锁 →'}
              </Link>
            </footer>
          </article>
        ))}
      </div>

      <div className="notice">
        <b>怎么看这份对照：</b>同样的商品信息，京东偏参数与关键词堆叠，拼多多是连排关键词，
        抖音要先给 3 秒钩子，小红书是第一人称笔记。每张卡里只有 1 个标题和 2 条卖点，完整内容需在各自页面解锁。
      </div>

      <div className="actions">
        <Link className="button secondary" to="/workbench">再写一个商品</Link>
      </div>
    </>
  );
}

function platformLimit(platform: string) {
  const limits: Record<string, number> = {
    '淘宝 / 天猫': 30,
    京东: 30,
    拼多多: 30,
    抖音电商: 25,
    小红书: 20,
  };
  return limits[platform] ?? 30;
}
