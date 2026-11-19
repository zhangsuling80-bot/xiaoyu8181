/** 金额只由服务端定义，单位为分；不接受客户端定价。 */
export const PRODUCT_PRICE_CENTS = 300;
export const CURRENCY = 'CNY';

/** 仅定义领域模型；当前不创建、不存储、不查询订单。 */
export const ORDER_STATUS = Object.freeze({
  PENDING_PAYMENT: 'pending_payment',
  PAID: 'paid',
  GENERATING: 'generating',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CLOSED: 'closed',
  REFUNDED: 'refunded',
});

const transitions = Object.freeze({
  pending_payment: ['paid', 'closed'],
  paid: ['generating', 'refunded'],
  generating: ['completed', 'failed'],
  completed: ['refunded'],
  failed: ['generating', 'refunded'],
  closed: [],
  refunded: [],
});

/** @param {string} from @param {string} to */
export function canTransition(from, to) {
  return Object.hasOwn(transitions, from) &&
    /** @type {Record<string, readonly string[]>} */ (transitions)[from].includes(to);
}
