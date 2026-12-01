#!/usr/bin/env bash
# 站点健康检查：nginx、Node 接口、公网入口各查一次。
# 连续 2 次失败才告警，避免网络抖动造成误报；恢复时补一条恢复通知。
set -uo pipefail

STATE_DIR="${STATE_DIR:-/var/lib/shangjia-health}"
STATE_FILE="$STATE_DIR/fails"
LOG="${LOG:-/var/log/shangjia-health.log}"
LOCAL_URL="${LOCAL_URL:-http://127.0.0.1/api/status}"
APP_URL="${APP_URL:-http://127.0.0.1:3001/api/status}"
PUBLIC_URL="${PUBLIC_URL:-}"
THRESHOLD="${THRESHOLD:-2}"

mkdir -p "$STATE_DIR"
touch "$LOG"

fails="$(cat "$STATE_FILE" 2>/dev/null || echo 0)"

notify() {
  local title="$1" body="$2"
  if [ -n "${ALERT_WEBHOOK:-}" ]; then
    curl -fsS -m 8 -X POST "$ALERT_WEBHOOK" \
      -H 'Content-Type: application/json' \
      -d "{\"msgtype\":\"text\",\"text\":{\"content\":\"[上架快写] $title：$body\"}}" >/dev/null 2>&1 && return 0
  fi
  if [ -n "${ALERT_EMAIL:-}" ] && command -v mail >/dev/null 2>&1; then
    echo "$body" | mail -s "[上架快写] $title" "$ALERT_EMAIL" && return 0
  fi
  echo "[$(date -Is)] ALERT $title: $body（未配置通知渠道，仅记录日志）" >> "$LOG"
}

ok=1
curl -fsS -m 8 -o /dev/null "$LOCAL_URL" || ok=0
systemctl is-active --quiet nginx || ok=0
curl -fsS -m 8 -o /dev/null "$APP_URL" || ok=0
# 隧道是可选的：装了才检查，避免没装的机器一直报错。
if systemctl list-unit-files cf-quick-tunnel.service >/dev/null 2>&1; then
  systemctl is-active --quiet cf-quick-tunnel || ok=0
fi
if [ -n "$PUBLIC_URL" ]; then
  curl -fsS -m 10 -o /dev/null "$PUBLIC_URL" || ok=0
fi

# 大模型余额不足时站点本身是 200，但所有生成都会失败，必须单独判定。
STATUS_JSON="$(curl -fsS -m 8 "$LOCAL_URL" 2>/dev/null || echo '')"
case "$STATUS_JSON" in
  *'"aiHealth":{"ok":false'*) ok=0 ;;
esac

if [ "$ok" -eq 1 ]; then
  if [ "$fails" -ge "$THRESHOLD" ]; then
    echo "[$(date -Is)] 已恢复（此前连续失败 $fails 次）" >> "$LOG"
    notify "已恢复" "站点恢复正常访问，此前连续失败 $fails 次。"
  fi
  echo 0 > "$STATE_FILE"
  exit 0
fi

fails=$((fails + 1))
echo "$fails" > "$STATE_FILE"
echo "[$(date -Is)] 检查失败（连续第 $fails 次）" >> "$LOG"

if [ "$fails" -eq "$THRESHOLD" ]; then
  notify "访问异常" "连续 $fails 次健康检查失败，请检查 nginx、Node 进程与云隧道。"
fi

exit 1
