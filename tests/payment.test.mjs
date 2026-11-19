import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

process.env.PAYMENT_MODE = 'alipay';
process.env.ALIPAY_APP_ID = '2021000000000000';
process.env.ALIPAY_PRIVATE_KEY = privateKey;
process.env.ALIPAY_PUBLIC_KEY = publicKey;

const { buildAlipayPageUrl, verifyAlipayNotify, notifyMatches } = await import('../server/services/payment.mjs');

/** @param {string} url */
function queryOf(url) {
  return Object.fromEntries(new URL(url).searchParams);
}

test('生成的支付链接带 RSA2 签名且可被同一公钥验签', () => {
  const url = buildAlipayPageUrl({ outTradeNo: 'SKX20261112000000ABCDEF', amountCents: 300, subject: '上架快写 AI 文案套装' });
  const params = queryOf(url);
  assert.equal(params.app_id, '2021000000000000');
  assert.equal(params.method, 'alipay.trade.page.pay');
  assert.equal(params.sign_type, 'RSA2');
  assert.ok(params.sign.length > 100);
  assert.equal(JSON.parse(params.biz_content).total_amount, '3.00');
  assert.equal(verifyAlipayNotify(params), true);
});

test('篡改金额或订单号后验签失败', () => {
  const params = queryOf(buildAlipayPageUrl({ outTradeNo: 'SKX20261112000000ABCDEF', amountCents: 300, subject: '文案' }));
  assert.equal(verifyAlipayNotify({ ...params, total_amount: '0.01' }), false);
  assert.equal(verifyAlipayNotify({ ...params, out_trade_no: 'OTHER' }), false);
  assert.equal(verifyAlipayNotify({ ...params, sign: 'invalid' }), false);
  assert.equal(verifyAlipayNotify({ out_trade_no: 'X' }), false);
});

test('通知金额与应用必须与本地订单一致', () => {
  const order = { outTradeNo: 'SKX1', amountCents: 300 };
  assert.equal(notifyMatches(order, { app_id: '2021000000000000', out_trade_no: 'SKX1', total_amount: '3.00' }), true);
  assert.equal(notifyMatches(order, { app_id: '2021000000000000', out_trade_no: 'SKX1', total_amount: '0.01' }), false);
  assert.equal(notifyMatches(order, { app_id: 'other', out_trade_no: 'SKX1', total_amount: '3.00' }), false);
  assert.equal(notifyMatches(order, { app_id: '2021000000000000', out_trade_no: 'SKX2', total_amount: '3.00' }), false);
});
