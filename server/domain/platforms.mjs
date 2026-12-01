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
 * @property {string} sellingRule 卖点写法
 * @property {{ channel: string, rule: string }} social 社媒/口播部分
 * @property {string} detailFocus 详情页侧重点
 * @property {string[]} extraRules 该平台附加硬规则
 * @property {string[]} platformBanned 平台额外敏感词（广告法通用词见 compliance.mjs）
 * @property {{ min: number, max: number } | null} topics 话题标签数量要求
 * @property {number} [titleFill] 标题建议最低长度，低于此值提示没写满
 * @property {{ maxChars: number, patterns: string[] }} [hook] 口播钩子要求
 */

/** @type {Record<string, PlatformSpec>} */
export const PLATFORM_SPECS = {
  '淘宝 / 天猫': {
    label: '淘宝 / 天猫',
    titleMax: 30,
    titleRule: '按「核心词 + 人群/场景 + 材质功能 + 规格」拆成 3–5 个短段，段与段用空格分隔，不用标点；品类核心词可出现 2 次（不要连着重复）',
    titleHint: '前 8 个字要能被搜到',
    emoji: '不使用 emoji',
    sellingRule: '每条卖点写成「利益点 + 可核实参数」，例如「装得下 A4 文件和折叠伞｜容量 12L」；没有参数时写「以商品页参数为准」，不要编',
    social: { channel: '详情页短文案', rule: '2–3 句，突出属性与使用场景，不夸张' },
    detailFocus: '属性、规格、使用场景写清楚，缺失参数用「以商品页为准」',
    extraRules: ['标题不超过 30 个汉字', '不要堆砌与商品无关的热搜词'],
    platformBanned: [],
    topics: null,
  },
  京东: {
    label: '京东',
    titleMax: 30,
    titleRule: '关键词堆叠式：品类词 + 材质 + 人群 + 场景 + 规格，用空格分隔，可用【】标一个款式卖点，末尾放颜色或容量；品类词可重复 2–3 次；必须是关键词组合，不能写成含「的、了、换上、上肩」的完整句子',
    titleHint: '参数化和确定性，前 10 个字放最重的品类词',
    emoji: '不使用 emoji',
    sellingRule: '每条卖点写成「利益点 + 依据」，依据优先用用户提供的材质、容量、尺寸、场景；确实一点依据都没有时，最多在一条末尾写「以商品页参数为准」，其余不要重复这句',
    social: { channel: '详情页短文案', rule: '以参数、规格与售后确定性为主' },
    detailFocus: '规格、材质、型号、适用场景，强调确定性',
    extraRules: ['标题不超过 30 个汉字（60 字符）', '不要使用「秒杀」「清仓」等促销词', '5 条标题必须各有侧重：分别突出材质工艺、使用场景、目标人群、规格容量、核心功能，各占一条；不允许只是把同一组词换顺序凑数，任意两条之间重合的关键词不超过 3 个；首词随侧重点自然变化；全部保持关键词堆叠，不得写成含「的、了、上、换上」的句子', '每条标题严格不超过 30 字，超出必须删减而不是截断'],
    platformBanned: ['秒杀', '清仓', '仅此一天', '赔本'],
    topics: null,
  },
  拼多多: {
    label: '拼多多',
    titleMax: 30,
    titleRule: '关键词直接连排、不用标点和空格：品类词 + 材质规格 + 人群 + 场景 + 高频修饰，品类词可重复 2–3 次；严格控制在 28–30 字之间，不得超过 30 字',
    titleHint: '前 12 个字就要说清卖什么，剩下的位置全给搜索词',
    emoji: '不使用 emoji',
    sellingRule: '每条卖点写「利益点 + 可核实规格」，用规格和数量体现性价比（如「3 条装」「500ml」）；不得虚构原价、折扣或「全网最低」',
    social: { channel: '商品短描述', rule: '两句话讲清用途与规格，语气直白，不绕弯' },
    detailFocus: '规格、数量、适用人群写清楚；性价比靠规格体现，不靠喊口号',
    extraRules: [
      '标题不超过 30 个汉字，且尽量写满',
      '5 条标题的首段词要不同：分别以场景、人群、规格、痛点、品类词开头，不要 5 条都以品类词开头',
      '不使用「全网最低」「最便宜」「亏本」「跳楼价」等价格承诺',
    ],
    platformBanned: ['全网最低', '最便宜', '亏本', '跳楼价', '清仓', '秒杀', '仅此一天', '赔本'],
    topics: null,
    titleFill: 24,
  },
  抖音电商: {
    label: '抖音电商',
    titleMax: 25,
    titleRule: '口语化短句，前 8 个字要有钩子，不堆关键词',
    titleHint: '像说话，不像标题',
    emoji: '最多 1 个',
    sellingRule: '每条卖点只讲一个点，用「问题 + 结果」的口语说法，不要罗列参数',
    social: {
      channel: '抖音口播 15 秒',
      rule: '分三段：0-3 秒钩子（提问/反差/结果前置），3-12 秒只讲一个核心信息，12-15 秒给具体行动号召；全文 50–75 字（留出停顿余量），每 15–20 字换行；单句不超过 20 字',
    },
    detailFocus: '把一个核心卖点讲透，不要罗列参数',
    extraRules: [
      '口播文案第一句必须是钩子，句长控制在 20 字以内（约 3 秒）',
      '钩子从这五种里选：提问式（你是不是也…）、结果前置（用它之后…）、否定式（别再…了）、数字盘点（三个…）、故事引入',
      '口播全文 50–75 字；写到 75 字就收尾，不要为了信息量超长',
    ],
    platformBanned: [],
    topics: null,
    hook: {
      maxChars: 20,
      patterns: ['你', '？', '?', '别', '竟然', '居然', '教你', '三个', '3个', '不用', '为什么', '怎么'],
    },
  },
  小红书: {
    label: '小红书',
    titleMax: 20,
    titleRule: '第一人称、口语、有情绪但不夸张；前 8 个字给出具体场景或反差',
    titleHint: '像朋友发的笔记，不是商品标题',
    emoji: '可用 1–2 个，不要堆',
    sellingRule: '每条卖点写成「使用场景 + 真实感受」，不要像参数表；只说能验证的体验',
    social: {
      channel: '小红书笔记',
      rule: '正文 150–400 字，第一人称种草语气（我用了多久、解决什么问题），开头两行要有钩子；结尾单独一行，正好放 4 个以 # 开头的话题标签',
    },
    detailFocus: '真实使用感受与场景，不写硬广',
    extraRules: [
      '标题与正文不得出现站外引流信息（微信号、电话、二维码、外部链接）',
      '正文最后单独一行，正好写 4 个话题标签，不多不少',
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
 * @param {{ emoji?: boolean }} [options] emoji 开关，默认按平台要求
 */
export function platformBrief(platform, options = {}) {
  const spec = platformSpec(platform);
  const emojiLine = options.emoji === false
    ? 'emoji：本次不要使用任何 emoji'
    : `emoji：${spec.emoji}`;
  return [
    `目标平台：${spec.label}（标题上限 ${spec.titleMax} 个字符，含标点）`,
    `标题写法：${spec.titleRule}`,
    `卖点写法：${spec.sellingRule}`,
    emojiLine,
    `社媒部分：channel 写「${spec.social.channel}」，内容要求：${spec.social.rule}`,
    `详情页侧重点：${spec.detailFocus}`,
    ...spec.extraRules.map((rule) => `附加要求：${rule}`),
  ].join('\n');
}
