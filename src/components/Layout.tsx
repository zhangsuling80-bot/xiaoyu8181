import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';

const links: [string, string][] = [
  ['/', '首页'],
  ['/try', '商家试用'],
  ['/workbench', '文案工作台'],
  ['/orders', '我的作品'],
  ['/checkout', '价格与状态'],
];

export function Layout() {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      setShowTop(window.scrollY > 700);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // 切换页面回到顶部，避免长页面残留滚动位置。
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">跳到主要内容</a>
      <header className={scrolled ? 'header scrolled' : 'header'}>
        <div className="header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">写</span>
            <span>上架快写<small>AI 商品文案工作台</small></span>
          </Link>
          <nav aria-label="主导航">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>
            ))}
          </nav>
          {user ? (
            <div className="account">
              <span className="account-name" title={user.email}>{user.name || user.email}</span>
              <button type="button" className="text-button" onClick={() => void signOut()}>退出</button>
            </div>
          ) : (
            <Link className="button small" to="/login">登录 / 注册</Link>
          )}
        </div>
      </header>
      <main id="main" className="container">
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
      <footer className="footer">
        <span>上架快写 · 从商品信息到上架表达</span>
        <span>Vibe Pay 参赛项目 · <Link to="/service-terms">服务说明</Link></span>
      </footer>
      {showTop && (
        <button
          type="button"
          className="to-top"
          aria-label="回到顶部"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          ↑
        </button>
      )}
    </>
  );
}
