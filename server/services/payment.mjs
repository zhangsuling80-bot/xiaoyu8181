import { createSign, createVerify } from 'node:crypto';
import { config } from '../lib/config.mjs';

export class PaymentError extends Error {
  /** @param {string} code @param {string} message @param {number} status */
  constructor(code, message, status = 503) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function paymentMode() {
  return config.payment.mode;
}

export function isDemo() {
  return config.payment.mode === 'demo';
}

/** @param {string} key */
function toPrivateKeyPem(key) {
  if (key.includes('BEGIN')) return key.replace(/\\n/g, '\n');
  const body = key.replace(/\s+/g, '').match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n`;
}

/** @param {string} key */
function toPublicKeyPem(key) {
  if (key.includes('BEGIN')) return key.replace(/\\n/g, '\n');
  const body = key.replace(/\s+/g, '').match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----\n`;
}

/** 支付宝要求北京时间 yyyy-MM-dd HH:mm:ss。 */
function beijingTimestamp() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return now.toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * 待签名串：剔除 sign 与 sign_type，按键名字典序拼接，值不做 URL 编码。
 * @param {Record<string, string>} params
 */
function signContent(params) {
  return Object.keys(params)
    .filter((key) => key !== 'sign' && key !== 'sign_type')
    .filter((key) => params[key] !== undefined && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
}

/**
 * 生成电脑网站支付跳转链接。
 * @param {{outTradeNo: string, amountCents: number, subject: string}} order
 */
export function buildAlipayPageUrl(order) {
  if (config.payment.mode !== 'alipay') {
    throw new PaymentError('PAYMENT_NOT_CONFIGURED', '支付宝密钥未配置完整，无法发起真实支付。');
  }
  const { appId, privateKey, gateway, notifyUrl, returnUrl } = config.payment.alipay;
  /** @type {Record<string, string>} */
  const params = {
    app_id: appId,
    method: 'alipay.trade.page.pay',
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: beijingTimestamp(),
    version: '1.0',
    biz_content: JSON.stringify({
      out_trade_no: order.outTradeNo,
      product_code: 'FAST_INSTANT_TRADE_PAY',
      total_amount: (order.amountCents / 100).toFixed(2),
      subject: order.subject.replace(/[^\u4e00-\u9fa5A-Za-z0-9\s\-_.]/g, ''),
      timeout_express: '30m',
    }),
  };
  if (notifyUrl) params.notify_url = notifyUrl;
  if (returnUrl) params.return_url = returnUrl;

  let sign;
  try {
    sign = createSign('RSA-SHA256')
      .update(signContent(params), 'utf8')
      .sign(toPrivateKeyPem(privateKey), 'base64');
  } catch {
    throw new PaymentError('PAYMENT_KEY_INVALID', '支付宝应用私钥格式无法解析，请检查 ALIPAY_PRIVATE_KEY。');
  }

  const query = Object.entries({ ...params, sign })
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  return `${gateway}?${query}`;
}

/**
 * 校验异步通知签名。返回 false 时调用方必须丢弃该通知。
 * @param {Record<string, string>} params
 */
export function verifyAlipayNotify(params) {
  const { publicKey } = config.payment.alipay;
  if (!publicKey || !params.sign) return false;
  try {
    const verifier = createVerify('RSA-SHA256').update(signContent(params), 'utf8');
    return verifier.verify(toPublicKeyPem(publicKey), params.sign, 'base64');
  } catch {
    return false;
  }
}

/**
 * 通知里的支付宝侧字段与本地订单一致才算有效。
 * @param {{ outTradeNo: string, amountCents: number }} order
 * @param {Record<string, string>} params
 */
export function notifyMatches(order, params) {
  const amount = Number(params.total_amount);
  return params.app_id === config.payment.alipay.appId
    && params.out_trade_no === order.outTradeNo
    && Number.isFinite(amount)
    && Math.round(amount * 100) === order.amountCents;
}

/** @param {string} status */
export function isPaidStatus(status) {
  return status === 'TRADE_SUCCESS' || status === 'TRADE_FINISHED';
}
