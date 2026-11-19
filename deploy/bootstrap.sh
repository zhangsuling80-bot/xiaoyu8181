#!/usr/bin/env bash
# 服务器端一键初始化：装 Node、装依赖、写 .env、用 PM2 常驻。
# 用法：把 dist/ server/ package.json package-lock.json .env.example 传到 /opt/shangjia 后，
#      在该目录执行 bash deploy/bootstrap.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/shangjia}"
cd "$APP_DIR"

echo "== 1/5 检查 Node =="
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node，用 nvm 安装 22.x（适用于 Alibaba Cloud Linux 3 / CentOS / Ubuntu）"
  export NVM_DIR="$HOME/.nvm"
  curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
  nvm install 22
  nvm alias default 22
else
  echo "已存在 Node $(node -v)"
fi
# shellcheck disable=SC1091
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "Node 版本过低（$(node -v)），需要 18 以上。请先升级 Node。"
  exit 1
fi

echo "== 2/5 安装依赖 =="
if [ -f package-lock.json ]; then
  npm ci --omit=dev
else
  npm install --omit=dev
fi

echo "== 3/5 准备数据目录与 .env =="
mkdir -p data
if [ ! -f .env ]; then
  cat > .env <<'EOF'
NODE_ENV=production
HOST=0.0.0.0
PORT=3001
PAYMENT_MODE=demo
# 纯 HTTP 访问（IP:端口）必须为 0，否则浏览器不回传登录 Cookie。
# 配好 HTTPS 域名后改成 1。
COOKIE_SECURE=0
EOF
  echo "已生成默认 .env（PAYMENT_MODE=demo、COOKIE_SECURE=0）。"
  echo "公网长期使用请把 PAYMENT_MODE 改成 alipay 或 off。"
else
  echo ".env 已存在，保持不变"
fi

echo "== 4/5 启动 =="
if ! command -v pm2 >/dev/null 2>&1; then
  npm i -g pm2
fi
if pm2 describe shangjia >/dev/null 2>&1; then
  pm2 restart shangjia
else
  pm2 start server/index.mjs --name shangjia --time
fi
pm2 save

echo "== 5/5 自检 =="
sleep 1
curl -fsS "http://127.0.0.1:${PORT:-3001}/api/health" && echo
echo "完成。用浏览器访问 http://<公网IP>:${PORT:-3001} 验证页面。"
echo "记得在云服务器安全组放行 22 / 80 / 443 / 3001。"
