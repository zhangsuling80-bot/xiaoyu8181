import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { GenerationProgress } from '../components/GenerationProgress';
import { createJob, ApiError } from '../services/api';
import { examples, findExample } from '../data/examples';
import type { ProductInput } from '../types';

const empty: ProductInput = { name: '', audience: '', sellingPoints: '', platform: '淘宝 / 天猫', tone: '专业可信' };

export function Workbench() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState<ProductInput>(empty);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const preset = findExample(params.get('example'));
    if (preset) setForm(preset.input);
  }, [params]);

  const update = (key: keyof ProductInput, value: string) => setForm((old) => ({ ...old, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = {
      ...form,
      name: form.name.trim(),
      audience: form.audience.trim(),
      sellingPoints: form.sellingPoints.trim(),
    };
    if (normalized.name.length < 2 || normalized.audience.length < 2 || normalized.sellingPoints.length < 10) {
      setMessage('商品名称、目标受众至少 2 字，核心卖点至少 10 字，不能只填空格。');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const startedAt = Date.now();
      const { job } = await createJob(normalized);
      // 让生成过程至少完整呈现一轮，避免一闪而过。
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1000) await new Promise((resolve) => window.setTimeout(resolve, 1000 - elapsed));
      navigate(`/result/${job.id}`);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : '生成失败，请稍后重试。');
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

          <form onSubmit={submit}>
            <fieldset disabled={busy || !user}>
              <label htmlFor="name">商品名称 <span>2–60 字</span></label>
              <input id="name" required minLength={2} maxLength={60} value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="例如：轻行随身帆布袋" />

              <div className="form-row">
                <div>
                  <label htmlFor="platform">销售平台</label>
                  <select id="platform" value={form.platform} onChange={(event) => update('platform', event.target.value)}>
                    {['淘宝 / 天猫', '京东', '抖音电商', '小红书'].map((value) => <option key={value}>{value}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="tone">文案风格</label>
                  <select id="tone" value={form.tone} onChange={(event) => update('tone', event.target.value)}>
                    {['专业可信', '简洁直接', '温暖自然'].map((value) => <option key={value}>{value}</option>)}
                  </select>
                </div>
              </div>

              <label htmlFor="audience">目标受众 <span>2–100 字</span></label>
              <input id="audience" required minLength={2} maxLength={100} value={form.audience} onChange={(event) => update('audience', event.target.value)} placeholder="谁会使用这件商品？" />

              <label htmlFor="sellingPoints">核心卖点 <span>{form.sellingPoints.length}/600</span></label>
              <textarea id="sellingPoints" rows={6} required minLength={10} maxLength={600} value={form.sellingPoints} onChange={(event) => update('sellingPoints', event.target.value)} placeholder="写清材质、功能、使用场景与可核实的差异点，用逗号或分号分隔。" />

              <p className="fine">只填写你确认无误的事实。没有依据的认证、销量或功效不会被写入文案。</p>
              <div className="actions">
                <button className="button" type="submit" aria-busy={busy}>
                  {busy ? <><span className="spinner" aria-hidden="true" />正在生成…</> : '生成免费预览'}
                </button>
                <button type="button" className="button secondary" disabled={busy} onClick={() => { setForm(empty); setMessage(''); }}>清空</button>
              </div>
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
