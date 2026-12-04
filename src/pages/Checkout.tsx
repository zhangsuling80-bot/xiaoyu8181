import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStatus } from '../services/api';
import type { ServiceStatus } from '../types';

function money(cents: number, currency: string) {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(cents / 100);
}

export function Checkout() {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    getStatus()
      .then((value) => { if (active) setStatus(value); })
      .catch((error: Error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, []);

  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">价格与状态</span>
        <h1>一次购买，单件商品</h1>
        
      </div>

      <section className="panel checkout">
        <span className={status?.demoPayment ? 'badge warn' : 'badge'}>
          {status ? status.services.payment.label : '读取中…'}
        </span>
        <h2>上架文案套装</h2>
        <div className="price">{status ? money(status.product.priceCents, status.product.currency) : '—'}</div>
        <p className="fine">5 标题 · 5 卖点 · 详情页 · 3 社媒 · 5 问答</p>

        {status && (
          <>
            <hr />
            <div className="status-grid single">
              <div className="status-item"><span>支付</span><strong>{status.services.payment.label}</strong></div>
            </div>

            {status.usage && (
              <p className="fine">
                今日已生成 {status.usage.previewToday} / {status.usage.globalLimit} 次 · 每个账号每天 {status.usage.perUserLimit} 次
              </p>
            )}

            {status.demoPayment && (
              <div className="notice warn">
                支付处于<b>演示模式</b>，解锁时不会产生真实扣款。要开启真实收款，需在 <code>.env</code> 配置支付宝应用 ID、应用私钥与支付宝公钥，并将 <code>PAYMENT_MODE</code> 设为 <code>alipay</code>。
              </div>
            )}
            {status.services.ai.provider === 'template' && (
              <div className="notice warn">
                当前使用<b>规则模板模式</b>，未调用大模型。配置 <code>AI_API_KEY</code> 后自动切换为大模型生成。
              </div>
            )}
          </>
        )}

        {message && <div className="notice error" role="alert">{message}</div>}
        <p><Link to="/workbench">去生成文案 →</Link>　<Link to="/service-terms">服务说明</Link></p>
      </section>
    </>
  );
}
