#!/usr/bin/env bash
# 备份 data.json，校验 JSON 完整性后压缩，只保留最近 N 天。
# 建议由 systemd timer 每天 03:30 触发，也可手动执行。
set -euo pipefail

DATA_FILE="${DATA_FILE:-/opt/shangjia/data/app-data.json}"
DEST="${BACKUP_DIR:-/opt/backups/shangjia}"
KEEP_DAYS="${KEEP_DAYS:-7}"

if [ ! -f "$DATA_FILE" ]; then
  echo "数据文件不存在：$DATA_FILE" >&2
  exit 1
fi

mkdir -p "$DEST"
STAMP="$(date +%Y%m%d-%H%M%S)"
TMP="$DEST/.tmp-$STAMP.json"

cp -p "$DATA_FILE" "$TMP"

# 备份前先确认是合法 JSON，避免把损坏文件当成有效备份堆着。
if ! python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$TMP" 2>/dev/null; then
  echo "备份中止：$DATA_FILE 不是合法 JSON" >&2
  rm -f "$TMP"
  exit 2
fi

mv "$TMP" "$DEST/app-data-$STAMP.json"
gzip -f "$DEST/app-data-$STAMP.json"
chmod 600 "$DEST/app-data-$STAMP.json.gz"

find "$DEST" -name 'app-data-*.json.gz' -mtime +"$KEEP_DAYS" -delete

SIZE="$(du -h "$DEST/app-data-$STAMP.json.gz" | cut -f1)"
COUNT="$(find "$DEST" -name 'app-data-*.json.gz' | wc -l)"
echo "[$(date -Is)] 备份完成 $SIZE · 当前保留 $COUNT 份 · $DEST/app-data-$STAMP.json.gz"
