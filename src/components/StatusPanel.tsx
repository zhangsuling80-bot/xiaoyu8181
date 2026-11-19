import { useEffect, useState } from 'react';
import { getStatus } from '../services/api';
import type { ServiceStatus } from '../types';

export function StatusPanel() {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getStatus()
      .then((value) => { if (active) setStatus(value); })
      .catch((caught: Error) => { if (active) setError(caught.message); });
    return () => { active = false; };
  }, []);

  return (
    <section className="panel">
      <div className="section-heading">
        <h2>当前接入状态</h2>
        <span className="badge">{status?.demoPayment ? '演示支付' : '真实支付'}</span>
      </div>
      <p className="muted" role="status">
        {error || (status ? '本地服务已连接，以下状态由服务端返回。' : '正在检查本地服务…')}
      </p>
      {status && (
        <div className="status-grid">
          <div className="status-item"><span>AI 生成</span><strong>{status.services.ai.label}</strong></div>
          <div className="status-item"><span>支付</span><strong>{status.services.payment.label}</strong></div>
          <div className="status-item"><span>登录</span><strong>{status.services.authentication.label}</strong></div>
          <div className="status-item"><span>存储</span><strong>{status.services.storage.label}</strong></div>
        </div>
      )}
    </section>
  );
}
