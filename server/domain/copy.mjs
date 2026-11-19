const MAX_TEXT = 1200;

/** 标题结构，按这个顺序对应 5 条标题。 */
export const TITLE_STYLES = ['场景式', '痛点式', '参数式', '情绪式', '对比式'];

/**
 * 结构标签归一化：长度与标题对齐，不认识的值置空。
 * @param {unknown} raw
 * @param {number} count
 */
function cleanStyles(raw, count) {
  const list = Array.isArray(raw) ? raw : [];
  /** @type {string[]} */
  const output = [];
  for (let index = 0; index < count; index += 1) {
    const value = clean(list[index], 8);
    output.push(TITLE_STYLES.includes(value) ? value : '');
  }
  return output;
}

/** @param {unknown} value @param {number} max */
function clean(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** @param {unknown} list @param {number} count */
function cleanList(list, count) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const output = [];
  for (const item of list) {
    const text = clean(item, 200);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    output.push(text);
    if (output.length >= count) break;
  }
  return output;
}

/**
 * 清洗并校验模型或模板输出，保证前端拿到的结构稳定。
 * @param {unknown} raw
 */
export function normalizeCopy(raw) {
  const data = raw && typeof raw === 'object' ? /** @type {Record<string, any>} */ (raw) : {};
  const detail = data.detail && typeof data.detail === 'object' ? data.detail : {};
  /** @type {any[]} */
  const rawSections = Array.isArray(detail.sections) ? detail.sections : [];
  const sections = rawSections
    .map((section) => ({
      heading: clean(section?.heading, 40),
      body: clean(section?.body),
    }))
    .filter((section) => section.heading && section.body);
  /** @type {any[]} */
  const rawSocial = Array.isArray(data.social) ? data.social : [];
  const social = rawSocial
    .map((item) => ({ channel: clean(item?.channel, 24), text: clean(item?.text) }))
    .filter((item) => item.channel && item.text);
  /** @type {any[]} */
  const rawFaqs = Array.isArray(data.faqs) ? data.faqs : [];
  const faqs = rawFaqs
    .map((item) => ({ question: clean(item?.question, 120), answer: clean(item?.answer) }))
    .filter((item) => item.question && item.answer);

  const titles = cleanList(data.titles, 5);
  const copy = {
    titles,
    titleStyles: cleanStyles(data.titleStyles, titles.length),
    sellingPoints: cleanList(data.sellingPoints, 5),
    detail: {
      intro: clean(detail.intro),
      sections: sections.slice(0, 5),
      note: clean(detail.note, 300),
    },
    social: social.slice(0, 4),
    faqs: faqs.slice(0, 6),
  };

  const complete = copy.titles.length >= 3
    && copy.sellingPoints.length >= 3
    && copy.detail.intro.length > 0
    && copy.detail.sections.length >= 1
    && copy.faqs.length >= 2;

  return complete ? copy : null;
}

/**
 * 免费预览：只给一个标题和两条卖点，不足以直接上架。
 * @param {{ titles: string[], titleStyles?: string[], sellingPoints: string[], detail: { sections: unknown[] }, social: unknown[], faqs: unknown[] }} copy
 */
export function buildPreview(copy) {
  return {
    title: copy.titles[0],
    titleStyle: copy.titleStyles?.[0] ?? '',
    points: copy.sellingPoints.slice(0, 2),
    scope: {
      titles: copy.titles.length,
      sellingPoints: copy.sellingPoints.length,
      sections: copy.detail.sections.length,
      social: copy.social.length,
      faqs: copy.faqs.length,
    },
  };
}
