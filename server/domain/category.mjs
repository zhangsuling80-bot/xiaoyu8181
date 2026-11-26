/**
 * 品类搜索词库。
 * 依据真实平台标题的写法整理：品类词在标题里通常会重复出现 2 次，
 * 并与材质、人群、场景、规格组合。这里只提供候选词，由模型按商品事实挑选，
 * 不是"必须全部塞进去"。
 */

/**
 * @typedef {object} CategoryEntry
 * @property {string} label
 * @property {string[]} match 命中关键词
 * @property {string[]} core 品类核心词（可重复嵌入）
 * @property {string[]} scene 场景词
 * @property {string[]} attr 属性/材质词
 * @property {string[]} people 人群词
 */

/** @type {CategoryEntry[]} */
const CATEGORIES = [
  {
    label: '包袋',
    match: ['包', '袋', '托特', '双肩', '斜挎'],
    core: ['帆布袋', '托特包', '单肩包', '手提包', '双肩包', '背包', '斜挎包'],
    scene: ['通勤', '上班', '逛街', '上课', '旅行'],
    attr: ['大容量', '可折叠', '加厚帆布', '拉链', '内置小口袋'],
    people: ['女', '学生', '上班族'],
  },
  {
    label: '杯壶',
    match: ['杯', '壶', '保温', '饭盒'],
    core: ['保温杯', '水杯', '杯子', '保温壶', '水壶', '饭盒'],
    scene: ['车载', '办公', '户外', '运动'],
    attr: ['316不锈钢', '大容量', '保温保冷', '茶水分离', '带提绳'],
    people: ['男女', '学生', '上班族'],
  },
  {
    label: '茶饮',
    match: ['茶', '乌龙', '普洱', '红茶', '绿茶'],
    core: ['茶叶', '乌龙茶', '茶包'],
    scene: ['办公室', '送礼', '自饮', '待客'],
    attr: ['独立小袋', '原叶', '铝箔密封', '礼盒装'],
    people: ['办公室人群', '送礼人群'],
  },
  {
    label: '家纺布艺',
    match: ['桌布', '床单', '被套', '枕套', '毛巾', '餐垫', '四件套', '棉柔巾'],
    core: ['桌布', '餐桌布', '台布', '四件套', '床品', '棉柔巾'],
    scene: ['家用', '餐厅', '野餐', '拍照'],
    attr: ['棉麻', '防水', '机洗', '锁边'],
    people: ['家庭', '租房党'],
  },
  {
    label: '饰品',
    match: ['手链', '项链', '耳环', '戒指', '手镯'],
    core: ['手链', '项链', '饰品'],
    scene: ['日常', '送礼', '约会'],
    attr: ['纯银', '手工编织', '可调节', '轻量'],
    people: ['女', '学生', '年轻女性'],
  },
  {
    label: '数码配件',
    match: ['手机壳', '充电宝', '数据线', '耳机', '键盘', '鼠标', '充电器'],
    core: ['手机壳', '保护壳', '键盘', '鼠标', '充电器', '配件'],
    scene: ['通勤', '办公', '出差'],
    attr: ['防摔', '磨砂', '轻薄', '磁吸'],
    people: ['男女', '学生'],
  },
  {
    label: '收纳',
    match: ['收纳', '整理箱', '置物'],
    core: ['收纳盒', '收纳箱', '收纳袋', '收纳篮', '收纳筐'],
    scene: ['衣柜', '桌面', '宿舍'],
    attr: ['可折叠', '分格', '透明'],
    people: ['学生', '租房党'],
  },
  {
    label: '服装',
    match: ['衣', '裤', '裙', '外套', 'T恤', '衬衫', '牛仔'],
    core: ['上衣', '裤子', '牛仔裤', '连衣裙', 'T恤', '衬衫', '外套'],
    scene: ['通勤', '日常', '约会'],
    attr: ['纯棉', '宽松', '弹力', '透气'],
    people: ['女', '男', '学生'],
  },
  {
    label: '雨具',
    match: ['雨衣', '雨伞', '雨披', '伞'],
    core: ['雨衣', '雨伞', '折叠伞', '雨披'],
    scene: ['通勤', '骑行', '旅行', '徒步'],
    attr: ['防水', '轻量', '抗风', '便携'],
    people: ['通勤族', '学生'],
  },
  {
    label: '厨具',
    match: ['锅', '铲', '刀', '砧板', '碗', '盘'],
    core: ['砂锅', '煎锅', '炒锅', '锅具', '硅胶铲', '厨具'],
    scene: ['家用', '煲汤', '日常做饭'],
    attr: ['不粘', '耐高温', '木柄', '可机洗'],
    people: ['家庭', '做饭人群'],
  },
  {
    label: '洗护',
    match: ['洁面', '防晒', '洗衣', '凝珠', '洗发', '沐浴'],
    core: ['洁面乳', '防晒霜', '洗衣凝珠', '洗发水', '沐浴露'],
    scene: ['日常清洁', '户外', '通勤'],
    attr: ['氨基酸', '物理防晒', '零添加', '留香'],
    people: ['敏感肌', '家庭'],
  },
];

/**
 * 根据商品名识别品类：取「命中关键词最长」的品类，而不是第一个命中的。
 * 否则「洗衣凝珠」会被单字「衣」判成服装、「6 包」会被「包」判成包袋。
 * @param {string} name
 * @returns {CategoryEntry}
 */
export function detectCategory(name) {
  const text = String(name ?? '');
  let best = null;
  let bestLength = 0;
  for (const entry of CATEGORIES) {
    for (const word of entry.match) {
      if (text.includes(word) && word.length > bestLength) {
        best = entry;
        bestLength = word.length;
      }
    }
  }
  if (best) return best;
  return {
    label: '通用',
    match: [],
    core: [],
    scene: ['日常', '居家'],
    attr: [],
    people: [],
  };
}

/**
 * 拼成给模型看的品类词提示。
 * @param {string} name
 */
export function categoryHint(name) {
  const entry = detectCategory(name);
  const parts = [];
  if (entry.core.length) parts.push(`品类核心词：${entry.core.join(' / ')}（标题里可以出现 2 次，但不要连续重复）`);
  if (entry.attr.length) parts.push(`可核实属性词：${entry.attr.join(' / ')}`);
  if (entry.scene.length) parts.push(`常用场景词：${entry.scene.join(' / ')}`);
  if (entry.people.length) parts.push(`常用人群词：${entry.people.join(' / ')}`);
  parts.push('以上只是候选，只写与商品事实相符的词；没有依据的属性词不要用。');
  return { label: entry.label, text: parts.join('\n') };
}
