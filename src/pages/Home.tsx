import { Link } from 'react-router-dom';
import { Reveal } from '../components/Reveal';

/** 首页展示用的示例，取自真实生成结果，仅作演示。 */
const previewTitles: [string, string, number][] = [
  ['场景式', '早高峰通勤 帆布袋单肩包 内置小口袋收纳', 22],
  ['参数式', '纯色帆布 内置小口袋 肩带可调节 可折叠托特包', 23],
  ['痛点式', '钥匙耳机总找不到 内置小口袋帆布袋 可折叠收起', 23],
];

const platformChips: [string, string][] = [
  ['淘宝 / 天猫', '30 字'],
  ['京东', '30 字'],
  ['拼多多', '30 字 · 连排'],
  ['抖音电商', '口播 15 秒'],
  ['小红书', '20 字'],
];

const comparisons = [
  {
    platform: '京东',
    note: '参数化，关键词堆叠，前 10 字最重',
    titles: ['早高峰通勤 帆布袋单肩包 内置小口袋收纳', '纯色帆布 内置小口袋 肩带可调节 可折叠托特包'],
  },
  {
    platform: '小红书',
    note: '第一人称，有情绪，结尾带话题',
    titles: ['周末逛市集，我只背这只布袋', '钥匙耳机总在包底打架😮'],
  },
  {
    platform: '抖音',
    note: '前 3 秒钩子，一句话讲清一个点',
    titles: ['出门前你是不是也总翻包找钥匙？', '内置小口袋，一伸手就摸到。'],
  },
];

export function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">为认真经营的商品，写好每一句</span>
          <h1>商品的好，<br />值得<span>被好好表达。</span></h1>
          <p className="lead">
            上传一张商品图，填上名称和真实卖点，就能拿到一套可直接上架的文案：
            标题、卖点、详情页、社媒口播和买家问答。
            先看免费预览，确认有用再解锁。
          </p>
          <div className="actions">
            <Link className="button" to="/workbench">免费生成预览 →</Link>
            <Link className="button secondary" to="/try">看三个真实示例</Link>
          </div>
          <p className="fine">一次 ¥3.00 解锁单件商品的完整文案 · 已购内容永久可查看</p>
        </div>

        <aside className="hero-preview">
          <div className="preview-head">
            <span className="preview-dot" aria-hidden="true" />
            <span className="preview-label">生成结果 · 京东</span>
            <span className="preview-badge">3 秒前</span>
          </div>

          <div className="preview-block">
            <span className="preview-kicker">标题 · 5 条中的 3 条</span>
            <ol className="preview-list">
              {previewTitles.map(([style, text, len]) => (
                <li key={text}>
                  <span className="preview-style">{style}</span>
                  <span className="preview-text">{text}</span>
                  <span className="preview-len">{len}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="preview-block">
            <span className="preview-kicker">核心卖点 · 利益点 + 参数</span>
            <p className="preview-point">
              钥匙、耳机分开放：内置小口袋，口袋位置与尺寸以商品页参数为准。
            </p>
          </div>

          <div className="preview-foot">
            <span>标题上限 30 字</span>
            <span className="preview-sep" aria-hidden="true" />
            <span>体检 0 风险</span>
            <span className="preview-sep" aria-hidden="true" />
            <span>用时 2.5 秒</span>
          </div>
        </aside>
      </section>

      <Reveal>
        <div className="platform-strip" aria-label="支持的平台">
          {platformChips.map(([name, limit]) => (
            <span className="platform-chip" key={name}>
              <b>{name}</b>
              <em>{limit}</em>
            </span>
          ))}
        </div>
      </Reveal>

      <Reveal>
        <div className="feature-grid">
          {[
            ['按平台规则写，不是换语气', '五个平台各有一套标题长度、禁用词、语气与结构约束，生成和体检共用同一份规则。'],
            ['只写可核实的事实', '信息不足时用中性表述，不补造认证、销量或功效。'],
            ['状态透明', '模板生成还是大模型生成、演示支付还是真实支付，页面都会明确标注。'],
          ].map(([title, text], index) => (
            <article className="panel lift" key={title}>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </article>
          ))}
        </div>
      </Reveal>

      <Reveal delay={60}>
        <section className="section-block">
          <div className="section-title">
            <span className="eyebrow">SAME PRODUCT / 同一件商品</span>
            <h2>换个平台，写法就该换一套</h2>
            <p className="muted">同样是「轻行随身帆布袋」，三个平台拿到的是三种结构。</p>
          </div>
          <div className="compare-grid">
            {comparisons.map((item) => (
              <article className="compare-card" key={item.platform}>
                <header>
                  <h3>{item.platform}</h3>
                  <span className="compare-note">{item.note}</span>
                </header>
                <ul>
                  {item.titles.map((title) => (
                    <li key={title}>{title}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal delay={80}>
        <section className="panel pricing-strip">
          <div>
            <h2>不确定效果？先看三个真实场景</h2>
            <p className="muted">帆布袋、茶叶、手作饰品，点开就能看到完整生成结果，也可以直接改成自己的商品。</p>
          </div>
          <div className="actions"><Link className="button secondary" to="/try">看看示例 →</Link></div>
        </section>
      </Reveal>
    </>
  );
}
