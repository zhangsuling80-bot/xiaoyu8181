#!/usr/bin/env bash
# 给主站接入域名 + HTTPS（Let's Encrypt），在服务器上以 root 执行。
#
# 用法:
#   bash setup-domain.sh <域名> <邮箱> [--force]
# 示例:
#   bash setup-domain.sh shangjia.example.com admin@example.com
#
# --force 跳过 DNS 指向校验（仅在你确认 DNS 已生效、但本机解析异常时使用）

set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"
FORCE="${3:-}"
EXPECTED_IP="${EXPECTED_IP:-YOUR_SERVER_IP}"
CONF=/etc/nginx/conf.d/shangjia.conf
APP_DIR="${APP_DIR:-/opt/shangjia}"

if [[ -z "$DOMAIN" || -z "$EMAIL" ]]; then
  echo "用法: bash setup-domain.sh <域名> <邮箱> [--force]" >&2
  exit 1
fi

echo "==> 1/6 校验 DNS 指向"
RESOLVED="$(getent hosts "$DOMAIN" | awk '{print $1}' | head -1 || true)"
echo "    $DOMAIN -> ${RESOLVED:-未解析}"
if [[ "$RESOLVED" != "$EXPECTED_IP" ]]; then
  echo "!!! DNS 没有指向本机 $EXPECTED_IP" >&2
  if [[ "$FORCE" != "--force" ]]; then
    echo "    请先在域名服务商处添加 A 记录，生效后再跑；确认无误可加 --force" >&2
    exit 2
  fi
  echo "    已指定 --force，继续。"
fi

# www 子域解析到同一 IP 时，一并签进证书
EXTRA=()
SERVER_NAMES="$DOMAIN"
WWW_IP="$(getent hosts "www.$DOMAIN" | awk '{print $1}' | head -1 || true)"
if [[ "$WWW_IP" == "$EXPECTED_IP" ]]; then
  EXTRA+=(-d "www.$DOMAIN")
  SERVER_NAMES="$DOMAIN www.$DOMAIN"
  echo "    检测到 www.$DOMAIN 也指向本机，将一并签发"
fi

echo "==> 2/6 安装 certbot"
if ! command -v certbot >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq certbot python3-certbot-nginx
fi
certbot --version

echo "==> 3/6 备份当前 Nginx 配置"
BACKUP="$CONF.bak-$(date +%Y%m%d-%H%M%S)"
cp "$CONF" "$BACKUP"
echo "    已备份到 $BACKUP"

echo "==> 4/6 写入带域名的 80 端口配置"
cat > "$CONF" <<NGINX
# 主站：上架快写（静态由 Nginx 托管，接口转给 Node:3001）
# 证书由 certbot 自动补写 443 段；此文件 80 段保持 ACME 可访问。
server {
    listen 80;
    server_name $SERVER_NAMES;

    root /opt/shangjia/dist;
    index index.html;

    client_max_body_size 4m;

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 90s;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    add_header X-Content-Type-Options nosniff;
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
NGINX

nginx -t
systemctl reload nginx

echo "==> 5/6 申请证书并开启强制跳转"
certbot --nginx \
  -d "$DOMAIN" "${EXTRA[@]}" \
  --non-interactive --agree-tos -m "$EMAIL" --redirect

echo "==> 6/6 校验"
curl -sS -o /dev/null -w "    https 首页: %{http_code}\n" "https://$DOMAIN/" || true
curl -sS -o /dev/null -w "    http 跳转:  %{http_code} -> %{redirect_url}\n" "http://$DOMAIN/" || true
curl -sS -o /dev/null -w "    https 接口: %{http_code}\n" "https://$DOMAIN/api/status" || true

echo
echo "完成。证书自动续期由 systemd timer 负责："
systemctl list-timers | grep -i certbot || echo "    （未发现 certbot timer，请检查）"
echo
echo "下一步别忘了："
echo "  1) $APP_DIR/.env 里把 ALIPAY_NOTIFY_URL / ALIPAY_RETURN_URL 换成 https://$DOMAIN/..."
echo "  2) 把 COOKIE_SECURE=1 写入 .env（HTTPS 下会话 Cookie 需要 Secure）"
echo "  3) pm2 restart shangjia"
