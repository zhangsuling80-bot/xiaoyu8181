import { Link } from 'react-router-dom';
import { Reveal } from '../components/Reveal';
import { StatusPanel } from '../components/StatusPanel';

export function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">为认真经营的商品，写好每一句</span>
          <h1>商品的好，<br />值得<span>被好好表达。</span></h1>
          <p className="lead">
            填写名称、受众和真实卖点，得到一套可直接上架的文案：标题、卖点、详情页、社媒短文案和买家问答。
            先看免费预览，确认有用再解锁完整内容。
          </p>
          <div className="actions">
            <Link className="button" to="/workbench">免费生成预览 →</Link>
            <Link className="button secondary" to="/checkout">查看价格</Link>
          </div>
          <p className="fine">一次 ¥3.00 解锁单件商品的完整文案 · 已购内容永久可查看</p>
        </div>

        <aside className="hero-card">
          <span className="eyebrow">WORKFLOW / 三步</span>
          <h2>从商品信息到<br />可用的上架文案</h2>
          <ol className="steps">
            <li><b>01</b><div>填写商品信息<small>名称、受众、卖点、平台与风格</small></div></li>
            <li><b>02</b><div>查看免费预览<small>1 个标题 + 2 条卖点，先判断有没有用</small></div></li>
            <li><b>03</b><div>解锁并导出<small>完整文案可复制、可下载 TXT</small></div></li>
          </ol>
          <div className="notice">文案只依据你填写的事实生成，不编造认证、销量或功效。</div>
        </aside>
      </section>

      <Reveal>
        <div className="feature-grid">
          {[
            ['按平台组织表达', '淘宝、京东、抖音、小红书分别适配标题结构与语气。'],
            ['只写可核实的事实', '信息不足时使用中性表述，不补造卖点。'],
            ['状态透明', '规则模板与大模型生成、演示支付与真实支付，页面都会明确标注。'],
          ].map(([title, text], index) => (
            <article className="panel lift" key={title}>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </article>
          ))}
        </div>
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

      <Reveal delay={120}>
        <StatusPanel />
      </Reveal>
    </>
  );
}
