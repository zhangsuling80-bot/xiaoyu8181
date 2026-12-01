import { config, describeServices } from '../lib/config.mjs';
import {
  sendJson, sendError, readBody, parseJson, sessionCookie, isJsonRequest, redirect, clientIp,
} from '../lib/http.mjs';
import { snapshot } from '../lib/store.mjs';
import { PRODUCT_PRICE_CENTS, CURRENCY } from '../domain/order.mjs';
import { validateProduct, validateImage, normalizeProductInput, PLATFORMS } from '../domain/product.mjs';
import { normalizeCopy, buildPreview } from '../domain/copy.mjs';
import { checkCompliance } from '../domain/compliance.mjs';
import { generateCopy, AiError, rewriteItem, extractReviewInsights, aiHealth } from '../services/ai.mjs';
import { createShare, findActiveShare, revokeShare, bumpViews } from '../services/share.mjs';
import {
  normalizeEmail, validateCredentials, createUser, authenticate, issueSession,
  currentUser, currentSessionToken, revokeSession, quotaExceeded, consumeQuota, usedToday, quotaRemaining,
  loginAllowed, recordLoginFailure, clearLoginFailures,
  registerAllowed, recordRegistration,
} from '../services/auth.mjs';
import { createJob, findJob, listJobs, saveFullCopy, recordGenerationError, updateCopy, newBatchId, listBatchJobs } from '../services/jobs.mjs';
import {
  createOrder, findOrderById, findOrderByOutTradeNo, findPaidOrderForJob,
  listOrders, markPaid, hasNotification,
} from '../services/orders.mjs';
import {
  buildAlipayPageUrl, verifyAlipayNotify, notifyMatches, isPaidStatus,
  isDemo, paymentMode, PaymentError,
} from '../services/payment.mjs';

const AUTH_BODY_LIMIT = 4096;
const JOB_BODY_LIMIT = 8192;
const COPY_BODY_LIMIT = 32768;
// 带商品图时请求体是 data URL，单独放宽；图片本身另有体积校验。
const JOB_BODY_LIMIT_IMAGE = 2_500_000;

/**
 * @param {any} job
 * @param {boolean} paid
 */
function publicJob(job, paid) {
  const unlocked = Boolean(paid && job.copy);
  return {
    id: job.id,
    input: job.input,
    preview: job.preview,
    status: paid ? (job.copy ? 'unlocked' : 'paid_pending_generation') : job.status,
    provider: job.provider,
    createdAt: job.createdAt,
    generationError: paid ? job.generationError : null,
    // 只有存在已支付订单时才下发完整内容，客户端无法绕过。
    copy: unlocked ? job.copy : null,
  };
}

/** @param {any} order */
function publicOrder(order) {
  return {
    id: order.id,
    outTradeNo: order.outTradeNo,
    jobId: order.jobId,
    amountCents: order.amountCents,
    currency: order.currency,
    status: order.status,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
  };
}

/**
 * 支付成功后生成完整文案。失败时保留订单，允许重试，不吞掉已付款事实。
 * @param {any} order
 */
async function ensureFullCopy(order) {
  const job = snapshot().jobs.find((item) => item.id === order.jobId);
  if (!job) return null;
  if (job.copy) return job;
  try {
    const result = await generateCopy(job.input);
    await saveFullCopy(job.id, result.copy, result.provider);
  } catch (error) {
    const message = error instanceof AiError ? error.message : '文案生成失败，请稍后重试。';
    await recordGenerationError(job.id, message);
  }
  return snapshot().jobs.find((item) => item.id === order.jobId) ?? null;
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {number} limit
 */
async function readJsonBody(req, limit) {
  if (!isJsonRequest(req)) {
    const error = new Error('请使用 application/json。');
    /** @type {any} */ (error).code = 'JSON_REQUIRED';
    throw error;
  }
  return parseJson(await readBody(req, limit));
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {any} error
 * @param {string} fallback
 */
function handleThrown(res, error, fallback) {
  /** @type {Record<string, [number, string, string]>} */
  const map = {
    BODY_TOO_LARGE: [413, 'BODY_TOO_LARGE', '请求体过大。'],
    INVALID_JSON: [400, 'INVALID_JSON', '请求不是有效 JSON。'],
    JSON_REQUIRED: [415, 'JSON_REQUIRED', '请使用 application/json。'],
  };
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  const mapped = map[code];
  if (mapped) return sendError(res, mapped[0], mapped[1], mapped[2]);
  if (error instanceof AiError) return sendError(res, error.status, error.code, error.message);
  if (error instanceof PaymentError) return sendError(res, error.status, error.code, error.message);
  console.error('接口异常：', error instanceof Error ? error.message : error);
  return sendError(res, 500, 'INTERNAL_ERROR', fallback);
}

/** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
export async function routeApi(req, res) {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;
  const parts = path.split('/').filter(Boolean);
  const method = req.method ?? 'GET';

  // ---------- 公开接口 ----------
  if (method === 'GET' && path === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'shangjia-kuaixie', mode: 'local' });
  }

  if (method === 'GET' && path === '/api/status') {
    return sendJson(res, 200, {
      mode: 'local',
      services: describeServices(),
      // 只说明"能不能用"，不暴露余额或密钥细节。
      aiHealth: aiHealth(),
      product: { priceCents: PRODUCT_PRICE_CENTS, currency: CURRENCY },
      demoPayment: isDemo(),
      // 只暴露次数，不暴露余额或任何密钥信息。
      usage: config.ai.provider === 'openai'
        ? {
          previewToday: usedToday('preview'),
          globalLimit: config.ai.maxDailyGlobal,
          perUserLimit: config.ai.maxPreviewPerDay,
        }
        : null,
    });
  }

  if (method === 'POST' && path === '/api/auth/register') {
    try {
      const ip = clientIp(req);
      if (!registerAllowed(ip)) {
        return sendError(res, 429, 'TOO_MANY_REGISTRATIONS', '同一网络注册过于频繁，请 1 小时后再试。');
      }
      const body = await readJsonBody(req, AUTH_BODY_LIMIT);
      const email = normalizeEmail(String(body.email ?? ''));
      const password = String(body.password ?? '');
      const name = typeof body.name === 'string' ? body.name.slice(0, 20) : '';
      const invalid = validateCredentials(email, password);
      if (invalid) return sendError(res, 400, 'INVALID_CREDENTIALS', invalid);
      const created = await createUser(email, password, name);
      if (!created) return sendError(res, 409, 'EMAIL_TAKEN', '该邮箱已注册，请直接登录。');
      recordRegistration(ip);
      const session = await issueSession(created.id);
      return sendJson(res, 201, { user: created }, { 'Set-Cookie': sessionCookie(config.sessionCookie, session.token, { maxAge: session.maxAge }) });
    } catch (error) {
      return handleThrown(res, error, '注册失败，请稍后重试。');
    }
  }

  if (method === 'POST' && path === '/api/auth/login') {
    try {
      const body = await readJsonBody(req, AUTH_BODY_LIMIT);
      const email = normalizeEmail(String(body.email ?? ''));
      const password = String(body.password ?? '');
      const key = `${clientIp(req)}:${email}`;
      if (!loginAllowed(key)) return sendError(res, 429, 'TOO_MANY_ATTEMPTS', '尝试次数过多，请 10 分钟后再试。');
      const found = await authenticate(email, password);
      if (!found) {
        recordLoginFailure(key);
        return sendError(res, 401, 'LOGIN_FAILED', '邮箱或密码不正确。');
      }
      clearLoginFailures(key);
      const session = await issueSession(found.id);
      return sendJson(res, 200, { user: found }, { 'Set-Cookie': sessionCookie(config.sessionCookie, session.token, { maxAge: session.maxAge }) });
    } catch (error) {
      return handleThrown(res, error, '登录失败，请稍后重试。');
    }
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    await revokeSession(currentSessionToken(req));
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(config.sessionCookie, '', { maxAge: 0 }) });
  }

  if (method === 'GET' && path === '/api/auth/me') {
    return sendJson(res, 200, { user: currentUser(req) });
  }

  // 支付宝异步通知：公网 POST、表单编码，必须返回纯文本 success。
  if (method === 'POST' && path === '/api/payments/alipay/notify') {
    /** @param {string} text */
    const respond = (text) => {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(text);
    };
    try {
      const raw = await readBody(req, 16384);
      const params = Object.fromEntries(new URLSearchParams(raw));
      if (!verifyAlipayNotify(params)) return respond('fail');
      const order = findOrderByOutTradeNo(params.out_trade_no ?? '');
      if (!order || !notifyMatches(order, params)) return respond('fail');
      if (params.notify_id && hasNotification(params.notify_id)) return respond('success');
      if (!isPaidStatus(params.trade_status)) return respond('success');
      const result = await markPaid(order.id, {
        tradeNo: params.trade_no,
        notifyId: params.notify_id,
        provider: 'alipay',
      });
      if (result.outcome !== 'paid' && result.outcome !== 'already') return respond('fail');
      await ensureFullCopy(result.order);
      return respond('success');
    } catch {
      return respond('fail');
    }
  }

  if (method === 'GET' && path === '/api/payments/alipay/return') {
    return redirect(res, '/orders?paid=1');
  }

  // 公开分享页：只下发预览级内容，不含完整文案与作者信息。
  if (method === 'GET' && parts[1] === 'share' && parts[2] && parts.length === 3) {
    const share = findActiveShare(parts[2]);
    if (!share) return sendError(res, 404, 'SHARE_NOT_FOUND', '这个分享链接不存在或已被取消。');
    const job = snapshot().jobs.find((item) => item.id === share.jobId);
    if (!job) return sendError(res, 404, 'SHARE_NOT_FOUND', '这个分享链接不存在或已被取消。');

    void bumpViews(share.token);
    const preview = job.copy
      ? buildPreview(job.copy)
      : { title: job.preview.title, titleStyle: job.preview.titleStyle ?? '', points: job.preview.points };

    return sendJson(res, 200, {
      product: {
        name: job.input.name,
        platform: job.input.platform,
        tone: job.input.tone,
      },
      title: preview.title,
      titleStyle: preview.titleStyle ?? '',
      points: preview.points,
      createdAt: job.createdAt,
      // 本次访问已计入，返回给页面的应当包含本次。
      views: share.views + 1,
    });
  }

  // ---------- 以下全部需要登录 ----------
  if (parts[1] !== 'jobs' && parts[1] !== 'orders' && parts[1] !== 'batches' && parts[1] !== 'reviews') {
    return sendError(res, 404, 'NOT_FOUND', '接口不存在。');
  }
  const user = currentUser(req);
  if (!user) return sendError(res, 401, 'UNAUTHENTICATED', '请先登录后再继续。');

  // 从买家评价提炼卖点：只归纳原文，不做扩写。
  if (method === 'POST' && path === '/api/reviews/extract') {
    try {
      const body = await readJsonBody(req, COPY_BODY_LIMIT);
      const reviews = typeof body.reviews === 'string' ? body.reviews.trim() : '';
      if (reviews.length < 30) {
        return sendError(res, 400, 'REVIEWS_TOO_SHORT', '至少粘贴 30 字买家评价，太短提炼不出内容。');
      }
      if (reviews.length > 8000) {
        return sendError(res, 400, 'REVIEWS_TOO_LONG', '评价内容超过 8000 字，请分批提炼。');
      }

      const globalLimit = config.ai.provider === 'openai' ? config.ai.maxDailyGlobal : Number.MAX_SAFE_INTEGER;
      const exceeded = quotaExceeded(user.id, 'extract', config.ai.maxExtractPerDay, globalLimit);
      if (exceeded === 'global') {
        return sendError(res, 429, 'SITE_QUOTA_EXCEEDED', '本站今日额度已用完，请明天再来。');
      }
      if (exceeded === 'user') {
        return sendError(res, 429, 'EXTRACT_QUOTA_EXCEEDED', '今日评价提炼次数已用完，请明天再试。');
      }

      const insights = await extractReviewInsights(reviews);
      await consumeQuota(user.id, 'extract');
      return sendJson(res, 200, insights);
    } catch (error) {
      return handleThrown(res, error, '提炼失败，请稍后重试。');
    }
  }

  if (method === 'POST' && path === '/api/jobs') {
    try {
      const raw = await readJsonBody(req, JOB_BODY_LIMIT_IMAGE);
      const objectBody = raw && typeof raw === 'object' && !Array.isArray(raw)
        ? /** @type {Record<string, any>} */ (raw)
        : null;
      // 商品图只用于本次生成：先取出，再从入库对象里剔除，避免图片落盘。
      const image = typeof objectBody?.image === 'string' ? objectBody.image.trim() : '';
      if (image) {
        const imageError = validateImage(image);
        if (imageError) return sendError(res, 400, 'INVALID_IMAGE', imageError);
      }
      const body = normalizeProductInput(objectBody ? { ...objectBody } : {});
      delete body.image;

      const invalid = validateProduct(/** @type {any} */ (body), { hasImage: Boolean(image) });
      if (invalid) return sendError(res, 400, 'INVALID_PRODUCT', invalid);
      // 大模型按次计费，全站上限只在真实调用时生效；模板模式不花钱，不受全站上限约束。
      const globalLimit = config.ai.provider === 'openai' ? config.ai.maxDailyGlobal : Number.MAX_SAFE_INTEGER;
      const exceeded = quotaExceeded(user.id, 'preview', config.ai.maxPreviewPerDay, globalLimit);
      if (exceeded === 'global') {
        return sendError(res, 429, 'SITE_QUOTA_EXCEEDED', '本站今日生成额度已用完，请明天再来。');
      }
      if (exceeded === 'user') {
        return sendError(res, 429, 'QUOTA_EXCEEDED', '今日免费预览次数已用完，请明天再试。');
      }
      const result = await generateCopy(/** @type {any} */ (body), image || undefined, { emoji: body.emoji !== false });
      await consumeQuota(user.id, 'preview');
      const job = await createJob(user.id, body, result.copy, result.provider);
      return sendJson(res, 201, { job: publicJob(job, false) });
    } catch (error) {
      return handleThrown(res, error, '生成失败，请稍后重试。');
    }
  }

  if (method === 'GET' && path === '/api/jobs') {
    return sendJson(res, 200, { jobs: listJobs(user.id) });
  }

  // 一次生成多平台：每个平台各建一个独立作品，用 batchId 归组。
  if (method === 'POST' && path === '/api/jobs/batch') {
    try {
      const raw = await readJsonBody(req, JOB_BODY_LIMIT_IMAGE);
      const objectBody = raw && typeof raw === 'object' && !Array.isArray(raw)
        ? /** @type {Record<string, any>} */ (raw)
        : null;
      const image = typeof objectBody?.image === 'string' ? objectBody.image.trim() : '';
      if (image) {
        const imageError = validateImage(image);
        if (imageError) return sendError(res, 400, 'INVALID_IMAGE', imageError);
      }

      const body = normalizeProductInput(objectBody ? { ...objectBody } : {});
      delete body.image;
      const platforms = Array.isArray(body.platforms)
        ? body.platforms.filter((item) => typeof item === 'string')
        : [];
      delete body.platforms;

      if (platforms.length < 2 || platforms.length > 5) {
        return sendError(res, 400, 'INVALID_PLATFORMS', '一次可选 2–5 个平台。');
      }
      if (platforms.some((platform) => !PLATFORMS.includes(platform))) {
        return sendError(res, 400, 'INVALID_PLATFORMS', '包含不支持的平台。');
      }
      if (new Set(platforms).size !== platforms.length) {
        return sendError(res, 400, 'INVALID_PLATFORMS', '平台不能重复选择。');
      }

      const invalid = validateProduct(
        /** @type {any} */ ({ ...body, platform: platforms[0] }),
        { hasImage: Boolean(image) },
      );
      if (invalid) return sendError(res, 400, 'INVALID_PRODUCT', invalid);

      const globalLimit = config.ai.provider === 'openai' ? config.ai.maxDailyGlobal : Number.MAX_SAFE_INTEGER;
      const left = quotaRemaining(user.id, 'preview', config.ai.maxPreviewPerDay, globalLimit);
      if (left < platforms.length) {
        return sendError(
          res, 429, 'BATCH_QUOTA',
          `一次生成 ${platforms.length} 个平台需要 ${platforms.length} 次预览额度，今日还剩 ${left} 次。可以减少平台数量，或明天再试。`,
        );
      }

      const batchId = newBatchId();
      const outcomes = await Promise.all(platforms.map(async (platform, index) => {
        try {
          const product = /** @type {any} */ ({ ...body, platform });
          const result = await generateCopy(product, image || undefined, { emoji: body.emoji !== false });
          await consumeQuota(user.id, 'preview');
          const job = await createJob(user.id, product, result.copy, result.provider, { batchId, batchIndex: index });
          return { platform, job, error: null };
        } catch (error) {
          return { platform, job: null, error: error instanceof AiError ? error.message : '生成失败，请重试。' };
        }
      }));

      const created = outcomes.filter((item) => item.job).map((item) => item.job);
      const failed = outcomes.filter((item) => !item.job).map((item) => ({ platform: item.platform, message: item.error }));

      if (created.length === 0) {
        return sendError(res, 502, 'GENERATION_FAILED', failed[0]?.message ?? '全部平台生成失败，请稍后重试。');
      }

      return sendJson(res, 201, {
        batchId,
        jobs: created.map((job) => publicJob(job, false)),
        failed,
      });
    } catch (error) {
      return handleThrown(res, error, '批量生成失败，请稍后重试。');
    }
  }

  if (method === 'GET' && parts[1] === 'batches' && parts[2] && parts.length === 3) {
    const jobs = listBatchJobs(user.id, parts[2]);
    if (jobs.length === 0) return sendError(res, 404, 'BATCH_NOT_FOUND', '批次不存在或无权访问。');
    return sendJson(res, 200, {
      batchId: parts[2],
      input: jobs[0].input,
      jobs: jobs.map((job) => ({
        ...publicJob(job, Boolean(findPaidOrderForJob(user.id, job.id))),
        platform: job.input.platform,
      })),
    });
  }

  if (method === 'GET' && parts[1] === 'jobs' && parts[2] && parts.length === 3) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    const paidOrder = findPaidOrderForJob(user.id, job.id);
    return sendJson(res, 200, {
      job: publicJob(job, Boolean(paidOrder)),
      order: paidOrder ? publicOrder(paidOrder) : null,
    });
  }

  if (method === 'POST' && parts[1] === 'jobs' && parts[2] && parts[3] === 'retry' && parts.length === 4) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    const paidOrder = findPaidOrderForJob(user.id, job.id);
    if (!paidOrder) return sendError(res, 402, 'PAYMENT_REQUIRED', '该作品尚未完成支付，无法重新生成。');
    await ensureFullCopy(paidOrder);
    const updated = findJob(user.id, job.id);
    return sendJson(res, 200, { job: publicJob(updated, true) });
  }

  // 上架体检：未解锁只检查用户输入，已解锁检查完整文案。
  if (method === 'POST' && parts[1] === 'jobs' && parts[2] && parts[3] === 'check' && parts.length === 4) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    const paidOrder = findPaidOrderForJob(user.id, job.id);
    const full = Boolean(paidOrder && job.copy);
    return sendJson(res, 200, checkCompliance(job.copy, job.input, full));
  }

  // 单条重写：只替换一条标题或卖点，需已支付。
  if (method === 'POST' && parts[1] === 'jobs' && parts[2] && parts[3] === 'rewrite' && parts.length === 4) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    if (!findPaidOrderForJob(user.id, job.id)) {
      return sendError(res, 402, 'PAYMENT_REQUIRED', '该作品尚未完成支付，无法使用单条重写。');
    }
    if (!job.copy) return sendError(res, 409, 'COPY_NOT_READY', '文案还没生成好，请稍后再试。');

    try {
      const body = await readJsonBody(req, JOB_BODY_LIMIT);
      const kind = body.kind === 'title' || body.kind === 'point' ? body.kind : null;
      const index = Number(body.index);
      if (!kind || !Number.isInteger(index) || index < 0) {
        return sendError(res, 400, 'INVALID_TARGET', '请指定要重写的条目类型和序号。');
      }
      const exceeded = quotaExceeded(user.id, 'rewrite', config.ai.maxRewritePerDay, config.ai.maxDailyGlobal);
      if (exceeded) {
        return sendError(res, 429, exceeded === 'global' ? 'SITE_QUOTA_EXCEEDED' : 'REWRITE_QUOTA_EXCEEDED',
          exceeded === 'global' ? '本站今日生成额度已用完，请明天再来。' : '今日重写次数已用完，请明天再试。');
      }

      const { text, style } = await rewriteItem({ input: job.input, copy: job.copy, kind, index });
      /** @type {{ titles: string[], titleStyles: string[], sellingPoints: string[] }} */
      const next = JSON.parse(JSON.stringify(job.copy));
      if (!Array.isArray(next.titleStyles)) next.titleStyles = [];
      if (kind === 'title') {
        if (next.titles.some((item, position) => position !== index && item === text)) {
          return sendError(res, 409, 'DUPLICATE_TITLE', '新标题和已有标题重复了，请再换一次。');
        }
        next.titles[index] = text;
        if (style) next.titleStyles[index] = style;
      } else {
        if (next.sellingPoints.some((item, position) => position !== index && item === text)) {
          return sendError(res, 409, 'DUPLICATE_POINT', '新卖点和已有卖点重复了，请再换一次。');
        }
        next.sellingPoints[index] = text;
      }

      await consumeQuota(user.id, 'rewrite');
      await updateCopy(job.id, next);
      const updated = findJob(user.id, job.id);
      return sendJson(res, 200, { job: publicJob(updated, true), text, style });
    } catch (error) {
      return handleThrown(res, error, '重写失败，请稍后重试。');
    }
  }

  // 创建分享链接：解锁后才能分享。
  if (method === 'POST' && parts[1] === 'jobs' && parts[2] && parts[3] === 'share' && parts.length === 4) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    if (!findPaidOrderForJob(user.id, job.id) || !job.copy) {
      return sendError(res, 402, 'PAYMENT_REQUIRED', '解锁完整文案后才能生成分享链接。');
    }
    const share = await createShare(job.id, user.id);
    return sendJson(res, 200, { token: share.token, path: `/s/${share.token}`, views: share.views });
  }

  if (method === 'DELETE' && parts[1] === 'jobs' && parts[2] && parts[3] === 'share' && parts.length === 4) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    const revoked = await revokeShare(job.id, user.id);
    return sendJson(res, 200, { revoked });
  }

  // 保存编辑后的文案：必须已支付，且结构完整。
  if (method === 'PATCH' && parts[1] === 'jobs' && parts[2] && parts[3] === 'copy' && parts.length === 4) {
    const job = findJob(user.id, parts[2]);
    if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
    if (!findPaidOrderForJob(user.id, job.id)) {
      return sendError(res, 402, 'PAYMENT_REQUIRED', '该作品尚未完成支付，无法保存修改。');
    }
    try {
      const body = await readJsonBody(req, COPY_BODY_LIMIT);
      const normalized = normalizeCopy(body.copy);
      if (!normalized) {
        return sendError(res, 400, 'INVALID_COPY', '文案结构不完整：至少需要 3 个标题、3 条卖点、1 节详情和 2 组问答。');
      }
      await updateCopy(job.id, normalized);
      const updated = findJob(user.id, job.id);
      return sendJson(res, 200, { job: publicJob(updated, true) });
    } catch (error) {
      return handleThrown(res, error, '保存失败，请稍后重试。');
    }
  }

  if (method === 'POST' && path === '/api/orders') {
    try {
      const body = await readJsonBody(req, JOB_BODY_LIMIT);
      const job = findJob(user.id, String(body.jobId ?? ''));
      if (!job) return sendError(res, 404, 'JOB_NOT_FOUND', '作品不存在或无权访问。');
      if (findPaidOrderForJob(user.id, job.id)) {
        return sendError(res, 409, 'ALREADY_PAID', '该作品已购买，可直接查看完整文案。');
      }
      if (paymentMode() === 'off') return sendError(res, 503, 'PAYMENT_DISABLED', '支付功能已关闭，暂时无法下单。');

      const order = await createOrder(user.id, job.id);
      let payUrl = null;
      if (paymentMode() === 'alipay') {
        payUrl = buildAlipayPageUrl({
          outTradeNo: order.outTradeNo,
          amountCents: order.amountCents,
          subject: '上架快写 AI 文案套装',
        });
      } else if (paymentMode() !== 'demo') {
        return sendError(res, 503, 'PAYMENT_NOT_CONFIGURED', '支付宝密钥配置不完整，无法发起真实支付。');
      }
      return sendJson(res, 201, { order: publicOrder(order), payUrl, demo: isDemo() });
    } catch (error) {
      return handleThrown(res, error, '下单失败，请稍后重试。');
    }
  }

  if (method === 'GET' && path === '/api/orders') {
    return sendJson(res, 200, { orders: listOrders(user.id).map(publicOrder) });
  }

  if (method === 'GET' && parts[1] === 'orders' && parts[2] && parts.length === 3) {
    const order = findOrderById(parts[2]);
    if (!order || order.userId !== user.id) return sendError(res, 404, 'ORDER_NOT_FOUND', '订单不存在或无权访问。');
    const job = findJob(user.id, order.jobId);
    return sendJson(res, 200, {
      order: publicOrder(order),
      job: job ? publicJob(job, order.status === 'paid') : null,
    });
  }

  if (method === 'POST' && parts[1] === 'orders' && parts[2] && parts[3] === 'demo-pay' && parts.length === 4) {
    if (!isDemo()) return sendError(res, 403, 'DEMO_DISABLED', '当前不是演示模式，不能使用演示支付。');
    const order = findOrderById(parts[2]);
    if (!order || order.userId !== user.id) return sendError(res, 404, 'ORDER_NOT_FOUND', '订单不存在或无权访问。');
    const result = await markPaid(order.id, { tradeNo: `DEMO-${order.outTradeNo}`, provider: 'demo' });
    const job = await ensureFullCopy(result.order);
    return sendJson(res, 200, {
      order: publicOrder(result.order),
      job: job ? publicJob(job, true) : null,
      demo: true,
      notice: '演示支付：未发生真实扣款，仅用于本地流程验证。',
    });
  }

  return sendError(res, 404, 'NOT_FOUND', '接口不存在。');
}
