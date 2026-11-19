import { randomToken } from '../lib/crypto.mjs';
import { mutate, snapshot } from '../lib/store.mjs';
import { PRODUCT_PRICE_CENTS, CURRENCY } from '../domain/order.mjs';

function newOutTradeNo() {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  return `SKX${stamp}${randomToken(4).replace(/[^A-Za-z0-9]/g, '').slice(0, 6)}`;
}

/** @param {string} userId @param {string} jobId */
export async function createOrder(userId, jobId) {
  return mutate((state) => {
    const existing = state.orders.find((order) => order.userId === userId
      && order.jobId === jobId
      && (order.status === 'pending_payment' || order.status === 'paid'));
    if (existing) return existing;
    const order = {
      id: `o_${randomToken(9)}`,
      outTradeNo: newOutTradeNo(),
      userId,
      jobId,
      amountCents: PRODUCT_PRICE_CENTS,
      currency: CURRENCY,
      status: 'pending_payment',
      provider: null,
      tradeNo: null,
      paidAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.orders.push(order);
    return order;
  });
}

/** @param {string} orderId */
export function findOrderById(orderId) {
  return snapshot().orders.find((order) => order.id === orderId) ?? null;
}

/** @param {string} outTradeNo */
export function findOrderByOutTradeNo(outTradeNo) {
  return snapshot().orders.find((order) => order.outTradeNo === outTradeNo) ?? null;
}

/** @param {string} userId @param {string} jobId */
export function findPaidOrderForJob(userId, jobId) {
  return snapshot().orders.find((order) => order.userId === userId && order.jobId === jobId && order.status === 'paid') ?? null;
}

/** @param {string} userId */
export function listOrders(userId) {
  return snapshot().orders
    .filter((order) => order.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
}

/**
 * 幂等地把订单标记为已支付。重复通知不会重复交付。
 * @param {string} orderId
 * @param {{tradeNo?: string, notifyId?: string, provider: string}} detail
 */
export async function markPaid(orderId, detail) {
  return mutate((state) => {
    const order = state.orders.find((item) => item.id === orderId);
    if (!order) return { outcome: 'missing', order: null };
    if (order.status === 'paid') return { outcome: 'already', order };
    if (order.status !== 'pending_payment') return { outcome: 'invalid', order };
    order.status = 'paid';
    order.tradeNo = detail.tradeNo ?? null;
    order.provider = detail.provider;
    order.paidAt = new Date().toISOString();
    order.updatedAt = order.paidAt;
    if (detail.notifyId) state.notifications.push({ id: detail.notifyId, orderId, at: order.paidAt });
    return { outcome: 'paid', order };
  });
}

/** @param {string} notifyId */
export function hasNotification(notifyId) {
  return snapshot().notifications.some((item) => item.id === notifyId);
}
