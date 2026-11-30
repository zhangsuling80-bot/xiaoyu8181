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

浏览器打开 `http://<公网IP>:3001` 即可。（这是没有 Nginx 时的直连方式；装好 Nginx 后见第三节，改用 `http://<公网IP>`，3001 不再对外。）

## 三、当前实际架构（已落地）

```
公网 :80  ──▶  Nginx
                ├─ /assets/*     → 直接读 /opt/shangjia/dist（长缓存）
                ├─ /api/*        → 反代 127.0.0.1:3001（Node）
                └─ 其他          → try_files → index.html（SPA 回退）

内部 :3001 ──▶  Node（PM2 进程 shangjia）
```

- 只对外暴露 **80**，Node 的 3001 没在安全组放行，外部访问不到。
- 前端由 Nginx 直接托管，比走 Node 快，也能吃到 gzip 与缓存。
- 配置文件：`/etc/nginx/conf.d/shangjia.conf`（仓库内同步一份：`deploy/nginx.conf`）。

## 四、加一个域名 + HTTPS

1. 域名解析到服务器 IP，**大陆地域先完成 ICP 备案**。
2. 把 `shangjia.conf` 里的 `server_name _;` 改成 `server_name your.domain;`，`nginx -t && systemctl reload nginx`。
3. 证书：`apt install -y certbot python3-certbot-nginx && certbot --nginx -d your.domain`。
4. 证书生效后，把 `.env` 的 `COOKIE_SECURE` 改成 `1` 并 `pm2 restart shangjia`。

## 五、在同一台服务器上放多个项目

一台机器只有一个公网 IP，多项目靠**端口 + 路由**区分，不是靠 IP。

**第 1 步｜给新项目分配端口**（现有占用 3001，接着用 3002、3003…）：

```bash
mkdir -p /opt/project2
# 上传代码后，在 /opt/project2/.env 里写：
# PORT=3002  HOST=127.0.0.1  SERVE_STATIC=1  COOKIE_SECURE=0
pm2 start server/index.mjs --name project2 --cwd /opt/project2
```

**第 2 步｜加一段 Nginx 路由**（有域名用子域名，没有就用路径前缀）：

```nginx
# /etc/nginx/conf.d/project2.conf
server {
    listen 80;
    server_name app2.你的域名.com;      # 没有域名就删掉这行，改用下面的 location 方式

    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_http_version 1.1;
    }
}
```

没有域名时，改成在 `shangjia.conf` 里加路径前缀：

```nginx
location /app2/ {
    proxy_pass http://127.0.0.1:3002/;
    proxy_set_header Host $host;
}
```

> 路径前缀方式要求前端构建时设置 `base: '/app2/'`，否则静态资源会 404。子域名方式没有这个问题。

**第 3 步｜生效**：

```bash
nginx -t && systemctl reload nginx
curl -I http://127.0.0.1/app2/     # 或 curl -I http://app2.你的域名.com
```

模板文件：`deploy/new-project.conf.example`。

**资源边界**：2 核 2G 上跑 4–6 个这种小 Node 应用没问题（每个约 60–80MB），再往上要考虑加内存或拆机器。

## 六、上线后必须做的三件事

1. **改默认配置**：把 `PAYMENT_MODE` 设成 `alipay` 或 `off`。演示模式不该出现在公网，否则任何人点一下就“解锁”了。
2. **配置 AI 密钥**：不配就只能跑规则模板，页面会显示黄色提示条。
3. **备份数据**：真实用户数据都在 `data/app-data.json`，定时复制走：

```bash
crontab -e
0 3 * * * cp /opt/shangjia/data/app-data.json /opt/backup/app-$(date +\%F).json
```

## 七、以后怎么更新

服务器跑的是**构建产物**，本地改完不会自动同步。已建立「推送即部署」的 Git 流程：

```bash
git add -A
git commit -m "改了什么的说明"
git push prod main
```

推送后服务器自动执行：检出代码 → `npm ci` → `npm run build` → `pm2 restart`，全过程约 30 秒，输出里能看到每一步。

**不会丢的东西**：`/opt/shangjia/data/app-data.json`（用户、订单、文案）和 `/opt/shangjia/.env`。因为它们在 `.gitignore` 里，`git checkout` 不会碰。

**结构**：本地仓库 → `prod` 远程（`root@YOUR_SERVER_IP:/opt/git/shangjia.git`，裸仓库）→ `post-receive` 钩子检出到 `/opt/shangjia` 并构建重启。

**备用方案**（Git 不可用时）：

```bash
bash deploy/redeploy.sh
```

它会本地构建后 scp 上传，不依赖服务器上的仓库。

> 注意 `.gitignore` 里的 `data/` 必须写成 `/data/`（带前导斜杠），否则会连 `src/data/` 一起忽略，导致服务器缺少 `src/data/examples.ts` 而构建失败。这个坑已经踩过并修复。

## 八、这套架构的边界

- **单机单进程**：数据存在 JSON 文件，不能开多实例（会互相覆盖）。要扩容得换数据库。
- **不支持水平扩展**：会话也在同一个文件里。
- **无自动退款、无找回密码**：用户忘记密码只能人工处理。
- **支付宝回调需要公网 HTTPS**：`ALIPAY_NOTIFY_URL` 必须是 `https://你的域名/api/payments/alipay/notify`，本地测不了。

## 九、备份与健康检查

两个脚本都在 `deploy/` 下，用 systemd timer 驱动，不依赖 cron。

### 数据备份

```bash
bash deploy/backup-data.sh          # 手动跑一次
ls -lh /opt/backups/shangjia/       # 看备份
```

- 目标目录 `/opt/backups/shangjia/`，文件名 `app-data-YYYYMMDD-HHMMSS.json.gz`
- **备份前先校验 JSON**：数据文件损坏时直接中止，不会把坏文件当成有效备份
- 默认保留 7 天（`KEEP_DAYS`），权限 600

### 健康检查

```bash
bash deploy/healthcheck.sh; echo "退出码 $?"
cat /var/log/shangjia-health.log
```

检查四项：nginx 是否 active、Node 接口是否 200、nginx 反代是否 200、云隧道是否 active。

**连续 2 次失败才告警**，避免网络抖动误报；恢复时补一条恢复通知。计数存在 `/var/lib/shangjia-health/fails`。

告警渠道按顺序尝试：`ALERT_WEBHOOK` → `ALERT_EMAIL`（mail）→ 只写日志。**不配置渠道就不会真的通知到你**，只是记录。

### 安装定时器

```bash
systemctl daemon-reload
systemctl enable --now shangjia-backup.timer   # 每天 03:30
systemctl enable --now shangjia-health.timer   # 每 5 分钟
systemctl list-timers | grep shangjia
```

### 注册限流

`REGISTER_PER_IP_HOURLY`（默认 3）控制同一 IP 每小时的注册数，超限返回 429 `TOO_MANY_REGISTRATIONS`。
只统计**成功注册**，重复提交已存在的邮箱不会占用额度。
