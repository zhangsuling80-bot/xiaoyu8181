import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { listJobs, listOrders, ApiError } from '../services/api';
import type { JobSummary, Order } from '../types';

function money(cents: number, currency: string) {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(cents / 100);
}

const statusText: Record<string, string> = {
  pending_payment: '待支付',
  paid: '已支付',
  closed: '已关闭',
  refunded: '已退款',
};

export function Orders() {
  const { user, loading: authLoading } = useAuth();
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    Promise.all([listJobs(), listOrders()])
      .then(([jobResult, orderResult]) => {
        if (!active) return;
        setJobs(jobResult.jobs);
        setOrders(orderResult.orders);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof ApiError ? error.message : '加载失败。');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  const paidJobIds = useMemo(
    () => new Set(orders.filter((order) => order.status === 'paid').map((order) => order.jobId)),
    [orders],
  );

  if (authLoading || loading) {
    return (
      <section className="panel" aria-busy="true" aria-label="正在加载作品">
        <div className="skeleton sk-title" />
        <div className="skeleton sk-line" />
        <div className="skeleton sk-line short" />
        <div className="skeleton sk-block" />
        <div className="skeleton sk-line" />
      </section>
    );
  }

  if (!user) {
    return (
      <section className="panel empty-state">
        <span className="eyebrow">ORDERS / 我的作品</span>
        <div className="empty-symbol">单</div>
        <h1>登录后查看作品与订单</h1>
        <p>每个账号只能看到自己的生成记录和购买记录。</p>
        <Link className="button" to="/login" state={{ from: '/orders' }}>去登录</Link>
      </section>
    );
  }

  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">ORDERS / 我的作品</span>
        <h1>作品与订单</h1>
        <p className="muted">当前账号：{user.email}</p>
      </div>

      {message && <div className="notice error" role="alert">{message}</div>}

      <section className="panel">
        <div className="section-heading"><h2>生成记录</h2><span className="fine">{jobs.length} 条</span></div>
        {jobs.length === 0 ? (
          <p className="muted">还没有生成记录。<Link to="/workbench">去写第一个商品 →</Link></p>
        ) : (
          <ul className="record-list">
            {jobs.map((job) => (
              <li key={job.id}>
                <div>
                  <Link to={`/result/${job.id}`} className="record-title">{job.input.name}</Link>
                  <p className="fine">
                    {job.input.platform} · {job.provider === 'openai' ? '大模型' : '规则模板'} ·{' '}
                    {new Date(job.createdAt).toLocaleString('zh-CN')}
                  </p>
                </div>
                <span className={paidJobIds.has(job.id) ? 'badge ok' : 'badge'}>{paidJobIds.has(job.id) ? '已解锁' : '未解锁'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="section-heading"><h2>订单记录</h2><span className="fine">{orders.length} 条</span></div>
        {orders.length === 0 ? (
          <p className="muted">还没有订单。解锁完整文案后会在这里生成订单记录。</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>订单号</th><th>金额</th><th>状态</th><th>时间</th><th /></tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td><code>{order.outTradeNo}</code></td>
                    <td>{money(order.amountCents, order.currency)}</td>
                    <td>{statusText[order.status] ?? order.status}</td>
                    <td className="fine">{new Date(order.paidAt ?? order.createdAt).toLocaleString('zh-CN')}</td>
                    <td><Link to={`/result/${order.jobId}`}>查看</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
