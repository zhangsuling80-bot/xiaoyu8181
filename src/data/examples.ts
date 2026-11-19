import type { ProductInput } from '../types';

export interface Example {
  id: string;
  label: string;
  title: string;
  scene: string;
  audienceHint: string;
  input: ProductInput;
}

/** 用于试用页与工作台预填，全部是虚构商品，仅作演示。 */
export const examples: Example[] = [
  {
    id: 'tote',
    label: '帆布袋',
    title: '轻行随身帆布袋',
    scene: '实物小商品',
    audienceHint: '通勤、购物、日常收纳',
    input: {
      name: '轻行随身帆布袋',
      audience: '日常通勤、喜欢简约风格的年轻人',
      sellingPoints: '纯色帆布设计；内置小口袋，方便分类收纳钥匙和耳机；可折叠收起，适合通勤和购物携带；肩带长度可调节。',
      platform: '淘宝 / 天猫',
      tone: '温暖自然',
    },
  },
  {
    id: 'tea',
    label: '茶叶',
    title: '山野单丛乌龙茶',
    scene: '食品与饮品',
    audienceHint: '办公室自饮、送礼',
    input: {
      name: '山野单丛乌龙茶 100g',
      audience: '办公室自饮人群和节假日送礼需求',
      sellingPoints: '独立小袋分装，每次一袋不用称量；密封铝箔袋避光保存；冲泡水温建议 95℃；礼盒装可备注贺卡。',
      platform: '京东',
      tone: '专业可信',
    },
  },
  {
    id: 'bracelet',
    label: '手作饰品',
    title: '手编细银手链',
    scene: '手作与定制',
    audienceHint: '日常佩戴、生日礼物',
    input: {
      name: '手编细银手链',
      audience: '喜欢轻量首饰的年轻女性，也适合作为生日礼物',
      sellingPoints: '手工编织，每条款式略有差异；配有延长链，可调节松紧；附赠绒布收纳袋；可按需求备注刻字。',
      platform: '小红书',
      tone: '温暖自然',
    },
  },
];

/** @param {string | null} id */
export function findExample(id: string | null | undefined) {
  return examples.find((item) => item.id === id) ?? null;
}
