/**
 * 各电商平台的上架文案硬约束。
 * 数据依据平台公开规则与常见运营实践整理，用于生成约束和体检提示，
 * 不代表平台审核结论，规则也会随平台调整。
 */

/**
 * @typedef {object} PlatformSpec
 * @property {string} label
 * @property {number} titleMax 标题长度上限（按字符计，含标点）
 * @property {string} titleRule 标题写法
 * @property {string} titleHint 一句话点明该平台标题的重心
 * @property {string} emoji emoji 使用要求
 * @property {{ channel: string, rule: string }} social 社媒/口播部分
 * @property {string} detailFocus 详情页侧重点
 * @property {string[]} extraRules 该平台附加硬规则
 * @property {string[]} platformBanned 平台额外敏感词（广告法通用词见 compliance.mjs）
 * @property {{ min: number, max: number } | null} topics 话题标签数量要求
 */

/** @type {Record<string, PlatformSpec>} */
export const PLATFORM_SPECS = {
  '淘宝 / 天猫': {
    label: '淘宝 / 天猫',
    titleMax: 30,
    titleRule: '核心词 + 属性词 + 长尾词，核心词放在最前，用空格或「｜」分隔，不用花哨符号',
    titleHint: '前 8 个字要能被搜到',
    emoji: '不使用 emoji',
    social: { channel: '详情页短文案', rule: '2–3 句，突出属性与使用场景，不夸张' },
    detailFocus: '属性、规格、使用场景写清楚，缺失参数用「以商品页为准」',
    extraRules: ['标题不超过 30 个汉字', '不要堆砌与商品无关的热搜词'],
    platformBanned: [],
    topics: null,
  },
  京东: {
    label: '京东',
    titleMax: 30,
    titleRule: '品类词 + 属性词 + 规格型号 + 场景，前 10 个字权重最高，可用【】强调一个卖点',
    titleHint: '参数化和确定性，不写「爆款」「好用到哭」',
    emoji: '不使用 emoji',
    social: { channel: '详情页短文案', rule: '以参数、规格与售后确定性为主' },
    detailFocus: '规格、材质、型号、适用场景，强调确定性',
    extraRules: ['标题不超过 30 个汉字（60 字符）', '不要使用「秒杀」「清仓」等促销词'],
    platformBanned: ['秒杀', '清仓', '仅此一天', '赔本'],
    topics: null,
  },
  抖音电商: {
    label: '抖音电商',
    titleMax: 25,
    titleRule: '口语化短句，前 8 个字要有钩子，不堆关键词',
    titleHint: '像说话，不像标题',
    emoji: '最多 1 个',
    social: {
      channel: '抖音口播 15 秒',
      rule: '分三段：0-3 秒钩子（提问/反差/结果前置），3-12 秒只讲一个核心信息，12-15 秒给具体行动号召；全文 50–80 字，每 15–20 字换行',
    },
    detailFocus: '把一个核心卖点讲透，不要罗列参数',
    extraRules: ['口播文案必须先给 0-3 秒钩子', '口播全文不超过 80 字'],
    platformBanned: [],
    topics: null,
  },
  小红书: {
    label: '小红书',
    titleMax: 20,
    titleRule: '第一人称、口语、有情绪但不夸张；前 8 个字给出具体场景或反差',
    titleHint: '像朋友发的笔记，不是商品标题',
    emoji: '可用 1–2 个，不要堆',
    social: {
      channel: '小红书笔记',
      rule: '正文 150–400 字，第一人称，开头两行要有钩子，结尾放 3–5 个以 # 开头的话题标签',
    },
    detailFocus: '真实使用感受与场景，不写硬广',
    extraRules: [
      '标题与正文不得出现站外引流信息（微信号、电话、二维码、外部链接）',
      '正文末尾放 3–5 个话题标签',
    ],
    platformBanned: ['微信', '加V', '加v', '二维码', '私信我', '链接'],
    topics: { min: 3, max: 5 },
  },
};

/** @param {string} platform */
export function platformSpec(platform) {
  return PLATFORM_SPECS[platform] ?? PLATFORM_SPECS['淘宝 / 天猫'];
}

/** 按字符（码点）计数，emoji 记 1 个。 @param {string} text */
export function charCount(text) {
  return [...String(text ?? '')].length;
}

/**
 * 按平台长度上限截断：优先在标点或空格处断开，找不到再硬截。
 * @param {string} text
 * @param {number} max
 */
export function fitToLimit(text, max) {
  const chars = [...String(text ?? '')];
  if (chars.length <= max) return String(text ?? '');
  const head = chars.slice(0, max);
  const boundary = Math.max(
    head.lastIndexOf('｜'),
    head.lastIndexOf('，'),
    head.lastIndexOf(' '),
    head.lastIndexOf('、'),
  );
  if (boundary >= Math.floor(max * 0.6)) return head.slice(0, boundary).join('').trim();
  return head.join('');
}

/**
 * 生成时注入提示词的平台约束。
 * @param {string} platform
 */
export function platformBrief(platform) {
  const spec = platformSpec(platform);
  return [
    `目标平台：${spec.label}（标题上限 ${spec.titleMax} 个字符，含标点）`,
    `标题写法：${spec.titleRule}`,
    `emoji：${spec.emoji}`,
    `社媒部分：channel 写「${spec.social.channel}」，内容要求：${spec.social.rule}`,
    `详情页侧重点：${spec.detailFocus}`,
    ...spec.extraRules.map((rule) => `附加要求：${rule}`),
  ].join('\n');
}
