#!/usr/bin/env bash
# Lấy engine từ kho riêng tư về packages/engine, đúng commit ghi trong engine.lock.
# Engine (chỉ số, dự đoán trận, mô phỏng, phép tính tài chính) là tài sản riêng nên không nằm trong kho công khai này.
# Cần biến ENGINE_TOKEN: một token chỉ có quyền ĐỌC nội dung kho engine. Không có token mà engine đã có sẵn thì bỏ qua.
# Ba tệp rules/league.ts, core/result.ts, core/slug.ts có sẵn trong kho này vì trình duyệt cần chúng.
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$(sed -n 's/^repo=//p' engine.lock)
commit=$(sed -n 's/^commit=//p' engine.lock)
# Trên máy phát triển: ENGINE_DIR trỏ tới thư mục engine/ của bản sao kho riêng tư thì chép từ đó, không cần token.
if [ -n "${ENGINE_DIR:-}" ]; then
  [ -f "$ENGINE_DIR/match/predict.ts" ] || { echo "Engine: $ENGINE_DIR không có match/predict.ts" >&2; exit 1; }
  mkdir -p packages/engine && cp -r "$ENGINE_DIR/." packages/engine/ && rm -f packages/engine/README.md
  echo "Engine: đã chép từ $ENGINE_DIR."; exit 0
fi
if [ -z "${ENGINE_TOKEN:-}" ]; then
  if [ -f packages/engine/match/predict.ts ]; then echo "Engine: dùng bản có sẵn trong thư mục (không có ENGINE_TOKEN)."; exit 0; fi
  echo "Engine: thiếu ENGINE_TOKEN và packages/engine chưa có engine. Xem CLAUDE.md, mục Engine riêng tư." >&2; exit 1
fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
curl -fsSL -H "Authorization: Bearer $ENGINE_TOKEN" -H "Accept: application/vnd.github+json" "https://api.github.com/repos/$repo/tarball/$commit" -o "$tmp/e.tgz"
tar -xzf "$tmp/e.tgz" -C "$tmp"
src=$(find "$tmp" -maxdepth 2 -type d -name engine | head -1)
[ -f "$src/match/predict.ts" ] || { echo "Engine: gói tải về không có engine/match/predict.ts" >&2; exit 1; }
mkdir -p packages/engine
cp -r "$src/." packages/engine/
rm -f packages/engine/README.md
echo "Engine: đã lấy từ kho riêng tư, commit ${commit:0:7}."
