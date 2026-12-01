/**
 * 文案质量评测（LLM-as-judge）。
 *
 * 与 eval-prompts.mjs 的区别：
 * - 前者测「合规」：标题超没超字数、有没有品类词 —— 规则能判。
 * - 本脚本测「质量」：自然度、具体性、平台贴合度 —— 需要另一个模型当评审。
 *
 * 用法（需 AI_API_KEY，建议在服务器上跑）：
 *   node scripts/eval-quality.mjs [商品数] [输出文件]
 */
import { writeFile } from 'node:fs/promises';
import { config } from '../server/lib/config.mjs';
import { generateCopy } from '../server/services/ai.mjs';
import { platformSpec } from '../server/domain/platforms.mjs';

if (config.ai.provider !== 'openai') {
  console.error(`当前 provider = ${config.ai.provider}，质量评测必须使用真实大模型。`);
  process.exit(2);
}

const PRODUCT_COUNT = Number(process.argv[2] ?? 24);
const OUT = process.argv[3] ?? 'quality-report.json';
const DEFAULT_PLATFORMS = ['京东', '抖音电商', '小红书'];
// 第四个参数可以只跑指定平台，例如：node eval-quality.mjs 24 out.json 京东
const PLATFORM_ARG = process.argv[4];
const JUDGE_PLATFORMS = PLATFORM_ARG ? PLATFORM_ARG.split(',') : DEFAULT_PLATFORMS;
const CONCURRENCY = 4;

/** 覆盖多个品类的真实商品设定，尽量选有具体参数的。 */
const PRODUCTS = [
  ['轻行随身帆布袋', '日常通勤、喜欢简约风格的年轻人', '纯色帆布设计；内置小口袋，方便分类收纳钥匙和耳机；可折叠收起；肩带长度可调节。'],
  ['316 不锈钢保温杯 500ml', '上班族、学生、开车的人', '316 不锈钢内胆；保温 6 小时；弹跳盖单手开合；可拆洗茶隔。'],
  ['山野单丛乌龙茶 100g', '办公室自饮和送长辈', '独立小袋分装；铝箔密封避光；原叶不碎；冲泡水温 95 度。'],
  ['水洗棉四件套', '租房和自住家庭', '水洗棉亲肤；A 类标准；四条绑带固定；可机洗不掉色。'],
  ['手编细银手链', '喜欢轻量首饰的年轻女性', '手工编织；带延长链可调；附绒布收纳袋；单条约 3 克。'],
  ['磨砂防摔手机壳', '学生和上班族', '磨砂手感不沾指纹；四角气囊防摔；镜头加高保护；支持无线充电。'],
  ['65W 氮化镓充电器', '出差和办公人群', '双口输出；支持 PD 快充；折叠插脚；体积比传统充电器小一半。'],
  ['可折叠收纳箱', '宿舍、衣柜整理', '可折叠省空间；透明视窗；承重 15 公斤；带提手。'],
  ['纯棉宽松短袖 T 恤', '日常通勤和居家', '260 克重磅纯棉；领口罗纹不易变形；落肩版型；四个颜色。'],
  ['便携折叠伞', '通勤和旅行', '八骨抗风；黑胶防晒；收纳长度 22 厘米；附收纳袋。'],
  ['冷萃咖啡液 10 条装', '办公室和健身人群', '零糖零脂；冷萃工艺；单条 20 毫升；冷热水均可冲。'],
  ['每日坚果混合装', '办公室零食和送礼', '独立小包；含六种坚果；无添加盐焗；每包 25 克。'],
  ['氨基酸洁面乳', '敏感肌和日常清洁', '氨基酸表活；弱酸性；无香精；120 克装。'],
  ['香薰蜡烛 200g', '居家放松、送礼', '大豆蜡；棉芯；燃烧约 40 小时；玻璃杯可复用。'],
  ['砂锅 3.5L', '家庭煲汤', '陶土烧制；耐高温；锅盖带排气孔；适配明火和电陶炉。'],
  ['不粘煎锅 28cm', '家庭日常做饭', '不粘涂层；木柄防烫；锅深 5 厘米；适配燃气和电磁炉。'],
  ['儿童保温饭盒', '小学生带饭', '三层分格；304 内胆；密封圈防漏；配保温袋。'],
  ['宠物梳毛刷', '养猫养狗家庭', '一键退毛；圆头针不伤皮肤；防滑手柄；适合中长毛。'],
  ['机械键盘 87 键', '办公和游戏', '热插拔轴座；PBT 键帽；三模连接；支持全键无冲。'],
  ['护眼台灯', '学生和办公', '国 AA 级照度；无可视频闪；三档色温；触控调光。'],
  ['记忆棉颈枕', '通勤和出差', '慢回弹记忆棉；可拆洗外套；带收纳袋；支持 360 度支撑。'],
  ['折叠露营椅', '露营和野餐', '铝合金支架；承重 120 公斤；收纳后 38 厘米；带杯架。'],
  ['亚麻拖鞋', '居家和酒店', '亚麻鞋面；EVA 防滑底；可机洗；四季可用。'],
  ['香氛洗衣凝珠', '家庭洗衣', '一颗一桶；留香 72 小时；冷水速溶；共 30 颗。'],
];

const JUDGE_SYSTEM = `你是资深电商文案评审，专门判断文案能不能直接上架。
只输出 JSON，不要解释过程。

评分维度（各 1–5 分，必须是整数）：
1. naturalness 自然度：像人写的吗？有没有关键词堆砌、重复表达、生硬转折、翻译腔。
2. specificity 具体性：有没有给出可核实的具体信息（材质、尺寸、场景、人群），而不是"高品质""超值"这类空话。
3. fit 平台贴合度：是否符合该平台的标题长度、语气与结构习惯。

评分标准（严格，不要因为"没有错误"就给高分）：
5 = 专业写手水平，可直接上架
4 = 可用，小修即可
3 = 及格，但读起来有明显问题
2 = 需要重写
1 = 不可用

以下情况必须扣分：
- 形容词堆砌、没有事实支撑
- 同一句话换皮重复
- 标题只是关键词罗列，读不成句子
- 与该平台习惯不符（例如小红书标题写成参数表）

输出格式：
{"naturalness":n,"specificity":n,"fit":n,"comment":"不超过 30 字，指出最主要的问题；没问题就写 可用"}`;

function buildJudgeInput(product, platform, copy) {
  const spec = platformSpec(platform);
  const titles = (copy.titles ?? []).map((t, i) => `${i + 1}. ${t}`).join('\n');
  const points = (copy.sellingPoints ?? []).map((t, i) => `${i + 1}. ${t}`).join('\n');
  const detail = (copy.detail?.sections ?? []).map((s) => `【${s.heading}】${s.body}`).join('\n');
  const social = (copy.social ?? []).map((s) => `【${s.channel}】${s.text}`).join('\n');

  return `【商品事实】\n名称：${product.name}\n受众：${product.audience}\n卖点：${product.sellingPoints}\n
【平台要求】${platform}：标题上限 ${spec.titleMax} 字；${spec.titleRule}；卖点要求：${spec.sellingRule}

【待评审文案】
标题：
${titles}

卖点：
${points}

详情：
${detail}

社媒：
${social}

请按三维度打分并只输出 JSON。`;
}

/** 调评审模型，失败重试一次。 */
async function judge(product, platform, copy) {
  const messages = [
    { role: 'system', content: JUDGE_SYSTEM },
    { role: 'user', content: buildJudgeInput(product, platform, copy) },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${config.ai.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.ai.apiKey}` },
        body: JSON.stringify({
          model: config.ai.model,
          temperature: 0,
          max_tokens: 900,
          response_format: { type: 'json_object' },
          messages,
        }),
        signal: AbortSignal.timeout(config.ai.timeoutMs),
      });
      if (!response.ok) throw new Error(`评审接口 ${response.status}`);
      const payload = await response.json();
      const text = payload?.choices?.[0]?.message?.content ?? '';
      const stripped = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      // 模型偶尔会在 JSON 前后加说明文字，截取第一个 { 到最后一个 } 再解析。
      const start = stripped.indexOf('{');
      const end = stripped.lastIndexOf('}');
      if (start === -1 || end <= start) throw new Error('评审未返回 JSON');
      const data = JSON.parse(stripped.slice(start, end + 1));

      const score = (value) => Math.min(5, Math.max(1, Math.round(Number(value) || 0)));
      return {
        naturalness: score(data.naturalness),
        specificity: score(data.specificity),
        fit: score(data.fit),
        comment: String(data.comment ?? '').slice(0, 60),
      };
    } catch (error) {
      if (attempt === 1) return { error: error instanceof Error ? error.message : '评审失败' };
    }
  }
  return { error: '评审失败' };
}

async function run() {
  const products = PRODUCTS.slice(0, PRODUCT_COUNT).map(([name, audience, sellingPoints]) => ({ name, audience, sellingPoints }));
  const cases = [];
  for (const product of products) {
    for (const platform of JUDGE_PLATFORMS) cases.push({ product, platform });
  }
  console.log(`共 ${cases.length} 个用例（${products.length} 商品 × ${JUDGE_PLATFORMS.length} 平台），并发 ${CONCURRENCY}`);

  const results = [];
  let index = 0;

  async function worker() {
    while (index < cases.length) {
      const current = cases[index];
      index += 1;
      const { product, platform } = current;
      try {
        const { copy } = await generateCopy({ ...product, platform, tone: '专业可信' });
        const score = await judge(product, platform, copy);
        results.push({ platform, name: product.name, title: copy.titles?.[0] ?? '', score });
      } catch (error) {
        results.push({ platform, name: product.name, title: '', score: { error: error instanceof Error ? error.message : '生成失败' } });
      }
      if (results.length % 10 === 0) console.log(`  进度 ${results.length}/${cases.length}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const valid = results.filter((r) => !r.score.error);
  const failed = results.length - valid.length;

  const avg = (list) => (list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : 0);
  const summary = {};
  for (const platform of JUDGE_PLATFORMS) {
    const rows = valid.filter((r) => r.platform === platform);
    if (rows.length === 0) continue;
    const overall = rows.map((r) => (r.score.naturalness + r.score.specificity + r.score.fit) / 3);
    summary[platform] = {
      count: rows.length,
      naturalness: avg(rows.map((r) => r.score.naturalness)),
      specificity: avg(rows.map((r) => r.score.specificity)),
      fit: avg(rows.map((r) => r.score.fit)),
      overall: avg(overall),
      good: rows.filter((r) => (r.score.naturalness + r.score.specificity + r.score.fit) / 3 >= 4).length,
      weak: rows.filter((r) => (r.score.naturalness + r.score.specificity + r.score.fit) / 3 <= 3).length,
    };
  }

  console.log('\n=== 质量分（1–5）===');
  for (const [platform, s] of Object.entries(summary)) {
    console.log(
      `${platform}: 综合 ${s.overall.toFixed(2)} | 自然 ${s.naturalness.toFixed(2)} · 具体 ${s.specificity.toFixed(2)} · 贴合 ${s.fit.toFixed(2)} | 优秀 ${s.good}/${s.count} · 需重写 ${s.weak}/${s.count}`,
    );
  }
  if (failed > 0) console.log(`评审或生成失败：${failed} 个`);

  const worst = [...valid]
    .sort((a, b) => (a.score.naturalness + a.score.specificity + a.score.fit) - (b.score.naturalness + b.score.specificity + b.score.fit))
    .slice(0, 6);
  console.log('\n=== 最需要改的 6 条 ===');
  for (const row of worst) {
    const total = row.score.naturalness + row.score.specificity + row.score.fit;
    console.log(`[${total}/15] ${row.platform} · ${row.name}`);
    console.log(`   标题：${row.title}`);
    console.log(`   问题：${row.score.comment}`);
  }

  await writeFile(OUT, JSON.stringify({ summary, results }, null, 2), 'utf8');
  console.log(`\n明细已写入 ${OUT}`);
}

run().catch((error) => {
  console.error('质量评测失败：', error.message);
  process.exitCode = 1;
});
