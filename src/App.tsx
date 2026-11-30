import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Try } from './pages/Try';
import { Login } from './pages/Login';
import { Workbench } from './pages/Workbench';
import { Result } from './pages/Result';
import { Compare } from './pages/Compare';
import { Orders } from './pages/Orders';
import { Checkout } from './pages/Checkout';
import { ServiceTerms } from './pages/ServiceTerms';
import { Shared } from './pages/Shared';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="try" element={<Try />} />
              <Route path="login" element={<Login />} />
              <Route path="workbench" element={<Workbench />} />
              <Route path="result/:id" element={<Result />} />
              <Route path="compare/:batchId" element={<Compare />} />
              <Route path="orders" element={<Orders />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="service-terms" element={<ServiceTerms />} />
              <Route path="s/:token" element={<Shared />} />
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
