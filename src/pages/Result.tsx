import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { platformHint } from '../data/platforms';
import { useToast } from '../components/Toast';
import { CompliancePanel } from '../components/CompliancePanel';
import { CopyEditor } from '../components/CopyEditor';
import { CardStudio } from '../components/CardStudio';
import { createOrder, demoPay, getJob, getStatus, retryGeneration, rewriteItem, saveCopy, createShare, revokeShare, ApiError } from '../services/api';
import type { CopyPack, Job, Order, ServiceStatus } from '../types';

function money(cents: number, currency: string) {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(cents / 100);
}

function CopyButton({ text, label = '复制' }: { text: string; label?: string }) {
  const { show } = useToast();
  return (
    <button
      type="button"
      className="text-button copy-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          show('已复制到剪贴板');
        } catch {
          try {
            const area = document.createElement('textarea');
            area.value = text;
            document.body.append(area);
            area.select();
            document.execCommand('copy');
            area.remove();
            show('已复制到剪贴板');
          } catch {
            show('复制失败，请手动选中文本', 'error');
          }
        }
      }}
    >
      {label}
    </button>
  );
}

function toPlainText(job: Job, copy: CopyPack) {
  const lines: string[] = [
    `# ${job.input.name} · 上架文案`,
    `平台：${job.input.platform}　风格：${job.input.tone}`,
    '',
    '## 标题候选',
    ...copy.titles.map((title, index) => `${index + 1}. ${copy.titleStyles?.[index] ? `[${copy.titleStyles[index]}] ` : ''}${title}`),
    '',
    '## 核心卖点',
    ...copy.sellingPoints.map((point, index) => `${index + 1}. ${point}`),
    '',
    '## 详情页文案',
    copy.detail.intro,
    '',
    ...copy.detail.sections.flatMap((section) => [`### ${section.heading}`, section.body, '']),
    `备注：${copy.detail.note}`,
    '',
    '## 社媒短文案',
    ...copy.social.flatMap((item) => [`【${item.channel}】`, item.text, '']),
    '## 买家问答',
    ...copy.faqs.flatMap((faq) => [`Q：${faq.question}`, `A：${faq.answer}`, '']),
  ];
  return lines.join('\n');
}

function toMarkdown(job: Job, copy: CopyPack) {
  const lines: string[] = [
    `# ${job.input.name}`,
    '',
    `- 平台：${job.input.platform}`,
    `- 风格：${job.input.tone}`,
    `- 生成方式：${job.provider === 'openai' ? '大模型' : '规则模板'}`,
    '',
    '## 标题候选',
    ...copy.titles.map((title, index) => `${index + 1}. ${copy.titleStyles?.[index] ? `**${copy.titleStyles[index]}**：` : ''}${title}`),
    '',
    '## 核心卖点',
    ...copy.sellingPoints.map((point, index) => `- ${point}`),
    '',
    '## 详情页文案',
    '',
    copy.detail.intro,
    '',
    ...copy.detail.sections.flatMap((section) => [`### ${section.heading}`, '', section.body, '']),
    `> ${copy.detail.note}`,
    '',
    '## 社媒短文案',
    '',
    ...copy.social.flatMap((item) => [`### ${item.channel}`, '', item.text, '']),
    '## 买家问答',
    '',
    ...copy.faqs.flatMap((faq) => [`**Q：${faq.question}**`, '', `A：${faq.answer}`, '']),
  ];
  return lines.join('\n');
}

export function Result() {
  const { id = '' } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { show } = useToast();
  const [editing, setEditing] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('sec-titles');
  const [copyVersion, setCopyVersion] = useState(0);
  const [rewriting, setRewriting] = useState('');
  const [sharePath, setSharePath] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pendingDemo, setPendingDemo] = useState<Order | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await getJob(id);
      setJob(result.job);
      setOrder(result.order);
      setError('');
    } catch (caught) {
      const apiError = caught as ApiError;
      setError(apiError.status === 401 ? 'UNAUTHENTICATED' : apiError.message);
    }
  }, [id]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setError('UNAUTHENTICATED');
      return;
    }
    void load();
    getStatus().then(setStatus).catch(() => undefined);
  }, [authLoading, user, load]);

  const unlocked = Boolean(job?.copy);
  const plainText = useMemo(() => (job?.copy ? toPlainText(job, job.copy) : ''), [job]);

  async function startPurchase() {
    if (!job) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await createOrder(job.id);
      if (result.payUrl) {
        window.location.assign(result.payUrl);
        return;
      }
      if (result.demo) {
        setPendingDemo(result.order);
        return;
      }
      setMessage('当前支付不可用，请稍后重试。');
    } catch (caught) {
      setMessage(caught instanceof ApiError ? caught.message : '下单失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDemo() {
    if (!pendingDemo) return;
    setBusy(true);
    setMessage('');
    try {
      await demoPay(pendingDemo.id);
      setPendingDemo(null);
      await load();
      show('已解锁完整文案');
    } catch (caught) {
      setMessage(caught instanceof ApiError ? caught.message : '演示支付失败。');
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    if (!job) return;
    setBusy(true);
    setMessage('');
    try {
      await retryGeneration(job.id);
      await load();
    } catch (caught) {
      setMessage(caught instanceof ApiError ? caught.message : '重新生成失败。');
    } finally {
      setBusy(false);
    }
  }

  function download(kind: 'txt' | 'md' = 'txt') {
    if (!job) return;
    const content = kind === 'md' && job.copy ? toMarkdown(job, job.copy) : plainText;
    const blob = new Blob([content], { type: kind === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${job.input.name}-上架文案.${kind}`;
    link.click();
    URL.revokeObjectURL(url);
    show(kind === 'md' ? '已下载 Markdown' : '已下载 TXT');
  }

  // 章节导航跟随滚动高亮：取最后一个已经滚过顶部的区块。
  useEffect(() => {
    if (!unlocked || editing) return;
    const ids = ['sec-titles', 'sec-points', 'sec-detail', 'sec-social', 'sec-faqs', 'sec-export'];
    let ticking = false;

    const compute = () => {
      const offset = 150;
      let current = ids[0];
      for (const id of ids) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= offset) current = id;
      }
      // 滚到底时最后一个区块可能永远到不了顶部，这里直接判给它。
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = ids[ids.length - 1];
      }
      setActiveSection((previous) => (previous === current ? previous : current));
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => { ticking = false; compute(); });
    };

    compute();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [unlocked, editing, job?.id]);

  async function handleShare() {
    if (!job) return;
    setShareBusy(true);
    try {
      const result = await createShare(job.id);
      setSharePath(result.path);
      show('分享链接已生成');
    } catch (caught) {
      show(caught instanceof ApiError ? caught.message : '生成分享链接失败。', 'error');
    } finally {
      setShareBusy(false);
    }
  }

  async function handleRevokeShare() {
    if (!job) return;
    try {
      await revokeShare(job.id);
      setSharePath('');
      show('已取消分享，原链接立即失效');
    } catch {
      show('取消分享失败，请稍后重试。', 'error');
    }
  }

  const canRewrite = Boolean(unlocked && job?.provider === 'openai');

  async function handleRewrite(kind: 'title' | 'point', index: number) {
    if (!job) return;
    setRewriting(`${kind}-${index}`);
    try {
      const result = await rewriteItem(job.id, kind, index);
      setJob(result.job);
      setCopyVersion((value) => value + 1);
      show(kind === 'title' ? '已换一条标题' : '已换一条卖点');
    } catch (caught) {
      show(caught instanceof ApiError ? caught.message : '重写失败，请稍后重试。', 'error');
    } finally {
      setRewriting('');
    }
  }

  if (error === 'UNAUTHENTICATED') {
    return (
      <section className="panel empty-state">
        <span className="eyebrow">RESULT</span>
        <div className="empty-symbol">锁</div>
        <h1>登录后才能查看作品</h1>
        <p>生成记录与已购文案只对账号本人可见。</p>
        <Link className="button" to="/login" state={{ from: `/result/${id}` }}>去登录</Link>
      </section>
    );
  }

  if (error) {
    return (
      <section className="panel empty-state">
        <span className="eyebrow">RESULT</span>
        <h1>无法加载这个作品</h1>
        <p>{error}</p>
        <Link className="button secondary" to="/workbench">回到工作台</Link>
      </section>
    );
  }

  if (!job) {
    return (
      <div className="result-grid" aria-busy="true" aria-label="正在加载作品">
        <section className="panel">
          <div className="skeleton sk-title" />
          <div className="skeleton sk-line" />
          <div className="skeleton sk-line short" />
          <div className="skeleton sk-block" />
          <div className="skeleton sk-line" />
          <div className="skeleton sk-line short" />
        </section>
        <aside className="panel sidebar">
          <div className="skeleton sk-line" />
          <div className="skeleton sk-block" />
        </aside>
      </div>
    );
  }

  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">RESULT / 生成结果</span>
        <h1>{job.input.name}</h1>
        <p className="muted">
          {job.input.platform} · {job.input.tone} ·{' '}
          {job.provider === 'openai' ? '大模型生成' : '规则模板生成'}
        </p>
      </div>

      {job.provider === 'template' && (
        <div className="notice warn">
          当前为<b>规则模板模式</b>：内容由你填写的卖点重组而成，未调用大模型。在 <code>.env</code> 配置 <code>AI_API_KEY</code> 后会切换为大模型生成。
        </div>
      )}

      <div className="result-grid">
        <div>
          {unlocked && !editing && (
            <nav className="section-nav" aria-label="文案章节">
              {[
                ['sec-titles', '标题'],
                ['sec-points', '卖点'],
                ['sec-detail', '详情'],
                ['sec-social', '社媒'],
                ['sec-faqs', '问答'],
                ['sec-export', '导出'],
              ].map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={activeSection === id ? 'active' : undefined}
                  aria-current={activeSection === id ? 'true' : undefined}
                  onClick={() => setActiveSection(id)}
                >
                  {label}
                </a>
              ))}
            </nav>
          )}

          <section className="panel">
            <div className="section-heading">
              <h2>{editing ? '编辑文案' : unlocked ? '完整文案' : '免费预览'}</h2>
              {unlocked && !editing && (
                <div className="head-actions">
                  <button className="text-button" type="button" onClick={() => setEditing(true)}>编辑</button>
                  <CopyButton text={plainText} label="复制全部" />
                </div>
              )}
            </div>

            {editing && job.copy ? (
              <CopyEditor
                initial={job.copy}
                onCancel={() => setEditing(false)}
                onSave={async (next) => {
                  await saveCopy(job.id, next);
                  setJob((old) => (old ? { ...old, copy: next } : old));
                  setCopyVersion((value) => value + 1);
                }}
                onSaved={() => {
                  setEditing(false);
                  show('修改已保存');
                }}
              />
            ) : (
            <>

            <div className="copy-block" id="sec-titles">
              <div className="copy-head">
                <h3>标题</h3>
                <span className="fine title-limit">{job.input.platform} · 上限 {platformHint(job.input.platform).titleMax} 字</span>
                <CopyButton text={unlocked ? job.copy?.titles.join('\n') ?? '' : job.preview.title} />
              </div>
              <ol>{(unlocked ? job.copy?.titles ?? [] : [job.preview.title]).map((title, index) => {
                const style = unlocked ? job.copy?.titleStyles?.[index] ?? '' : job.preview.titleStyle ?? '';
                const busy = rewriting === `title-${index}`;
                return (
                  <li key={`${index}-${title}`} className="fade-item" style={{ animationDelay: `${index * 70}ms` }}>
                    <span className="line-text">{title}</span>
                    {style && <span className="chip style-chip">{style}</span>}
                    {canRewrite && (
                      <button
                        className="text-button rewrite-btn"
                        type="button"
                        disabled={Boolean(rewriting)}
                        onClick={() => void handleRewrite('title', index)}
                      >
                        {busy ? '换…' : '换一条'}
                      </button>
                    )}
                  </li>
                );
              })}</ol>
            </div>

            <div className="copy-block" id="sec-points">
              <div className="copy-head">
                <h3>核心卖点</h3>
                <CopyButton text={unlocked ? job.copy?.sellingPoints.join('\n') ?? '' : job.preview.points.join('\n')} />
              </div>
              <ul>{(unlocked ? job.copy?.sellingPoints ?? [] : job.preview.points).map((point, index) => {
                const busy = rewriting === `point-${index}`;
                return (
                  <li key={`${index}-${point}`} className="fade-item" style={{ animationDelay: `${index * 70}ms` }}>
                    <span className="line-text">{point}</span>
                    {canRewrite && (
                      <button
                        className="text-button rewrite-btn"
                        type="button"
                        disabled={Boolean(rewriting)}
                        onClick={() => void handleRewrite('point', index)}
                      >
                        {busy ? '换…' : '换一条'}
                      </button>
                    )}
                  </li>
                );
              })}</ul>
            </div>

            {unlocked && job.copy && (
              <>
                <div className="copy-block" id="sec-detail">
                  <div className="copy-head"><h3>详情页文案</h3><CopyButton text={job.copy.detail.intro} /></div>
                  <p className="intro">{job.copy.detail.intro}</p>
                  {job.copy.detail.sections.map((section) => (
                    <div key={section.heading} className="sub-block">
                      <h4>{section.heading}</h4>
                      <p className="pre">{section.body}</p>
                    </div>
                  ))}
                  <p className="fine">{job.copy.detail.note}</p>
                </div>

                <div className="copy-block" id="sec-social">
                  <div className="copy-head"><h3>社媒短文案</h3></div>
                  {job.copy.social.map((item) => (
                    <div key={item.channel} className="sub-block">
                      <div className="copy-head"><h4>{item.channel}</h4><CopyButton text={item.text} /></div>
                      <p className="pre">{item.text}</p>
                    </div>
                  ))}
                </div>

                <div className="copy-block" id="sec-faqs">
                  <div className="copy-head"><h3>买家问答</h3></div>
                  {job.copy.faqs.map((faq) => (
                    <div key={faq.question} className="sub-block qa">
                      <h4>{faq.question}</h4>
                      <p>{faq.answer}</p>
                    </div>
                  ))}
                </div>

                <div className="share-box" id="sec-export">
                  {sharePath ? (
                    <>
                      <div className="share-row">
                        <input
                          readOnly
                          aria-label="分享链接"
                          value={`${window.location.origin}${sharePath}`}
                          onFocus={(event) => event.currentTarget.select()}
                        />
                        <CopyButton text={`${window.location.origin}${sharePath}`} label="复制链接" />
                        <button className="text-button" type="button" onClick={() => void handleRevokeShare()}>取消分享</button>
                      </div>
                      <p className="fine">拿到链接的人只能看到 1 个标题和 2 条卖点，看不到完整文案；取消后链接立即失效。</p>
                    </>
                  ) : (
                    <div className="share-row">
                      <button className="button secondary" type="button" disabled={shareBusy} onClick={() => void handleShare()}>
                        {shareBusy ? '生成中…' : '生成分享链接'}
                      </button>
                      <span className="fine">给别人看预览，别人点进来就能自己试</span>
                    </div>
                  )}
                </div>

                <div className="actions">
                  <button className="button" type="button" onClick={() => setCardsOpen(true)}>生成卖点图卡</button>
                  <button className="button secondary" type="button" onClick={() => download('txt')}>下载 TXT</button>
                  <button className="button secondary" type="button" onClick={() => download('md')}>下载 Markdown</button>
                  <Link className="button secondary" to="/workbench">再写一个商品</Link>
                </div>

                {cardsOpen && job.copy && (
                  <CardStudio
                    points={job.copy.sellingPoints}
                    product={job.input.name}
                    platform={job.input.platform}
                    onClose={() => setCardsOpen(false)}
                  />
                )}
              </>
            )}
            </>
            )}
          </section>

          <CompliancePanel jobId={job.id} unlocked={unlocked} version={copyVersion} />
        </div>

        <aside>
          <section className="panel sidebar">
            {unlocked ? (
              <>
                <span className="badge ok">已解锁</span>
                <h2>这套文案已交付</h2>
                <p>已购买内容永久保存在你的账号下，可在<Link to="/orders">我的作品</Link>随时打开。</p>
                <hr />
                <p className="fine">订单号：{order?.outTradeNo}</p>
              </>
            ) : (
              <>
                <span className="badge">未解锁</span>
                <h2>完整内容包含</h2>
                <ul>
                  <li>{job.preview.scope.titles} 个标题</li>
                  <li>{job.preview.scope.sellingPoints} 条核心卖点</li>
                  <li>{job.preview.scope.sections} 节详情页文案</li>
                  <li>{job.preview.scope.social} 条社媒短文案</li>
                  <li>{job.preview.scope.faqs} 组买家问答</li>
                </ul>
                <hr />
                <div className="price">
                  {status ? money(status.product.priceCents, status.product.currency) : '—'}
                </div>
                <p className="fine">一次购买，单件商品，永久可查看。</p>

                <div className="actions">
                  <button className="button" type="button" disabled={busy} onClick={startPurchase}>
                    {busy ? '处理中…' : status?.services.payment.mode === 'alipay' ? '用支付宝支付' : '解锁完整文案'}
                  </button>
                </div>

                {status?.demoPayment && (
                  <div className="notice warn">
                    当前是<b>演示支付模式</b>：确认后不会产生真实扣款，仅用于流程演示。配置支付宝密钥后会切换为真实支付。
                  </div>
                )}

                {pendingDemo && (
                  <div className="demo-confirm">
                    <p>确认模拟支付 {money(pendingDemo.amountCents, pendingDemo.currency)}？</p>
                    <div className="actions">
                      <button className="button" type="button" disabled={busy} onClick={confirmDemo}>确认（不扣款）</button>
                      <button className="button secondary" type="button" disabled={busy} onClick={() => setPendingDemo(null)}>取消</button>
                    </div>
                  </div>
                )}

                {job.generationError && (
                  <div className="notice error">
                    {job.generationError}
                    <div className="actions"><button className="button secondary" type="button" disabled={busy} onClick={retry}>重新生成</button></div>
                  </div>
                )}
              </>
            )}
            {message && <div className="notice error" role="alert">{message}</div>}
          </section>
        </aside>
      </div>
    </>
  );
}
