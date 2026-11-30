# 上架快写 · 架构说明

## 1. 当前状态

一个可本地运行、端到端可用的商品文案工具：注册登录 → 免费预览 → 下单 → 支付确认 → 解锁完整文案 → 复制 / 下载。

- **AI**：配置 `AI_API_KEY` 时调用 OpenAI 兼容接口；未配置时使用**规则模板模式**，页面明确标注「未接入大模型」。
  线上当前为 DeepSeek（`https://api.deepseek.com/v1` + `deepseek-flash`），单次生成约 11 秒。注意 DeepSeek 目前没有 `deepseek-chat` 模型，只有 `deepseek-flash` 与 `deepseek-v4-pro`。
- **支付**：未配置支付宝密钥时为**演示模式**，确认后不产生真实扣款；配置密钥后走真实支付宝电脑网站支付。
- **数据**：本地 JSON 文件按账号隔离，密码 scrypt 加盐哈希，会话存 HttpOnly Cookie。
- **未完成**：自助退款、找回密码、邮箱验证、多实例部署、公网 HTTPS 回调联调。

## 2. 目录结构

```text
├── index.html
├── package.json                 # dev / build / typecheck / test
├── vite.config.ts               # /api 代理到 127.0.0.1:3001
├── .env.example                 # 全部配置项说明
├── ARCHITECTURE.md
├── DEMO.md                      # 参赛演示脚本
├── DEPLOY.md                    # 上云选型与部署步骤
├── deploy/nginx.conf            # 域名 + HTTPS 反向代理示例
├── src/
│   ├── main.tsx                 # React 挂载
│   ├── App.tsx                  # 路由 + AuthProvider + ToastProvider
│   ├── styles.css               # 布局、响应式、动效
│   ├── types/index.ts           # 前后端共享数据类型
│   ├── data/examples.ts         # 试用页与工作台共用的示例商品
│   ├── auth/AuthProvider.tsx    # 登录态、登录/注册/退出
│   ├── services/api/index.ts    # /api 请求封装与 ApiError
│   ├── components/
│   │   ├── Layout.tsx           # 导航、账号区、页面切换动效
│   │   ├── Toast.tsx            # 轻量提示（复制成功等）
│   │   ├── Reveal.tsx           # 进入视口淡入
│   │   ├── CopyEditor.tsx       # 已购文案的结构化编辑
│   │   ├── CompliancePanel.tsx  # 上架体检结果展示
│   │   └── StatusPanel.tsx      # 服务接入状态
│   └── pages/
│       ├── Home.tsx             # 首页与流程
│       ├── Try.tsx              # 商家试用落地页
│       ├── Login.tsx            # 邮箱密码登录/注册
│       ├── Workbench.tsx        # 商品表单 → 生成预览
│       ├── Result.tsx           # 预览 / 解锁 / 完整文案 / 下载
│       ├── Orders.tsx           # 作品与订单列表
│       ├── Checkout.tsx         # 价格与服务状态
│       └── ServiceTerms.tsx     # 服务说明
├── server/
│   ├── index.mjs                # 初始化存储并监听 3001
│   ├── app.mjs                  # HTTP 服务工厂
│   ├── lib/
│   │   ├── config.mjs           # .env 加载、模式判定、公开状态
│   │   ├── store.mjs            # JSON 存储 + 串行化写入
│   │   ├── crypto.mjs           # scrypt 哈希、token 摘要
│   │   └── http.mjs             # 响应、请求体限制、Cookie
│   ├── domain/
│   │   ├── product.mjs          # 商品字段校验
│   │   ├── order.mjs            # 价格常量与状态机
│   │   ├── copy.mjs             # 文案结构清洗与预览裁剪
│   │   ├── platforms.mjs        # 各平台标题上限、写法与专属规则
│   │   └── compliance.mjs       # 上架体检规则与命中判定
│   ├── routes/api.mjs           # 全部 HTTP 接口
│   └── services/
│       ├── auth.mjs             # 注册、登录、会话、配额
│       ├── ai.mjs               # 模板生成 + 大模型调用
│       ├── jobs.mjs             # 作品读写
│       ├── orders.mjs           # 订单读写、幂等标记已支付
│       └── payment.mjs          # 支付宝签名/验签、演示模式
└── tests/
    ├── api.test.mjs             # 注册→生成→下单→支付→解锁 全流程
    ├── security.test.mjs        # 穿越、限额、通知验签、方法限制
    ├── domain.test.mjs          # 字段边界与订单状态矩阵
    └── payment.test.mjs         # RSA2 签名与篡改检出
```

## 3. 运行

```bash
npm install
npm run dev      # 前端 5173，后端 3001
npm test         # 25 项
npm run build
npm run typecheck
```

生产方式（单端口同时提供页面与接口）：

```bash
npm run build
NODE_ENV=production HOST=0.0.0.0 PORT=3001 node server/index.mjs
```

`NODE_ENV=production` 会开启静态托管（`dist/`）与 Secure Cookie；也可用 `SERVE_STATIC=1` / `COOKIE_SECURE=1` 单独控制。详细选型与步骤见 `DEPLOY.md`。

可选配置见 `.env.example`，复制为 `.env` 后生效：

- `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL`：接入大模型。
- `ALIPAY_APP_ID` / `ALIPAY_PRIVATE_KEY` / `ALIPAY_PUBLIC_KEY`：接入真实支付；`ALIPAY_NOTIFY_URL` 需公网 HTTPS。
- `PAYMENT_MODE=demo|alipay|off`：显式指定支付模式。

## 4. 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 存活检查 |
| GET | `/api/status` | 公开状态：AI/支付模式、价格，不含任何密钥 |
| POST | `/api/auth/register` | 注册并写入会话 Cookie |
| POST | `/api/auth/login` | 登录，10 分钟内失败 10 次即限流 |
| POST | `/api/auth/logout` | 撤销会话 |
| GET | `/api/auth/me` | 当前用户或 null |
| POST | `/api/jobs` | 生成预览（需登录，每日配额） |
| GET | `/api/jobs` | 自己的作品列表 |
| GET | `/api/jobs/:id` | 作品详情；未支付时 `copy` 恒为 null |
| POST | `/api/jobs/:id/retry` | 已支付但生成失败时重试 |
| POST | `/api/jobs/:id/check` | 上架体检；未解锁只检查用户输入 |
| POST | `/api/jobs/:id/rewrite` | 单条重写标题或卖点（需已支付、需大模型模式） |
| POST | `/api/jobs/:id/share` | 创建分享链接（需已支付） |
| DELETE | `/api/jobs/:id/share` | 撤销分享链接 |
| GET | `/api/share/:token` | **公开**：分享页只读内容（无需登录） |
| PATCH | `/api/jobs/:id/copy` | 保存编辑后的文案（需已支付） |
| POST | `/api/orders` | 用 `jobId` 下单，金额由服务端固定为 300 分 |
| GET | `/api/orders` | 自己的订单 |
| GET | `/api/orders/:id` | 订单详情 + 对应作品 |
| POST | `/api/orders/:id/demo-pay` | 仅演示模式可用 |
| POST | `/api/payments/alipay/notify` | 支付宝异步通知，返回纯文本 success/fail |
| GET | `/api/payments/alipay/return` | 支付回跳 |

除公开接口外，其余接口在读取请求体之前统一校验登录；非 `jobs` / `orders` 路径直接返回 404。

## 5. 关键设计

**价格不可篡改。** 金额取自 `server/domain/order.mjs` 常量，下单请求只接受 `jobId`；前端传入的 `amountCents` 被忽略，有测试覆盖。

**支付不信任前端。** 解锁条件只有两个来源：验签通过的异步通知，或演示模式下的明确标记。通知需同时满足签名有效、`app_id` 一致、订单号存在、金额精确相等、`trade_status` 为成功。

**幂等。** 同一订单重复支付返回「已支付」；`notify_id` 去重；同一作品不允许重复下单。测试验证重复调用只产生一条订单。

**交付在服务端。** 完整文案在支付确认后由服务端生成并落库，`GET /api/jobs/:id` 只有存在已支付订单时才下发 `copy`。改前端拿不到未付费内容。

**失败不吞掉已付款事实。** 支付成功但生成失败时，订单保持 `paid`，作品记 `generationError`，用户可点「重新生成」重试。

**配额。** 每用户每日预览次数上限（默认 8），避免模型额度被单人耗尽。

**上架体检是规则匹配，不是法律意见。** `server/domain/compliance.mjs` 用固定正则匹配绝对化用语、无依据百分比、医疗功效、虚假促销、夸大与资质表述，并检查规格/售后/发货是否缺失。命中项只输出"建议核实"和可操作建议，不给结论性判定。未解锁时只检查用户输入，解锁后才检查完整文案。

**编辑保留原始版本。** `PATCH /api/jobs/:id/copy` 只在已支付时可用，首次编辑会把原稿存为 `originalCopy`；编辑不允许增删条目，只改内容，避免破坏交付结构。

**传图生成：图片不落盘。** 前端用 canvas 把图压到长边 1024px、JPEG 0.82，再以 data URL 提交；服务端校验 MIME 与体积（约 1.6MB 上限），转成 `image_url` 内容块随请求发给模型，**发送前从入库对象里删除 `image` 字段**，所以数据文件里不会出现图片。带图时受众与卖点可以留空（事实由图片补足），商品名称仍必填；模板模式无法识图，直接返回 400 而不是假装识别。Nginx 的 `client_max_body_size` 因此放宽到 4m。

**生成速度靠三件事，不是换模型。** ①把一次生成拆成两批并发请求（标题/卖点/社媒 与 详情/问答），总耗时从"两段相加"变成"取较慢的一段"；②`reasoning_effort: none`——这个模型默认高推理，一次生成 667 个输出 token 里 554 个花在内部思考上，关掉后同样内容从 3.0s 降到 2.1s；③把详情压到 3 节、问答压到 3 组、社媒 1–2 条，减少输出量。实测京东 2.3–2.7s、小红书 2.9–3.2s（原 7.6–9.6s）。代价是详情和问答的条数比之前少，需要更丰富内容时把 `AI_REASONING_EFFORT` 设为 `low`。

**分块失败只重试失败的那一批。** `Promise.allSettled` + 单批重试，避免一批超时导致整份重来。

**启动后自动预热。** 服务 `listen` 成功后异步发一次 64 token 的极简请求把模型叫醒（约 0.5 秒），日志打印耗时；失败只告警不影响服务。重启后第一个真实请求从 17 秒降到 2.7 秒。`AI_WARMUP=0` 可关闭。

**平台规则是硬约束，不是风格提示。** `server/domain/platforms.mjs` 为每个平台定义标题字符上限、标题写法、emoji 要求、卖点写法、社媒渠道与结构、详情侧重点、专属敏感词、话题标签数量、口播钩子要求。生成时整块注入提示词（`<platform>` 标签，声明为规则而非数据），体检时用同一份定义检查：标题超长、品类词缺失、卖点缺参数、平台敏感词、小红书话题标签数量、抖音钩子与口播长度。规则集中在一处，生成与检查不会各说各话。

**品类词来自真实标题数据。** `server/domain/category.mjs` 按商品名识别品类（包袋/杯壶/茶饮/家纺/饰品/数码配件/收纳/服装），给出品类核心词、属性词、场景词、人群词作为候选。写法参照真实平台标题：京东、淘宝用空格把词分成短段，品类词出现 2–3 次；拼多多则完全不用标点和空格、关键词直接连排，并把 30 字写满——这跟"像人话"的小红书标题是三套逻辑。

**标题按五种结构生成。** 提示词要求 5 个标题依次为场景式、痛点式、参数式、情绪式、对比式，并输出 `titleStyles` 与之对应；同时限制「最多 1 条以商品名开头」，避免五条读起来像同一个。结构标签会随文案一起展示、导出。

**单条重写只换一条。** `POST /api/jobs/:id/rewrite` 把待改条目、已有条目和结构要求一起交给模型，返回后原地替换；若与现有条目重复则拒绝并要求重试。重写独立计配额（默认 20 次/日），模板模式下明确返回 503，不伪造效果。

**分享页只给预览级内容。** `POST /api/jobs/:id/share` 需要已支付，token 为 9 字节随机串（base64url，72 bit），同一作品复用同一条链接；`GET /api/share/:token` 无需登录，只返回商品名、平台、风格、1 个标题、2 条卖点和浏览量——**不含完整文案、详情、问答、作者邮箱或内部 id**。撤销后立即 404。

## 6. 验证结果（2026-11-13）

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过（前端 + 后端 checkJs） |
| `npm test` | 25 项通过，0 失败 |
| `npm run build` | 通过，42 模块，JS 199 kB / CSS 8.85 kB |
| 端到端 | 注册 → 生成预览 → 下单 → 演示支付 → 解锁 5 标题 / 5 卖点 / 5 节详情 / 3 社媒 / 5 问答 |

## 7. 已知限制

1. **规则模板模式不是 AI。** 未配置密钥时内容质量明显低于大模型，页面已明确标注；参赛演示前应配置真实密钥。
2. **演示支付不产生真实收款。** 可完整验证流程，但不能作为商业化证据。
3. **单进程本地存储。** JSON 文件 + 内存队列，适合单机演示；多实例部署需换数据库。
4. **无自助退款、无邮箱验证、无找回密码。** 忘记密码目前需人工处理。
5. **支付宝回调需公网 HTTPS**，本地无法完成真实回调联调，只能用单元测试验证签名与金额校验逻辑。

## 文案评测：两把尺子

产品有两条独立的评测线，分别回答不同问题。脚本都在 `scripts/`，需要在服务器上跑（要用 `.env` 里的模型密钥）。

### 1. 合规评测 `eval-prompts.mjs`

40 个商品 × 5 平台 = 200 例，用规则判断：标题是否超字数、开头是否重复、品类词是否出现、卖点是否含可核实数字、渠道名是否正确、话题数、抖音钩子与口播长度。

```
node --env-file=/opt/shangjia/.env scripts/eval-prompts.mjs 40 /tmp/eval.json
```

当前：**194/200（97%）**。

### 2. 质量评测 `eval-quality.mjs`

24 个商品 × 3 平台（京东 / 抖音 / 小红书）= 72 例，用另一个模型当评审，按**自然度 / 具体性 / 平台贴合度**各打 1–5 分。

```
node --env-file=/opt/shangjia/.env scripts/eval-quality.mjs 24 /tmp/quality.json
```

当前：**综合 3.71**（基线 3.17），优秀 31/72，需重写 8/72。

### 为什么要两把尺子

合规评测会奖励"关键词堆砌但读不成句"的文案——30 字、有品类词、无违禁词，规则满分，但人读起来是垃圾。

质量评测才暴露了真问题：早期版本为了通过规则，把「以商品页参数为准」写进每条卖点当免责句，京东综合分只有 2.76、21/24 被判"需重写"。

### 改提示词时的顺序

1. 先跑质量评测定位「哪里不像人写的」
2. 改提示词或规则，再跑质量评测确认提升
3. **必须回跑合规评测**，确认没有为了质量牺牲规则（曾经把京东从 39/40 改到 28/40）

### 已知局限

- 评审用的是同一个模型，存在自我偏好，分数偏高；跨版本比较有意义，绝对分不要当真。
- 单次 72 例的波动约 ±0.15，0.1 以内的差异不算改进。
- 详情页的免责句重复目前只能靠提示词约束——用代码硬删会把「具体规格请以商品页参数为准」切成「具体规格请。」，实测让京东掉回 3.38，已回滚。
