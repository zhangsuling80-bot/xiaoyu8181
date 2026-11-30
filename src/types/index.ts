export interface ProductInput {
  name: string;
  audience: string;
  sellingPoints: string;
  platform: string;
  tone: string;
  /** 是否使用 emoji（仅小红书/抖音生效） */
  emoji?: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string | null;
}

export interface ServiceStatus {
  mode: 'local';
  services: {
    ai: { provider: 'openai' | 'template' | 'unavailable'; model: string | null; label: string };
    payment: { mode: 'alipay' | 'demo' | 'off' | 'unavailable'; label: string };
    authentication: { enabled: boolean; label: string };
    storage: { enabled: boolean; label: string };
  };
  product: { priceCents: number; currency: 'CNY' };
  demoPayment: boolean;
  usage: { previewToday: number; globalLimit: number; perUserLimit: number } | null;
}

export interface CopyPack {
  titles: string[];
  /** 与 titles 一一对应的结构标签：场景式/痛点式/参数式/情绪式/对比式 */
  titleStyles?: string[];
  sellingPoints: string[];
  detail: {
    intro: string;
    sections: { heading: string; body: string }[];
    note: string;
  };
  social: { channel: string; text: string }[];
  faqs: { question: string; answer: string }[];
}

export interface JobPreview {
  title: string;
  titleStyle?: string;
  points: string[];
  scope: { titles: number; sellingPoints: number; sections: number; social: number; faqs: number };
}

export interface Job {
  id: string;
  input: ProductInput;
  preview: JobPreview;
  status: 'preview' | 'unlocked' | 'paid_pending_generation';
  provider: 'openai' | 'template';
  createdAt: string;
  generationError: string | null;
  copy: CopyPack | null;
}

export interface BatchJob extends Job {
  platform: string;
}

export interface BatchResult {
  batchId: string;
  input: ProductInput;
  jobs: BatchJob[];
}

export interface Order {
  id: string;
  outTradeNo: string;
  jobId: string;
  amountCents: number;
  currency: 'CNY';
  status: 'pending_payment' | 'paid' | 'closed' | 'refunded';
  paidAt: string | null;
  createdAt: string;
}

export interface JobSummary {
  id: string;
  input: ProductInput;
  provider: 'openai' | 'template';
  status: string;
  preview: JobPreview;
  createdAt: string;
}

export type IssueLevel = 'high' | 'medium' | 'low';

export interface ComplianceIssue {
  id: string;
  level: IssueLevel;
  label: string;
  field: string;
  excerpt: string;
  advice: string;
}

export interface ComplianceResult {
  issues: ComplianceIssue[];
  stats: { high: number; medium: number; low: number; total: number };
  scope: 'preview' | 'full';
  fieldCount: number;
  platform?: string;
}

/** 公开分享页的只读内容，只含预览级信息。 */
export interface SharedCopy {
  product: { name: string; platform: string; tone: string };
  title: string;
  titleStyle: string;
  points: string[];
  createdAt: string;
  views: number;
}
