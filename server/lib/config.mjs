import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** 读取项目根目录的 .env（不覆盖已存在的真实环境变量）。 */
function loadEnvFile() {
  let text;
  try {
    text = readFileSync(resolve(process.cwd(), '.env'), 'utf8');
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line) || !line.includes('=')) continue;
    const match = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    if (process.env[key] !== undefined) continue;
    let value = match[2].trim();
    if (value.length > 1 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile();

const alipayAppId = (process.env.ALIPAY_APP_ID ?? '').trim();
const alipayPrivateKey = (process.env.ALIPAY_PRIVATE_KEY ?? '').trim();
const alipayPublicKey = (process.env.ALIPAY_PUBLIC_KEY ?? '').trim();

const alipayConfigured = Boolean(alipayAppId && alipayPrivateKey && alipayPublicKey);
const requestedPaymentMode = (process.env.PAYMENT_MODE ?? '').trim().toLowerCase();
const paymentMode = requestedPaymentMode === 'off'
  ? 'off'
  : requestedPaymentMode === 'alipay'
    ? (alipayConfigured ? 'alipay' : 'unavailable')
    : alipayConfigured ? 'alipay' : 'demo';

const aiApiKey = (process.env.AI_API_KEY ?? '').trim();
const requestedAiProvider = (process.env.AI_PROVIDER ?? '').trim().toLowerCase();
const aiProvider = requestedAiProvider === 'openai'
  ? (aiApiKey ? 'openai' : 'unavailable')
  : requestedAiProvider === 'template'
    ? 'template'
    : aiApiKey ? 'openai' : 'template';

// COOKIE_SECURE 显式设置为 0/1 时优先于 NODE_ENV：
// 纯 HTTP 部署必须为 0，否则浏览器不会回传会话 Cookie，表现为"能打开但登录不上"。
const explicitCookieSecure = (process.env.COOKIE_SECURE ?? '').trim();
const cookieSecure = explicitCookieSecure === '1'
  ? true
  : explicitCookieSecure === '0'
    ? false
    : process.env.NODE_ENV === 'production';

export const config = {
  host: (process.env.HOST ?? '127.0.0.1').trim(),
  port: Number(process.env.PORT ?? 3001),
  // 生产模式下由 Node 直接托管 dist/，实现单端口对外提供页面与接口。
  serveStatic: process.env.SERVE_STATIC === '1' || process.env.NODE_ENV === 'production',
  staticDir: resolve(process.cwd(), process.env.STATIC_DIR ?? 'dist'),
  cookieSecure,
  // 同一 IP 每小时可创建的账号数，用于挡住批量注册刷额度。
  registerPerIpPerHour: Number(process.env.REGISTER_PER_IP_HOURLY ?? 3),
  sessionCookie: 'skx_session',
  sessionDays: 30,
  dataFile: process.env.DATA_FILE ?? resolve(process.cwd(), 'data', 'app-data.json'),
  ai: {
    provider: aiProvider,
    baseUrl: (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey: aiApiKey,
    model: (process.env.AI_MODEL ?? '').trim() || 'gpt-4o-mini',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 60_000),
    maxPreviewPerDay: Number(process.env.AI_PREVIEW_DAILY_LIMIT ?? 8),
    maxRewritePerDay: Number(process.env.AI_REWRITE_DAILY_LIMIT ?? 20),
    // 推理强度：high 会让模型花大量 token 内部思考。文案任务用 none（不推理）最快，
    // 需要更严谨时可在 .env 改成 low 或 high。
    maxExtractPerDay: Number(process.env.AI_MAX_EXTRACT_PER_DAY ?? 20),
    reasoningEffort: process.env.AI_REASONING_EFFORT ?? 'none',
    // 启动后预热一次，避免重启后第一个请求吃冷启动。设为 0 可关闭。
    warmup: process.env.AI_WARMUP !== '0',
    // 全站每日总上限：防止注册多个小号绕过单用户配额，把余额刷空。
    maxDailyGlobal: Number(process.env.AI_DAILY_GLOBAL_LIMIT ?? 200),
  },
  payment: {
    mode: paymentMode,
    alipay: {
      appId: alipayAppId,
      privateKey: alipayPrivateKey,
      publicKey: alipayPublicKey,
      gateway: (process.env.ALIPAY_GATEWAY ?? 'https://openapi.alipay.com/gateway.do').trim(),
      notifyUrl: (process.env.ALIPAY_NOTIFY_URL ?? '').trim(),
      returnUrl: (process.env.ALIPAY_RETURN_URL ?? '').trim(),
    },
  },
};

/** 对外可公开的状态描述，绝不包含密钥。 */
export function describeServices() {
  return {
    ai: {
      provider: config.ai.provider,
      model: config.ai.provider === 'openai' ? config.ai.model : null,
      label: config.ai.provider === 'openai'
        ? '已接入大模型'
        : config.ai.provider === 'template'
          ? '规则模板模式（未接入大模型）'
          : 'AI 未配置',
    },
    payment: {
      mode: config.payment.mode,
      label: config.payment.mode === 'alipay'
        ? '支付宝网页支付'
        : config.payment.mode === 'demo'
          ? '演示模式（不产生真实扣款）'
          : config.payment.mode === 'off'
            ? '支付已关闭'
            : '支付密钥不完整',
    },
    authentication: { enabled: true, label: '邮箱 + 密码' },
    storage: { enabled: true, label: '本地文件存储' },
  };
}
