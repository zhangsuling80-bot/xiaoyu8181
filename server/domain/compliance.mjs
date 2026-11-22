/**
 * 上架文案体检规则。
 * 说明：这是基于常见平台规则与广告法高频风险词的规则提示，不是法律意见，
 * 也不代表任何平台的最终审核结论。命中项一律表述为"建议核实"。
 */

import { platformSpec, charCount } from './platforms.mjs';
import { detectCategory } from './category.mjs';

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
 * 平台专属检查：标题长度、品类词、卖点参数、平台敏感词、话题标签、口播钩子与长度。
 * @param {any} copy
 * @param {any} input
 * @param {boolean} full
 */
export function checkPlatform(copy, input, full) {
  const spec = platformSpec(String(input?.platform ?? ''));
  /** @type {{ id: string, level: Level, label: string, field: string, excerpt: string, advice: string }[]} */
  const issues = [];
  if (!copy) return issues;

  /** @type {string[]} */
  const titles = Array.isArray(copy.titles) ? copy.titles : [];
  const checkedTitles = full ? titles : titles.slice(0, 1);
  checkedTitles.forEach((title, index) => {
    const length = charCount(title);
    if (length > spec.titleMax) {
      issues.push({
        id: 'platform-title-length',
        level: 'medium',
        label: `${spec.label}标题超长`,
        field: full ? `标题 ${index + 1}` : '预览标题',
        excerpt: `${length} 字／上限 ${spec.titleMax} 字：${title}`,
        advice: `${spec.label}的标题上限是 ${spec.titleMax} 个字符（含标点），超出会被截断。可以用「换一条」重写，或手动删减。`,
      });
    }
  });

  if (!full) return issues;

  // 拼多多标题是搜索流量位，太短等于浪费曝光
  const fillMin = spec.titleFill ?? 0;
  if (fillMin && titles.length) {
    const short = titles.filter((title) => charCount(title) < fillMin);
    if (short.length) {
      issues.push({
        id: 'platform-title-fill',
        level: 'low',
        label: '标题没写满',
        field: '标题',
        excerpt: `${short.length} 条少于 ${fillMin} 字（上限 ${spec.titleMax} 字）`,
        advice: `${spec.label}的标题直接占搜索流量，建议把规格、人群、场景补到接近上限。`,
      });
    }
  }

  const socialText = (copy.social ?? []).map((/** @type {any} */ item) => item.text).join('\n');

  // 平台额外敏感词
  for (const word of spec.platformBanned) {
    const source = [...titles, socialText].find((text) => typeof text === 'string' && text.includes(word));
    if (!source) continue;
    issues.push({
      id: 'platform-banned-word',
      level: 'medium',
      label: `${spec.label}敏感词`,
      field: '标题/社媒',
      excerpt: `命中「${word}」`,
      advice: `${spec.label}对「${word}」这类表述较敏感，建议换成可核实的具体描述。`,
    });
  }

  // 小红书话题标签数量
  if (spec.topics) {
    const tags = (socialText.match(/#[^\s#]+/g) ?? []).length;
    if (tags < spec.topics.min || tags > spec.topics.max) {
      issues.push({
        id: 'platform-topics',
        level: 'low',
        label: '话题标签数量不合适',
        field: '社媒文案',
        excerpt: `当前 ${tags} 个，建议 ${spec.topics.min}–${spec.topics.max} 个`,
        advice: '小红书靠话题标签进入推荐池，标签太少拿不到流量，太多会显得堆砌。',
      });
    }
  }

  // 淘宝/京东/拼多多：标题要嵌入品类词，卖点要带可核实参数
  if (spec.label === '淘宝 / 天猫' || spec.label === '京东' || spec.label === '拼多多') {
    const category = detectCategory(String(input?.name ?? ''));
    if (category.core.length && titles.length) {
      const hit = category.core.some((word) => titles.some((title) => title.includes(word)));
      if (!hit) {
        issues.push({
          id: 'platform-category-word',
          level: 'low',
          label: '标题缺少品类词',
          field: '标题',
          excerpt: `建议包含：${category.core.join(' / ')}`,
          advice: '平台搜索主要按品类词匹配，标题里没有品类词就拿不到这一层流量。',
        });
      }
    }
    const points = Array.isArray(copy.sellingPoints) ? copy.sellingPoints : [];
    if (points.length && !points.some((/** @type {string} */ point) => /\d/.test(point) || /商品页参数为准/.test(point))) {
      issues.push({
        id: 'platform-selling-param',
        level: 'low',
        label: '卖点缺少参数',
        field: '核心卖点',
        excerpt: '未检测到数字、规格或「以商品页参数为准」',
        advice: '这个平台的卖点按「利益点 + 参数」更有效，例如「装得下 A4 文件｜容量 12L」。',
      });
    }
  }

  // 抖音：口播第一句必须是短钩子，全文不超过 80 字
  const voice = (copy.social ?? []).find((/** @type {any} */ item) => String(item.channel).includes('口播'));
  if (spec.hook && voice) {
    // 保留结尾的问号/感叹号，钩子判断依赖这些标点
    const firstSentence = (String(voice.text).match(/^[^。！？!?\n]*[。！？!?]?/)?.[0] ?? '').trim();
    if (charCount(firstSentence) > spec.hook.maxChars) {
      issues.push({
        id: 'platform-hook-length',
        level: 'medium',
        label: '口播开头过长',
        field: '口播文案',
        excerpt: `${charCount(firstSentence)} 字／建议 ${spec.hook.maxChars} 字内：${firstSentence}`,
        advice: '前 3 秒决定完播率，开头一句要短，最好不超过一行字幕。',
      });
    } else if (!spec.hook.patterns.some((token) => firstSentence.includes(token))) {
      issues.push({
        id: 'platform-hook-missing',
        level: 'medium',
        label: '口播开头不像钩子',
        field: '口播文案',
        excerpt: firstSentence,
        advice: '试试提问式、结果前置、否定式、数字盘点或故事引入其中一种。',
      });
    }
  }

  if (voice && charCount(voice.text) > 80) {
    issues.push({
      id: 'platform-voice-length',
      level: 'medium',
      label: '口播超出 15 秒',
      field: '口播文案',
      excerpt: `当前 ${charCount(voice.text)} 字，15 秒约 50–80 字`,
      advice: '按每秒 4–5 字计算，超过 80 字就讲不完。删到只剩一个核心信息。',
    });
  }

  return issues;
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

  // 平台专属规则：标题长度、平台敏感词、话题标签、口播长度
  issues.push(...checkPlatform(copy, input, full));

  const stats = {
    high: issues.filter((item) => item.level === 'high').length,
    medium: issues.filter((item) => item.level === 'medium').length,
    low: issues.filter((item) => item.level === 'low').length,
    total: issues.length,
  };

  const order = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);

  return { issues, stats, scope: full ? 'full' : 'preview', fieldCount: items.length, platform: platformSpec(input?.platform).label };
}
