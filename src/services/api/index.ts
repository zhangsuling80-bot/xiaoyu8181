import type { BatchResult, ComplianceResult, CopyPack, Job, JobSummary, Order, ProductInput, ServiceStatus, SharedCopy, User } from '../../types';

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ApiError('NETWORK', '无法连接本地服务，请确认 npm run dev 仍在运行。', 0);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(body?.error?.code ?? 'HTTP_ERROR', body?.error?.message ?? `请求失败（${response.status}）。`, response.status);
  }
  if (!body) throw new ApiError('BAD_RESPONSE', '服务返回格式异常。', response.status);
  return body as T;
}

const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const getStatus = () => request<ServiceStatus>('/status');

export const me = () => request<{ user: User | null }>('/auth/me');

export const login = (email: string, password: string) =>
  request<{ user: User }>('/auth/login', json({ email, password }));

export const register = (email: string, password: string, name: string) =>
  request<{ user: User }>('/auth/register', json({ email, password, name }));

export const logout = () => request<{ ok: true }>('/auth/logout', { method: 'POST' });

export const createJob = (input: ProductInput, image?: string) =>
  request<{ job: Job }>('/jobs', json(image ? { ...input, image } : input));

export const listJobs = () => request<{ jobs: JobSummary[] }>('/jobs');

export const extractReviews = (reviews: string) =>
  request<{ sellingPoints: string[]; pains: string[]; scenes: string[] }>('/reviews/extract', json({ reviews }));

export const createBatch = (input: ProductInput & { platforms: string[] }, image?: string) =>
  request<{ batchId: string; jobs: Job[]; failed: { platform: string; message: string }[] }>(
    '/jobs/batch',
    json(image ? { ...input, image } : input),
  );

export const getBatch = (batchId: string) => request<BatchResult>(`/batches/${batchId}`);

export const getJob = (id: string) => request<{ job: Job; order: Order | null }>(`/jobs/${id}`);

export const retryGeneration = (id: string) =>
  request<{ job: Job }>(`/jobs/${id}/retry`, { method: 'POST' });

export const checkJob = (id: string) =>
  request<ComplianceResult>(`/jobs/${id}/check`, { method: 'POST' });

export const rewriteItem = (id: string, kind: 'title' | 'point', index: number) =>
  request<{ job: Job; text: string; style: string }>(`/jobs/${id}/rewrite`, json({ kind, index }));

export const createShare = (id: string) =>
  request<{ token: string; path: string; views: number }>(`/jobs/${id}/share`, { method: 'POST' });

export const revokeShare = (id: string) =>
  request<{ revoked: number }>(`/jobs/${id}/share`, { method: 'DELETE' });

export const getShared = (token: string) => request<SharedCopy>(`/share/${token}`);

export const saveCopy = (id: string, copy: CopyPack) =>
  request<{ job: Job }>(`/jobs/${id}/copy`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ copy }),
  });

export const createOrder = (jobId: string) =>
  request<{ order: Order; payUrl: string | null; demo: boolean }>('/orders', json({ jobId }));

export const listOrders = () => request<{ orders: Order[] }>('/orders');

export const demoPay = (orderId: string) =>
  request<{ order: Order; job: Job | null; demo: boolean; notice: string }>(`/orders/${orderId}/demo-pay`, { method: 'POST' });
