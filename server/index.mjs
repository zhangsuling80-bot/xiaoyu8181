import { config } from './lib/config.mjs';
import { initStore } from './lib/store.mjs';
import { createApp } from './app.mjs';

await initStore(config.dataFile);

const server = createApp();
server.on('error', (error) => {
  console.error('服务启动失败：', error.message);
  process.exitCode = 1;
});
server.listen(config.port, config.host, () => {
  const ai = config.ai.provider === 'openai' ? `大模型 ${config.ai.model}` : '规则模板模式';
  const origin = `http://${config.host === '0.0.0.0' ? '127.0.0.1' : config.host}:${config.port}`;
  console.info(`服务已启动：${origin} · AI：${ai} · 支付：${config.payment.mode} · 静态托管：${config.serveStatic ? '开' : '关'}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
