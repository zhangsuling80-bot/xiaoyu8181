import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../services/api';

export function Login() {
  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const from = (location.state as { from?: string } | null)?.from ?? '/workbench';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'login') await signIn(email.trim(), password);
      else await signUp(email.trim(), password, name.trim());
      navigate(from, { replace: true });
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : '操作失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <section className="panel auth-card">
        <span className="eyebrow">ACCOUNT</span>
        <h1>你已登录</h1>
        <p className="muted">当前账号：{user.email}</p>
        <div className="actions">
          <Link className="button" to="/workbench">去写文案</Link>
          <Link className="button secondary" to="/orders">我的作品</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="panel auth-card">
      <span className="eyebrow">ACCOUNT / 账号</span>
      <h1>{mode === 'login' ? '登录后生成并保存文案' : '创建账号'}</h1>
      <p className="muted">账号用于保存生成记录和已购买的文案，同一个账号下的数据互相隔离。</p>

      <div className="tab-row" role="tablist" aria-label="登录或注册">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'tab active' : 'tab'} onClick={() => { setMode('login'); setMessage(''); }}>登录</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'tab active' : 'tab'} onClick={() => { setMode('register'); setMessage(''); }}>注册</button>
      </div>

      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label htmlFor="email">邮箱</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />

          {mode === 'register' && (
            <>
              <label htmlFor="name">称呼 <span>选填，最多 20 字</span></label>
              <input id="name" maxLength={20} value={name} onChange={(event) => setName(event.target.value)} placeholder="怎么称呼你" />
            </>
          )}

          <label htmlFor="password">密码 <span>至少 8 位</span></label>
          <input id="password" type="password" required minLength={8} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 8 位" />

          <div className="actions">
            <button className="button" type="submit" aria-busy={busy}>
              {busy ? <><span className="spinner" aria-hidden="true" />处理中…</> : mode === 'login' ? '登录' : '注册并登录'}
            </button>
          </div>
        </fieldset>
      </form>

      {message && <div className="notice error" role="alert">{message}</div>}
      <p className="fine">密码使用 scrypt 加盐哈希存储，会话保存在 HttpOnly Cookie 中，页面脚本无法读取。</p>
    </section>
  );
}
