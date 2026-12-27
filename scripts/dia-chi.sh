#!/usr/bin/env bash
# Chọn địa chỉ chính cho lượt đặt trang này, ghi SITE_URL và SITE_HOME vào $GITHUB_ENV.
#   WANT: biến SITE_URL của repo (tên miền riêng); trống thì dùng địa chỉ workers.dev.
# Tên miền chưa trỏ về trang: báo cảnh báo và giữ địa chỉ cũ. Đã từng chạy mà nay không trả lời: báo đỏ, không tự quay về địa chỉ cũ.
set -euo pipefail
old=${OLD:-https://lucas-sport.radarss.workers.dev} want=${WANT:-}; want=${want%/}
use() { echo "SITE_URL=$1" >> "$GITHUB_ENV"; echo "SITE_HOME=$2" >> "$GITHUB_ENV"; echo "Địa chỉ chính: $1"; }
ours() { curl -fsS --max-time 20 "$1/status.json" 2>/dev/null | grep -q '"built_at"'; }

if [ -z "$want" ] || [ "$want" = "$old" ]; then use "$old" ""; exit 0; fi
[[ $want =~ ^${SCHEME:-https}://[a-z0-9.:-]+$ ]] || { echo "::error::SITE_URL phải có dạng https://ten-mien.com, không kèm đường dẫn" >&2; exit 1; }
for i in 1 2 3; do if ours "$want"; then use "$want" "$want"; exit 0; fi; sleep "${WAIT:-10}"; done
if curl -sS -o /dev/null -w '%{redirect_url}' --max-time 20 "$old/" | grep -qF "$want/"; then
  echo "::error::$want không trả lời, trong khi địa chỉ cũ đang chuyển về đó. Kiểm tên miền ở Cloudflare." >&2; exit 1
fi
echo "::warning::$want chưa trỏ về trang này, nên lượt này vẫn dùng $old"
use "$old" ""
