import { Link } from 'react-router-dom';
import { Reveal } from '../components/Reveal';
import { examples } from '../data/examples';

export function Try() {
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">FOR MERCHANTS / 商家试用</span>
          <h1>不会写文案，<br />也能把商品<span>讲清楚</span></h1>
          <p className="lead">
            填 4 项信息，拿到一套能直接用的上架文案。先看免费预览，觉得有用再付 ¥3.00 解锁完整版。
            写不出来、改不动、不知道从哪句开始——这些都是它能替你解决的。
          </p>
          <div className="actions">
            <Link className="button" to="/workbench">用自己的商品试一次 →</Link>
            <a className="button secondary" href="#scenes">先看示例</a>
          </div>
          <p className="fine">无需绑定店铺 · 一条商品 ¥3.00 · 已购内容永久可查看</p>
        </div>
        <aside className="hero-card">
          <span className="eyebrow">3 MINUTES</span>
          <h2>你会拿到什么</h2>
          <ol className="steps">
            <li><b>5</b><div>个标题<small>换着测，不用死磕一句</small></div></li>
            <li><b>5</b><div>条卖点<small>把你写散的信息整理成可读的句子</small></div></li>
            <li><b>1</b><div>套详情页<small>分节结构，可直接粘到后台</small></div></li>
            <li><b>5</b><div>组买家问答<small>提前回答下单前最常见的问题</small></div></li>
          </ol>
        </aside>
      </section>

      <Reveal>
        <section id="scenes" className="section-block">
          <div className="section-heading">
            <h2>选一个和你接近的商品</h2>
            <span className="fine">点击直接填入工作台，可随意修改</span>
          </div>
          <div className="scene-grid">
            {examples.map((example) => (
              <article className="panel scene-card lift" key={example.id}>
                <span className="badge">{example.scene}</span>
                <h3>{example.title}</h3>
                <p className="muted">适合：{example.audienceHint}</p>
                <p className="fine">卖点关键词：{example.input.sellingPoints.split('；').slice(0, 2).join('、')}</p>
                <Link className="button secondary" to={`/workbench?example=${example.id}`}>用这个示例开始</Link>
              </article>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal delay={60}>
        <section className="section-block">
          <div className="section-heading"><h2>它解决的是具体麻烦</h2></div>
          <div className="feature-grid">
            {[
              ['不知道从哪写起', '不用先想结构。填完商品信息，标题、卖点、详情、问答一次给全，你只做删改。'],
              ['写完心里没底', '免费预览先给一个标题和两条卖点。看得出好坏再决定要不要付钱，不用先充值。'],
              ['怕写出违规话术', '不编造认证、销量和功效；生成后还能做一次上架体检，把绝对化用语和信息缺失项标出来。'],
            ].map(([title, text], index) => (
              <article className="panel lift" key={title}>
                <span className="feature-number">0{index + 1}</span>
                <h3>{title}</h3>
                <p className="muted">{text}</p>
              </article>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal delay={80}>
        <section className="panel pricing-strip">
          <div>
            <h2>先看预览，再决定要不要买</h2>
            <p className="muted">一条商品 ¥3.00，一次购买，永久可查看，可随时复制和下载。</p>
          </div>
          <div className="actions">
            <Link className="button" to="/workbench">免费生成预览</Link>
            <Link className="button secondary" to="/checkout">查看价格说明</Link>
          </div>
        </section>
      </Reveal>

      <Reveal delay={100}>
        <section className="section-block">
          <div className="section-heading"><h2>商家常问</h2></div>
          <div className="faq-grid">
            {[
              ['生成的文案能直接用吗？', '可以，但建议按自己店铺的语气微调。它给的是结构完整、事实克制的初稿，不是最终稿。'],
              ['会不会写出我没说过的东西？', '不会主动补造认证、销量、功效。所有内容都基于你填写的卖点重组，写不到的地方会用中性表述占位。'],
              ['需要绑定店铺或授权吗？', '不需要。填信息、生成、复制，全程不涉及平台账号授权。'],
              ['买完能改吗？', '可以手动编辑后复制。想重新生成同一条商品，可在结果页重试；重新提交新商品会另算一条。'],
            ].map(([question, answer]) => (
              <article className="panel lift" key={question}>
                <h3>{question}</h3>
                <p className="muted">{answer}</p>
              </article>
            ))}
          </div>
        </section>
      </Reveal>
    </>
  );
}
