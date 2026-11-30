/**
 * 提示词评测：跑一批商品 × 全部平台，用规则自动打分。
 *
 * 用法（需 AI_API_KEY）：
 *   node scripts/eval-prompts.mjs [每平台样本数] [输出文件]
 *
 * 只调用生成服务，不写数据库、不计入用户配额。
 */
import { writeFile } from 'node:fs/promises';
import { config } from '../server/lib/config.mjs';
import { generateCopy } from '../server/services/ai.mjs';
import { platformSpec, charCount } from '../server/domain/platforms.mjs';
import { detectCategory } from '../server/domain/category.mjs';

// 没有真实大模型就直接退出：模板模式会污染整份评测结果。
if (config.ai.provider !== 'openai') {
  console.error(`当前 AI provider = ${config.ai.provider}，评测必须使用真实大模型。请检查 AI_API_KEY / AI_PROVIDER。`);
  process.exit(2);
}

const PER_PLATFORM = Number(process.argv[2] ?? 40);
const OUT = process.argv[3] ?? 'eval-report.json';
const PLATFORMS = ['淘宝 / 天猫', '京东', '拼多多', '抖音电商', '小红书'];
const CONCURRENCY = 6;

/** 覆盖 8 个品类的真实商品设定 */
const PRODUCTS = [
  ['轻行随身帆布袋', '日常通勤、喜欢简约风格的年轻人', '纯色帆布设计；内置小口袋，方便分类收纳钥匙和耳机；可折叠收起；肩带长度可调节。'],
  ['大容量通勤托特包', '上班族、需要装电脑的人', '可放 14 寸笔记本；加厚肩带减负；内置拉链暗袋；底部加固不塌。'],
  ['轻便双肩背包', '学生和短途出差人群', '自重 600 克；背负透气网面；侧袋可放水杯；有独立电脑夹层。'],
  ['316 不锈钢保温杯 500ml', '上班族、学生、开车的人', '316 不锈钢内胆；保温 6 小时；弹跳盖单手开合；可拆洗茶隔。'],
  ['玻璃办公水杯', '办公室人群', '高硼硅玻璃；带刻度；配防烫杯套；杯口宽易清洗。'],
  ['山野单丛乌龙茶 100g', '办公室自饮和送长辈', '独立小袋分装；铝箔密封避光；原叶不碎；冲泡水温 95 度。'],
  ['明前龙井礼盒', '送礼人群、商务往来', '一芽一叶；手工炒制；礼盒含两罐；配手提袋。'],
  ['棉麻桌布 140×180', '喜欢自然风家居的年轻人', '棉麻混纺；四边锁边；可机洗；有三个尺寸。'],
  ['水洗棉四件套', '租房和自住家庭', '水洗棉亲肤；A 类标准；四条绑带固定；可机洗不掉色。'],
  ['手编细银手链', '喜欢轻量首饰的年轻女性', '手工编织；带延长链可调；附绒布收纳袋；单条约 3 克。'],
  ['淡水珍珠耳钉', '通勤和约会场景', '天然淡水珍珠；925 银针；耳堵防滑；每对尺寸略有差异。'],
  ['磨砂防摔手机壳', '学生和上班族', '磨砂手感不沾指纹；四角气囊防摔；镜头加高保护；支持无线充电。'],
  ['65W 氮化镓充电器', '出差和办公人群', '双口输出；支持 PD 快充；折叠插脚；体积比传统充电器小一半。'],
  ['可折叠收纳箱', '宿舍、衣柜整理', '可折叠省空间；透明视窗；承重 15 公斤；带提手。'],
  ['桌面分格收纳盒', '办公桌和化妆台', '五格可拆分；抽屉式取物；磨砂材质；底部防滑。'],
  ['纯棉宽松短袖 T 恤', '日常通勤和居家', '260 克重磅纯棉；领口罗纹不易变形；落肩版型；四个颜色。'],
  ['弹力直筒牛仔裤', '通勤和休闲', '微弹面料；直筒不紧绷；高腰设计；有 26 到 34 码。'],
  ['便携折叠伞', '通勤和旅行', '八骨抗风；黑胶防晒；收纳长度 22 厘米；附收纳袋。'],
  ['冷萃咖啡液 10 条装', '办公室和健身人群', '零糖零脂；冷萃工艺；单条 20 毫升；冷热水均可冲。'],
  ['每日坚果混合装', '办公室零食和送礼', '独立小包；含六种坚果；无添加盐焗；每包 25 克。'],
  ['氨基酸洁面乳', '敏感肌和日常清洁', '氨基酸表活；弱酸性；无香精；120 克装。'],
  ['物理防晒霜 SPF50', '户外和通勤', '物理防晒；不泛白；防水防汗；50 毫升装。'],
  ['香薰蜡烛 200g', '居家放松、送礼', '大豆蜡；棉芯；燃烧约 40 小时；玻璃杯可复用。'],
  ['藤编收纳篮', '玄关和客厅', '手工藤编；内衬可拆洗；三种尺寸；可叠放。'],
  ['轻量雨衣', '骑行和徒步', '整件约 200 克；压胶防水；带收纳袋；帽檐可调。'],
  ['砂锅 3.5L', '家庭煲汤', '陶土烧制；耐高温；锅盖带排气孔；适配明火和电陶炉。'],
  ['不粘煎锅 28cm', '家庭日常做饭', '不粘涂层；木柄防烫；锅深 5 厘米；适配燃气和电磁炉。'],
  ['硅胶铲套装', '厨房烹饪', '食品级硅胶；耐 230 度；木柄；含铲勺刷三件。'],
  ['儿童保温饭盒', '小学生带饭', '三层分格；304 内胆；密封圈防漏；配保温袋。'],
  ['婴儿棉柔巾 6 包', '新生儿家庭', '纯棉材质；干湿两用；无荧光剂；每包 100 抽。'],
  ['宠物梳毛刷', '养猫养狗家庭', '一键退毛；圆头针不伤皮肤；防滑手柄；适合中长毛。'],
  ['猫抓板瓦楞纸', '养猫家庭', '高密度瓦楞纸；可双面使用；附猫薄荷；尺寸 50×25。'],
  ['机械键盘 87 键', '办公和游戏', '热插拔轴座；PBT 键帽；三模连接；支持全键无冲。'],
  ['便携蓝牙音箱', '户外和居家', 'IPX7 防水；续航 12 小时；蓝牙 5.3；支持双机串联。'],
  ['护眼台灯', '学生和办公', '国 AA 级照度；无可视频闪；三档色温；触控调光。'],
  ['记忆棉颈枕', '通勤和出差', '慢回弹记忆棉；可拆洗外套；带收纳袋；支持 360 度支撑。'],
  ['折叠露营椅', '露营和野餐', '铝合金支架；承重 120 公斤；收纳后 38 厘米；带杯架。'],
  ['户外保温壶 1.2L', '露营和长途自驾', '316 内胆；保温 12 小时；一键出水；带提手。'],
  ['亚麻拖鞋', '居家和酒店', '亚麻鞋面；EVA 防滑底；可机洗；四季可用。'],
  ['香氛洗衣凝珠', '家庭洗衣', '一颗一桶；留香 72 小时；冷水速溶；共 30 颗。'],
];

function pickProducts(n) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [name, audience, sellingPoints] = PRODUCTS[i % PRODUCTS.length];
    out.push({ name: `${name}${i >= PRODUCTS.length ? ` 款${Math.floor(i / PRODUCTS.length) + 1}` : ''}`, audience, sellingPoints });
  }
  return out;
}

/** 单条文案的规则打分 */
function scoreCase(platform, copy) {
  const spec = platformSpec(platform);
  const titles = copy.titles ?? [];
  const points = copy.sellingPoints ?? [];
  const social = copy.social ?? [];
  const checks = {};

  checks.titleLen = titles.length > 0 && titles.every((t) => charCount(t) <= spec.titleMax);

  // 五条标题的开头是否足够不同（前 4 字去重）
  const heads = new Set(titles.map((t) => [...t].slice(0, 4).join('')));
  checks.styleDiversity = heads.size >= 4;

  if (['淘宝 / 天猫', '京东', '拼多多'].includes(spec.label)) {
    const cat = detectCategory(copy.__name ?? '');
    checks.categoryWord = cat.core.length === 0 || titles.some((t) => cat.core.some((w) => t.includes(w)));
    // 商品事实里本来就没有数字时，要求模型给出数字等于要求它编造，这项直接跳过。
    const source = String(copy.__source ?? '');
    checks.paramPoint = !/\d/.test(source) || points.some((p) => /\d/.test(p));
  }

  if (spec.topics) {
    const text = social.map((s) => s.text).join('\n');
    const tags = (text.match(/#[^\s#]+/g) ?? []).length;
    checks.topics = tags >= spec.topics.min && tags <= spec.topics.max;
  }

  if (spec.hook) {
    const voice = social.find((s) => String(s.channel).includes('口播'));
    const first = (String(voice?.text ?? '').match(/^[^。！？!?\n]*[。！？!?]?/)?.[0] ?? '').trim();
    checks.hookLen = charCount(first) <= spec.hook.maxChars;
    checks.hookStyle = spec.hook.patterns.some((p) => first.includes(p));
    checks.voiceLen = charCount(voice?.text ?? '') <= 80;
  }

  checks.channel = social.some((s) => s.channel === spec.social.channel);
  checks.noBanned = !titles.concat(social.map((s) => s.text)).some((t) => spec.platformBanned.some((w) => String(t).includes(w)));
  checks.completeness = (copy.detail?.sections?.length ?? 0) >= 3 && (copy.faqs?.length ?? 0) >= 3;

  return checks;
}

async function run() {
  const products = pickProducts(PER_PLATFORM);
  const cases = [];
  for (const product of products) {
    for (const platform of PLATFORMS) cases.push({ product, platform });
  }

  console.log(`共 ${cases.length} 个用例（${products.length} 商品 × ${PLATFORMS.length} 平台），并发 ${CONCURRENCY}`);

  const results = [];
  let index = 0;
  async function worker() {
    while (index < cases.length) {
      const current = cases[index];
      index += 1;
      const { product, platform } = current;
      try {
        const { copy } = await generateCopy({ ...product, platform, tone: '专业可信' });
        copy.__name = product.name;
        copy.__source = product.sellingPoints;
        results.push({ platform, name: product.name, ok: true, checks: scoreCase(platform, copy), sample: { title: copy.titles[0], channel: copy.social[0]?.channel } });
      } catch (error) {
        results.push({ platform, name: product.name, ok: false, error: error.message });
      }
      if (results.length % 25 === 0) console.log(`  进度 ${results.length}/${cases.length}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // 汇总
  const summary = {};
  for (const platform of PLATFORMS) {
    const rows = results.filter((r) => r.platform === platform);
    const ok = rows.filter((r) => r.ok);
    const keys = new Set(ok.flatMap((r) => Object.keys(r.checks)));
    const rates = {};
    for (const key of keys) rates[key] = ok.filter((r) => r.checks[key]).length;
    summary[platform] = {
      total: rows.length,
      failed: rows.length - ok.length,
      passAll: ok.filter((r) => Object.values(r.checks).every(Boolean)).length,
      rates: Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, `${v}/${ok.length}`])),
    };
  }

  console.log('\n=== 结果 ===');
  for (const [platform, s] of Object.entries(summary)) {
    const rate = ((s.passAll / (s.total || 1)) * 100).toFixed(0);
    console.log(`${platform}: 全部通过 ${s.passAll}/${s.total}（${rate}%）· 失败 ${s.failed}`);
    console.log('   ' + Object.entries(s.rates).map(([k, v]) => `${k} ${v}`).join(' · '));
  }

  await writeFile(OUT, JSON.stringify({ summary, results }, null, 2), 'utf8');
  console.log(`\n明细已写入 ${OUT}`);
}

run().catch((error) => {
  console.error('评测失败：', error.message);
  process.exitCode = 1;
});
