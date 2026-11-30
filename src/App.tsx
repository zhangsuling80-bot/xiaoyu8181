import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Home } from './pages/Home';

// 首页保持同步加载（首屏要快），其余页面按路由拆包，用到才下载。
const Try = lazy(() => import('./pages/Try').then((m) => ({ default: m.Try })));
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const Workbench = lazy(() => import('./pages/Workbench').then((m) => ({ default: m.Workbench })));
const Result = lazy(() => import('./pages/Result').then((m) => ({ default: m.Result })));
const Compare = lazy(() => import('./pages/Compare').then((m) => ({ default: m.Compare })));
const Orders = lazy(() => import('./pages/Orders').then((m) => ({ default: m.Orders })));
const Checkout = lazy(() => import('./pages/Checkout').then((m) => ({ default: m.Checkout })));
const ServiceTerms = lazy(() => import('./pages/ServiceTerms').then((m) => ({ default: m.ServiceTerms })));
const Shared = lazy(() => import('./pages/Shared').then((m) => ({ default: m.Shared })));

function RouteFallback() {
  return (
    <section className="panel" aria-busy="true" aria-label="正在加载页面">
      <div className="skeleton sk-title" />
      <div className="skeleton sk-line" />
      <div className="skeleton sk-line short" />
      <div className="skeleton sk-block" />
    </section>
  );
}

/** 每个路由单独兜底：加载中有骨架，渲染出错不至于整站白屏。 */
function Page({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<RouteFallback />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="try" element={<Page><Try /></Page>} />
              <Route path="login" element={<Page><Login /></Page>} />
              <Route path="workbench" element={<Page><Workbench /></Page>} />
              <Route path="result/:id" element={<Page><Result /></Page>} />
              <Route path="compare/:batchId" element={<Page><Compare /></Page>} />
              <Route path="orders" element={<Page><Orders /></Page>} />
              <Route path="checkout" element={<Page><Checkout /></Page>} />
              <Route path="service-terms" element={<Page><ServiceTerms /></Page>} />
              <Route path="s/:token" element={<Page><Shared /></Page>} />
              <Route
                path="*"
                element={(
                  <section className="panel empty-state">
                    <h1>页面不存在</h1>
                    <Link className="button" to="/">返回首页</Link>
                  </section>
                )}
              />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
