#!/usr/bin/env bash
# 一键更新线上站点：本地构建 → 打包 → 上传 → 解包 → 重启 → 自检
# 用法：bash deploy/redeploy.sh
# 用法：HOST=1.2.3.4 bash deploy/redeploy.sh （HOST 必填，其余可覆盖）
set -euo pipefail

HOST="${HOST:-}"
REMOTE_DIR="${REMOTE_DIR:-/opt/shangjia}"
APP_NAME="${APP_NAME:-shangjia}"
KEY="${KEY:-$HOME/.ssh/shangjia_deploy}"
TARBALL="shangjia-deploy.tar.gz"

if [ -z "$HOST" ]; then
  echo "请先指定服务器：HOST=你的服务器IP bash deploy/redeploy.sh"
  exit 1
fi

SSH_OPTS=(-i "$KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
if ! ssh "${SSH_OPTS[@]}" -o BatchMode=yes "root@$HOST" true 2>/dev/null; then
  echo "免密登录失败：请确认 $KEY 存在，且公钥已装到 root@$HOST:~/.ssh/authorized_keys"
  echo "临时改用密码：把 KEY 指向你的私钥，或先跑一次 ssh-copy-id。"
  exit 1
fi

echo "== 1/5 构建前端 =="
npm run build

echo "== 2/5 打包（不含 data/ 与 .env，线上数据不会被覆盖）=="
rm -f "$TARBALL"
tar -czf "$TARBALL" dist server deploy package.json package-lock.json .env.example

echo "== 3/5 上传到 $HOST =="
scp "${SSH_OPTS[@]}" "$TARBALL" "root@$HOST:/tmp/skx-deploy.tar.gz"

echo "== 4/5 解包并重启 $APP_NAME =="
ssh "${SSH_OPTS[@]}" "root@$HOST" "
set -e
cd $REMOTE_DIR
tar -xzf /tmp/skx-deploy.tar.gz -C $REMOTE_DIR
npm ci --omit=dev --silent
pm2 restart $APP_NAME --update-env >/dev/null
rm -f /tmp/skx-deploy.tar.gz
"

echo "== 5/5 自检 =="
sleep 2
ssh "${SSH_OPTS[@]}" "root@$HOST" 'curl -fsS http://127.0.0.1/api/health' && echo
echo "完成：http://$HOST"
