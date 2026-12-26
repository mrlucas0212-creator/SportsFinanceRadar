#!/usr/bin/env bash
# Khoá đọc của máy chủ web (migration 0056): suy ra từ khoá service nên không ai phải tạo, giữ hay thay. Không bao giờ in khoá ra.
#   truoc  trước khi dựng: suy ra khoá cho các bước sau; cơ sở dữ liệu đang giữ mã băm khác (khoá service vừa đổi) thì đăng ký lại
#   sau    sau khi trang mới đã chạy đúng: bật khoá nếu chưa bật, kiểm lại bằng trang thật, hỏng thì tự gỡ
# Cần SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY; `sau` cần thêm SITE_URL.
set -euo pipefail
: "${SUPABASE_URL:?}" "${SUPABASE_ANON_KEY:?}"
if [ -z "${SUPABASE_SERVICE_ROLE_KEY:-}" ]; then echo "Không có khoá service: bỏ qua khoá đọc."; exit 0; fi
rest="$SUPABASE_URL/rest/v1"
key=$(node -e 'process.stdout.write(require("node:crypto").createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY).update("radar-read-key-v1").digest("hex"))')
[ -z "${GITHUB_ACTIONS:-}" ] || echo "::add-mask::$key"
hash=$(printf %s "$key" | sha256sum | cut -d' ' -f1)

# Tiêu đề có khoá đi qua đầu vào chuẩn, không nằm trên dòng lệnh.
call() { curl -fsS --max-time 30 --retry 2 -H @- "$@"; }
rows() { printf 'apikey: %s\n%s' "$SUPABASE_ANON_KEY" "${1:+x-radar-key: $1}" | call "$rest/ratings?select=team_id&limit=1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).length))'; }
put() { printf 'apikey: %s\nAuthorization: Bearer %s\nContent-Type: application/json' "$SUPABASE_SERVICE_ROLE_KEY" "$SUPABASE_SERVICE_ROLE_KEY" | call -o /dev/null -X POST "$rest/rpc/set_web_key" -d "$1"; }

case "${1:-}" in
  truoc)
    if [ "$(rows "$key")" = 0 ]; then put "{\"p_hash\":\"$hash\"}"; [ "$(rows "$key")" != 0 ] || { echo "::error::Khoá đọc không mở được số của engine: dừng để không dựng trang trống" >&2; exit 1; }; echo "Đã đăng ký lại khoá đọc."; fi
    [ -z "${GITHUB_ENV:-}" ] || echo "RADAR_READ_KEY=$key" >> "$GITHUB_ENV"
    ;;
  sau)
    : "${SITE_URL:?}"
    if [ "$(rows "")" = 0 ]; then echo "Khoá đọc đang bật."; exit 0; fi
    # Trang gợi ý dữ kiện đọc số của engine ngay lúc được gọi: đếm dữ kiện trước và sau khi bật là biết máy chủ web có gửi đúng khoá không.
    facts() { curl -fsS --max-time 30 "$SITE_URL/goi-y-du-kien?match=$1&lang=vi" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log((JSON.parse(s).facts??[]).length))' || echo 0; }
    before=0
    for match in $(printf 'apikey: %s' "$SUPABASE_ANON_KEY" | call "$rest/predictions?select=match_id&source=eq.model&order=kickoff_at.desc&limit=6" | grep -oE '[0-9]+'); do before=$(facts "$match"); [ "$before" = 0 ] || break; done
    [ "$before" -gt 0 ] || { echo "Trang gợi ý chưa trả dữ kiện: để lần sau."; exit 0; }
    if ! put "{\"p_hash\":\"$hash\"}"; then echo "::notice::Cơ sở dữ liệu chưa có migration 0056: khoá đọc để lần sau."; exit 0; fi
    undo() { put '{"p_hash":null}'; echo "::error::Bật khoá đọc không đạt ($1): đã gỡ, trang chạy như cũ" >&2; exit 1; }
    [ "$(rows "")" = 0 ] || undo "không gửi khoá vẫn đọc được"
    [ "$(rows "$key")" != 0 ] || undo "đúng khoá mà không đọc được"
    sleep "${CHO_DEM:-75}" # lớp đệm giữ câu trả lời cũ một phút
    after=$(facts "$match"); [ "$after" -ge "$before" ] || undo "trang thật còn $after/$before dữ kiện"
    echo "Đã bật khoá đọc: trang thật vẫn đủ $after dữ kiện, người ngoài không còn tải được."
    ;;
  *) echo "Dùng: khoa-doc.sh truoc|sau" >&2; exit 2 ;;
esac
