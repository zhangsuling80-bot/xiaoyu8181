import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { GenerationProgress } from '../components/GenerationProgress';
import { createJob, createBatch, extractReviews, ApiError } from '../services/api';
import { examples, findExample } from '../data/examples';
import { platformHint } from '../data/platforms';
import { toCompressedDataUrl, dataUrlBytes } from '../utils/image';
import type { ProductInput } from '../types';

const empty: ProductInput = { name: '', audience: '', sellingPoints: '', platform: '淘宝 / 天猫', tone: '专业可信', emoji: true };

export function Workbench() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState<ProductInput>(empty);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [image, setImage] = useState<{ url: string; bytes: number } | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviews, setReviews] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [insights, setInsights] = useState<{ sellingPoints: string[]; pains: string[]; scenes: string[] } | null>(null);

  const hasImage = Boolean(image);

  async function pickImage(file?: File | null) {
    if (!file) return;
    setImageBusy(true);
    setMessage('');
    try {
      const url = await toCompressedDataUrl(file);
      setImage({ url, bytes: dataUrlBytes(url) });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '图片处理失败，请换一张。');
    } finally {
      setImageBusy(false);
    }
  }

  useEffect(() => {
    const preset = findExample(params.get('example'));
    if (preset) setForm(preset.input);
  }, [params]);

  const update = (key: keyof ProductInput, value: string) => setForm((old) => ({ ...old, [key]: value }));

  async function handleExtract() {
    const text = reviews.trim();
    if (text.length < 30) {
      setMessage('至少粘贴 30 字买家评价，太短提炼不出内容。');
      return;
    }
    setExtracting(true);
    setMessage('');
    try {
      const data = await extractReviews(text);
      setInsights(data);
      if (data.sellingPoints.length === 0) {
        setMessage('这段评价里没提炼到可用的卖点，换几条更具体的评价试试。');
      }
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : '提炼失败，请稍后重试。');
    } finally {
      setExtracting(false);
    }
  }

  function fillPoints() {
    if (!insights || insights.sellingPoints.length === 0) return;
    const text = `${insights.sellingPoints.join('；')}。`.slice(0, 600);
    setForm((old) => ({ ...old, sellingPoints: text }));
    setMessage(`已填入 ${insights.sellingPoints.length} 条卖点，可以继续改。`);
  }

  function prepare(): ProductInput | null {
    const normalized = {
      ...form,
      name: form.name.trim(),
      audience: form.audience.trim(),
      sellingPoints: form.sellingPoints.trim(),
    };
    if (normalized.name.length < 2) {
      setMessage('商品名称至少 2 字。');
      return null;
    }
    if (!hasImage && (normalized.audience.length < 2 || normalized.sellingPoints.length < 10)) {
      setMessage('目标受众至少 2 字，核心卖点至少 10 字；或者上传一张商品图，用图补足信息。');
      return null;
    }
    return normalized;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = prepare();
    if (!normalized) return;
    setBusy(true);
    setMessage('');
    try {
      const startedAt = Date.now();
      const { job } = await createJob(normalized, image?.url);
      // 让生成过程至少完整呈现一轮，避免一闪而过。
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1000) await new Promise((resolve) => window.setTimeout(resolve, 1000 - elapsed));
      navigate(`/result/${job.id}`);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : '生成失败，请稍后重试。');
      setBusy(false);
    }
  }

  /** 一次生成全部五个平台，生成完进入对照页。 */
  async function submitBatch() {
    const normalized = prepare();
    if (!normalized) return;
    setBusy(true);
    setMessage('');
    try {
      const { batchId } = await createBatch(
        {
          ...normalized,
          platforms: ['淘宝 / 天猫', '京东', '拼多多', '抖音电商', '小红书'],
        },
        image?.url,
      );
      navigate(`/compare/${batchId}`);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : '批量生成失败，请稍后重试。');
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">WORKBENCH / 文案工作台</span>
        <h1>先把商品说清楚</h1>
        <p className="muted">填写真实信息，生成一套可以直接上架的文案。免费只给预览，完整内容需解锁。</p>
      </div>

      <div className="workspace-grid">
        <section className="panel">
          <div className="section-heading">
            <h2>{busy ? '正在写' : '商品信息'}</h2>
            <button className="text-button" type="button" disabled={busy} onClick={() => { setForm(examples[0].input); setMessage(''); }}>填入示例</button>
          </div>

          {busy ? <GenerationProgress /> : (
          <>
          {!user && (
            <div className="notice">
              生成需要登录，账号用于保存你的文案。<Link to="/login" state={{ from: '/workbench' }}>去登录 →</Link>
            </div>
          )}

          <form
            onSubmit={submit}
            onPaste={(event) => {
              const file = Array.from(event.clipboardData.files)[0];
              if (file && file.type.startsWith('image/')) {
                event.preventDefault();
                void pickImage(file);
              }
            }}
          >
            <fieldset disabled={busy || !user}>
              <div className="form-section"><b>01</b> 商品信息<em>越具体，文案越准</em></div>

              <label htmlFor="name">商品名称 <span>2–60 字</span></label>
              <input id="name" required minLength={2} maxLength={60} value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="例如：轻行随身帆布袋" />

              <div className="image-field">
                <label htmlFor="product-image">商品图片 <span>可选 · 有图可不填卖点</span></label>
                {image ? (
                  <div className="image-preview">
                    <img src={image.url} alt="商品图预览" />
                    <div className="image-meta">
                      <span className="fine">{Math.max(1, Math.round(image.bytes / 1024))} KB · 只用于本次生成，不保存</span>
                      <button type="button" className="text-button" onClick={() => setImage(null)}>移除图片</button>
                    </div>
                  </div>
                ) : (
                  <label
                    className="image-drop"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      void pickImage(event.dataTransfer.files?.[0]);
                    }}
                  >
                    <input
                      id="product-image"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => void pickImage(event.target.files?.[0])}
                    />
                    <span>{imageBusy ? '正在处理图片…' : '拖入商品图，或点击选择（也可以直接粘贴）'}</span>
                  </label>
                )}
              </div>

              <label htmlFor="audience">目标受众 <span>{hasImage ? '可选' : '2–100 字'}</span></label>
              <input id="audience" required={!hasImage} minLength={hasImage ? 0 : 2} maxLength={100} value={form.audience} onChange={(event) => update('audience', event.target.value)} placeholder="谁会使用这件商品？" />

              <label htmlFor="sellingPoints">核心卖点 <span>{hasImage ? '可选 · 有图可不填' : `${form.sellingPoints.length}/600`}</span></label>
              <textarea id="sellingPoints" rows={6} required={!hasImage} minLength={hasImage ? 0 : 10} maxLength={600} value={form.sellingPoints} onChange={(event) => update('sellingPoints', event.target.value)} placeholder="写清材质、功能、使用场景与可核实的差异点，用逗号或分号分隔。" />

              <p className="fine">
                {hasImage
                  ? '已上传商品图：模型会优先依据图中可见的品类、颜色、材质与包装来写，无法确认的参数仍用中性表述。'
                  : '只填写你确认无误的事实。没有依据的认证、销量或功效不会被写入文案。'}
              </p>

              <div className="review-helper">
                <div className="review-head">
                  <b>不会写卖点？</b>
                  <span>粘贴买家评价，自动提炼</span>
                  <button className="text-button" type="button" onClick={() => setReviewOpen((open) => !open)}>
                    {reviewOpen ? '收起' : '展开'}
                  </button>
                </div>

                {reviewOpen && (
                  <>
                    <textarea
                      rows={4}
                      value={reviews}
                      maxLength={8000}
                      onChange={(event) => setReviews(event.target.value)}
                      placeholder="一行一条，粘贴 5–10 条真实评价。只归纳评价里写过的内容，不补造参数。"
                      aria-label="买家评价"
                    />
                    <div className="actions">
                      <button className="button secondary" type="button" disabled={extracting} onClick={() => void handleExtract()}>
                        {extracting ? <><span className="spinner" aria-hidden="true" />提炼中…</> : '提炼卖点'}
                      </button>
                      <span className="fine">每天 20 次 · 不消耗预览额度</span>
                    </div>

                    {insights && insights.sellingPoints.length > 0 && (
                      <div className="insight-box">
                        <span className="insight-label">可写的卖点</span>
                        <ul className="insight-list">
                          {insights.sellingPoints.map((item) => <li key={item}>{item}</li>)}
                        </ul>
                        <button className="button small" type="button" onClick={fillPoints}>填入核心卖点</button>

                        {insights.pains.length > 0 && (
                          <>
                            <span className="insight-label">买家顾虑</span>
                            <div className="insight-chips">
                              {insights.pains.map((item) => <span className="chip" key={item}>{item}</span>)}
                            </div>
                          </>
                        )}

                        {insights.scenes.length > 0 && (
                          <>
                            <span className="insight-label">使用场景</span>
                            <div className="insight-chips">
                              {insights.scenes.map((item) => <span className="chip" key={item}>{item}</span>)}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="form-section"><b>02</b> 平台与风格<em>决定标题长度、语气与结构</em></div>

              <div className="form-row">
                <div>
                  <label htmlFor="platform">销售平台</label>
                  <select id="platform" value={form.platform} onChange={(event) => update('platform', event.target.value)}>
                    {['淘宝 / 天猫', '京东', '拼多多', '抖音电商', '小红书'].map((value) => <option key={value}>{value}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="tone">文案风格</label>
                  <select id="tone" value={form.tone} onChange={(event) => update('tone', event.target.value)}>
                    {['专业可信', '简洁直接', '温暖自然'].map((value) => <option key={value}>{value}</option>)}
                  </select>
                </div>
              </div>

              <p className="fine platform-hint">{platformHint(form.platform).hint}</p>

              {(form.platform === '小红书' || form.platform === '抖音电商') && (
                <label className="check-row" htmlFor="use-emoji">
                  <input
                    id="use-emoji"
                    type="checkbox"
                    checked={form.emoji !== false}
                    onChange={(event) => setForm((old) => ({ ...old, emoji: event.target.checked }))}
                  />
                  <span>使用 emoji（{form.platform === '小红书' ? '建议 1–2 个' : '最多 1 个'}）</span>
                </label>
              )}

              <div className="actions">
                <button className="button" type="submit" aria-busy={busy}>
                  {busy ? <><span className="spinner" aria-hidden="true" />正在生成…</> : '生成免费预览'}
                </button>
                <button className="button secondary" type="button" disabled={busy} onClick={() => void submitBatch()}>
                  一次生成五平台
                </button>
                <button type="button" className="button secondary" disabled={busy} onClick={() => { setForm(empty); setImage(null); setMessage(''); }}>清空</button>
              </div>
              <p className="fine">五平台对照会一次生成 5 份文案，消耗 5 次预览额度；单独生成只消耗 1 次。</p>
            </fieldset>
          </form>

          {message && <div className="notice error" role="alert">{message}</div>}
          </>
          )}
        </section>

        <aside className="panel sidebar">
          <span className="badge">怎么写得更好</span>
          <h2>决定文案质量的三件事</h2>
          <ul>
            <li><b>卖点要具体。</b>「容量 12L、可折叠」比「大容量」有用得多。</li>
            <li><b>受众要收敛。</b>写清一个具体人群，比「所有人」更容易写出有效的标题。</li>
            <li><b>风格要和平台匹配。</b>小红书偏口语，京东偏参数，天猫介于两者之间。</li>
          </ul>
          <hr />
          <h3>生成范围</h3>
          <p>5 个标题 · 5 条卖点 · 详情页分节文案 · 3 条社媒短文案 · 5 组买家问答</p>
          <p className="fine">免费预览只展示 1 个标题和 2 条卖点，其余内容在解锁后交付。</p>
        </aside>
      </div>
    </>
  );
}
