/**
 * 上架文案体检规则。
 * 说明：这是基于常见平台规则与广告法高频风险词的规则提示，不是法律意见，
 * 也不代表任何平台的最终审核结论。命中项一律表述为"建议核实"。
 */

/** @typedef {'high' | 'medium' | 'low'} Level */

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {Level} level
 * @property {string} label
 * @property {RegExp} pattern
 * @property {string} advice
 */

/** @type {Rule[]} */
export const RULES = [
  {
    id: 'absolute',
    level: 'high',
    label: '绝对化用语',
    pattern: /最佳|最好|最优|最低价|最高级|最先进|最强|第一品牌|销量第一|全国第一|世界第一|顶级|极致|唯一|独家|首创|首个|国家级|世界级/,
    advice: '广告法禁止使用"最高级""第一"类表述，建议改为可核实的具体描述，例如"加厚帆布（420g/m²）"。',
  },
  {
    id: 'percent',
    level: 'high',
    label: '无依据的百分比承诺',
    pattern: /100%|百分百|全网最低|绝对(?:安全|有效|正品|不会)/,
    advice: '百分比或绝对化承诺需要检测报告或证明材料，无法提供时建议删除。',
  },
  {
    id: 'efficacy',
    level: 'high',
    label: '功效或医疗承诺',
    pattern: /治疗|治愈|根治|药效|无副作用|包治|永久有效|零风险|稳赚|必瘦|特效减肥|降血压|降血糖/,
    advice: '普通商品不得宣称医疗功效，建议删除，或仅描述可核实的使用场景。',
  },
  {
    id: 'fake-promo',
    level: 'high',
    label: '虚假促销表述',
    pattern: /仅此一天|最后一天|亏本清仓|亏本甩卖|赔本冲量/,
    advice: '限时、亏本类表述需要真实的活动依据，否则属于虚假促销。',
  },
  {
    id: 'exaggerate',
    level: 'medium',
    label: '夸张表述',
    pattern: /神器|爆款|史上(?:最|第一)|秒杀|抢疯了|断货王/,
    advice: '夸张词容易触发平台审核，建议换成具体卖点或使用场景。',
  },
  {
    id: 'authority',
    level: 'medium',
    label: '资质类表述',
    pattern: /权威认证|国家认证|专利技术|官方指定|专家推荐/,
    advice: '涉及认证、专利、专家推荐的表述需能提供编号或证明，建议补充依据或删除。',
  },
  {
    id: 'compare',
    level: 'medium',
    label: '贬低同行的比较',
    pattern: /优于其他|比同类更好|完胜|吊打|碾压/,
    advice: '不得贬低其他经营者，建议改为描述自身可核实的差异点。',
  },
];

/** 文案中需要逐条检查的字段。 */
const FIELDS = [
  { key: 'title', label: '标题' },
  { key: 'point', label: '卖点' },
  { key: 'intro', label: '详情简介' },
  { key: 'section', label: '详情正文' },
  { key: 'social', label: '社媒文案' },
  { key: 'faq', label: '买家问答' },
];

/**
 * @param {string} text
 * @param {number} index
 * @param {number} length
 */
function excerpt(text, index, length) {
  const start = Math.max(0, index - 10);
  const end = Math.min(text.length, index + length + 10);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

/**
 * 收集待检查的文本片段。
 * @param {any} copy
 * @param {any} input
 * @param {boolean} full 是否包含完整文案（未解锁时只检查用户输入）
 */
export function collectTexts(copy, input, full) {
  /** @type {{ field: string, text: string }[]} */
  const items = [];
  items.push({ field: '商品名称', text: String(input?.name ?? '') });
  items.push({ field: '核心卖点（输入）', text: String(input?.sellingPoints ?? '') });

  if (!full || !copy) return items;

  for (const title of copy.titles ?? []) items.push({ field: '标题', text: title });
  for (const point of copy.sellingPoints ?? []) items.push({ field: '卖点', text: point });
  if (copy.detail?.intro) items.push({ field: '详情简介', text: copy.detail.intro });
  for (const section of copy.detail?.sections ?? []) items.push({ field: '详情正文', text: section.body });
  for (const item of copy.social ?? []) items.push({ field: '社媒文案', text: item.text });
  for (const faq of copy.faqs ?? []) items.push({ field: '买家问答', text: faq.answer });
  return items;
}

/**
 * @param {any} copy
 * @param {any} input
 * @param {boolean} full
 */
export function checkCompliance(copy, input, full) {
  const items = collectTexts(copy, input, full);
  /** @type {{ id: string, level: Level, label: string, field: string, excerpt: string, advice: string }[]} */
  const issues = [];
  const seen = new Set();

  for (const item of items) {
    if (!item.text) continue;
    for (const rule of RULES) {
      const match = rule.pattern.exec(item.text);
      if (!match) continue;
      const dedupeKey = `${rule.id}:${item.field}:${match[0]}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      issues.push({
        id: rule.id,
        level: rule.level,
        label: rule.label,
        field: item.field,
        excerpt: excerpt(item.text, match.index, match[0].length),
        advice: rule.advice,
      });
    }
  }

  // 信息完整度检查：只在完整文案上做，且不重复提示。
  if (full && copy) {
    const body = [
      copy.detail?.intro ?? '',
      ...(copy.detail?.sections ?? []).map((/** @type {any} */ section) => `${section.heading}${section.body}`),
    ].join(' ');
    if (!/规格|尺寸|材质|容量|净含量|参数/.test(body)) {
      issues.push({
        id: 'missing-spec',
        level: 'low',
        label: '缺少规格信息',
        field: '详情正文',
        excerpt: '未检测到规格、材质或参数说明',
        advice: '补上规格/材质/尺寸等参数，能减少售前咨询和退换纠纷。',
      });
    }
    if (!/售后|退换|质保|保修/.test(body)) {
      issues.push({
        id: 'missing-aftercare',
        level: 'low',
        label: '缺少售后说明',
        field: '详情正文',
        excerpt: '未检测到售后或退换说明',
        advice: '补充退换与售后规则，可降低下单犹豫。',
      });
    }
    if (!/发货|物流|快递|时效/.test(body)) {
      issues.push({
        id: 'missing-shipping',
        level: 'low',
        label: '缺少发货信息',
        field: '详情正文',
        excerpt: '未检测到发货或物流说明',
        advice: '写明发货时效与物流方式，能减少"多久发货"的重复咨询。',
      });
    }
  }

  const stats = {
    high: issues.filter((item) => item.level === 'high').length,
    medium: issues.filter((item) => item.level === 'medium').length,
    low: issues.filter((item) => item.level === 'low').length,
    total: issues.length,
  };

  const order = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);

  return { issues, stats, scope: full ? 'full' : 'preview', fieldCount: items.length };
}
