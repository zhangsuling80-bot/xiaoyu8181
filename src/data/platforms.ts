/** 前端展示用的平台关键约束（与 server/domain/platforms.mjs 保持一致）。 */
export const PLATFORM_HINTS: Record<string, { titleMax: number; hint: string; short: string }> = {
  '淘宝 / 天猫': {
    titleMax: 30,
    hint: '标题 30 字上限，核心词前置，偏参数与场景。',
    short: '核心词前置',
  },
  京东: {
    titleMax: 30,
    hint: '标题 30 字上限（60 字符），参数化，前 10 字权重最高。',
    short: '参数与规格堆叠',
  },
  拼多多: {
    titleMax: 30,
    hint: '标题 30 字要写满（28–30 字），关键词连排，靠规格体现性价比。',
    short: '关键词连排',
  },
  抖音电商: {
    titleMax: 25,
    hint: '口播 15 秒约 50–75 字，前 3 秒必须有钩子。',
    short: '前 3 秒给钩子',
  },
  小红书: {
    titleMax: 20,
    hint: '标题 20 字上限，第一人称口语，正文结尾带 4 个话题。',
    short: '第一人称笔记',
  },
};

export function platformHint(platform: string) {
  return PLATFORM_HINTS[platform] ?? PLATFORM_HINTS['淘宝 / 天猫'];
}
