# 部署到云服务器（阿里云 ECS）

## 一、买机器时怎么选

| 选项 | 建议 | 原因 |
|---|---|---|
| 规格 | **2 核 2G 经济型 e**（你截图里已选那台） | Node 单进程 + 静态文件，1G 都够；2G 有余量。免费时长 2439 小时最划算 |
| 系统盘 | 40G ESSD Entry | 够用 |
| 地域 | **华东1（杭州）**或离你用户近的 | 但大陆地域绑域名必须 ICP 备案，没备案只能用 `IP:端口` |
| 操作系统 | **Ubuntu 22.04 64 位** | NodeSource 官方支持 22.x，命令最通用 |
| 安装应用 | **不装**（取消除宝塔的勾选） | 宝塔吃 200–300MB 内存，对纯 Node 项目没什么用，还多一层攻击面 |

> 不想备案：把地域换成**中国香港**，免备案可直接绑域名，代价是访问略慢。
> 不建议：Windows Server（2G 跑不动）、CentOS 7.9（已停止维护）。

安全组要放行：`22`（SSH）、`80`、`443`，以及临时调试用的 `3001`。

### 实例开好后先做三件事

1. **领取免费安全权益**：主机病毒防护 + 云备份（100 GiB 块存储备份额度），两项都在额度内长期免费，选这台实例即可。项目数据只有磁盘上的 `data/app-data.json` 一份，备份价值很直接。
2. **重置实例登录密码**（或绑定密钥对），否则 SSH 登不上。
3. **确认实例处于"运行中"**，并记下**公网 IP**——下一步要用。

## 二、最快跑起来（用 IP:3001 打开，不需要 Nginx）

> 系统是 **Alibaba Cloud Linux 3 / CentOS** 也能用：`deploy/bootstrap.sh` 里用 nvm 装 Node，不依赖 apt。
> 只有下面那段 `curl ... deb.nodesource.com` 是 Ubuntu 专用。

本地执行，把构建产物和代码传上去：

```bash
npm run build
ssh root@<公网IP> "mkdir -p /opt/shangjia"
scp -r dist server package.json package-lock.json .env.example root@<公网IP>:/opt/shangjia/
scp -r deploy root@<公网IP>:/opt/shangjia/
```

服务器上执行（Ubuntu 先装 Node，其他系统直接跳到 bootstrap）：

```bash
# 仅 Ubuntu 需要
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

cd /opt/shangjia
bash deploy/bootstrap.sh
```

脚本会依次：装 Node 22（缺则用 nvm）→ `npm ci` → 生成 `.env` → PM2 启动 → 自检 `/api/health`。

手动方式等价于：

```bash
cd /opt/shangjia
npm ci --omit=dev
cp .env.example .env && nano .env
node server/index.mjs
```

`.env` 关键五项：

```env
HOST=0.0.0.0
PORT=3001
SERVE_STATIC=1
COOKIE_SECURE=0
PAYMENT_MODE=demo
```

> 不要在这里写 `NODE_ENV=production`——Vite 不认，构建时会告警。用 `SERVE_STATIC=1` 表达"生产托管"。
>
> `COOKIE_SECURE=0` 不能省。用 `http://IP:3001` 访问时若它是 1，浏览器不会回传登录 Cookie，表现是「页面能打开，但登录后立刻又变回未登录」。配好 HTTPS 后再改成 1。

自检：`curl http://127.0.0.1:3001/api/health` 应返回 `{"ok":true,...}`；`pm2 logs shangjia` 看启动日志。

浏览器打开 `http://<公网IP>:3001` 即可。

## 三、用域名 + HTTPS（80/443）

1. 域名解析到服务器 IP，**大陆地域先完成 ICP 备案**。
2. 装 Nginx，把 `deploy/nginx.conf` 复制到 `/etc/nginx/conf.d/shangjia.conf`，改 `server_name` 和 `root`。
3. 直接 `npm run build` 到 `/opt/shangjia/dist`，Nginx 托管静态、`/api` 反代 `127.0.0.1:3001`。
4. 证书用 Let's Encrypt：`sudo certbot --nginx -d your.domain`。
5. 证书就位后，在 `.env` 加 `COOKIE_SECURE=1` 并重启（否则 HTTPS 下会话 Cookie 不会带 Secure）。

## 四、上线后必须做的三件事

1. **改默认配置**：把 `PAYMENT_MODE` 设成 `alipay` 或 `off`。演示模式不该出现在公网，否则任何人点一下就“解锁”了。
2. **配置 AI 密钥**：不配就只能跑规则模板，页面会显示黄色提示条。
3. **备份数据**：真实用户数据都在 `data/app-data.json`，定时复制走：

```bash
crontab -e
0 3 * * * cp /opt/shangjia/data/app-data.json /opt/backup/app-$(date +\%F).json
```

## 六、以后怎么更新

服务器跑的是**构建产物**，本地改完不会自动同步，需要重新部署。已配好免密登录（专用密钥 `~/.ssh/shangjia_deploy`），更新只需一条命令：

```bash
bash deploy/redeploy.sh
```

它会依次：本地 `npm run build` → 打包（**不含 `data/` 与 `.env`**）→ 上传 → 解包 → `npm ci` → `pm2 restart` → 自检 `/api/health`。

**不会丢的东西**：`/opt/shangjia/data/app-data.json`（用户、订单、文案）和 `/opt/shangjia/.env`。

**要不要重启**：只改前端（页面、样式、文案）时，重启不是必需的，因为 `dist/` 已被替换；但脚本统一重启一次，省得区分。

**改了服务端代码**（`server/` 下任何文件）必须重启，脚本已包含。

其他目标机器可用环境变量覆盖：

```bash
HOST=1.2.3.4 REMOTE_DIR=/opt/other APP_NAME=other bash deploy/redeploy.sh
```

> 密钥失效时的应急方式：把 `KEY` 指向其他私钥，或临时用密码 `scp` 上传 `shangjia-deploy.tar.gz` 后手动解包重启。

## 七、这套架构的边界

- **单机单进程**：数据存在 JSON 文件，不能开多实例（会互相覆盖）。要扩容得换数据库。
- **不支持水平扩展**：会话也在同一个文件里。
- **无自动退款、无找回密码**：用户忘记密码只能人工处理。
- **支付宝回调需要公网 HTTPS**：`ALIPAY_NOTIFY_URL` 必须是 `https://你的域名/api/payments/alipay/notify`，本地测不了。
