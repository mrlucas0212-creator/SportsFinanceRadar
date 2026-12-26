# Sổ cái dự đoán · Prediction ledger

Tệp `du-doan.csv` ghi mọi dự đoán công khai Sports Finance Radar đã khoá trước giờ bóng lăn. Nhánh này chỉ được ghi thêm; lịch sử commit của GitHub cho biết mỗi dòng xuất hiện lúc nào.

`du-doan.csv` lists every public forecast Sports Finance Radar locked before kick-off. This branch is append-only; GitHub's commit history shows when each line first appeared.

## Tự kiểm · Verify it yourself

`content_hash` là SHA-256 của chuỗi sau, các phần nối bằng dấu `|` (ô trống thay bằng `-`):

`content_hash` is the SHA-256 of this string, joined with `|` (empty cells become `-`):

```
match_id|source|model_version_id|p_home|p_draw|p_away|kickoff_at|locked_at
```

```bash
printf '%s' '123|mystic|-|0.412000|0.270000|0.318000|2026-12-26T12:30:00.000000Z|2026-12-24T13:24:05.123456Z' | sha256sum
```

- `source`: `model` (mô hình số liệu · statistical model) hoặc `mystic` (bài đọc ngày · day reading).
- `p_home`, `p_draw`, `p_away`: xác suất chủ nhà thắng, hoà, khách thắng · probability of home win, draw, away win.
- Trận dời từ 24 giờ trở lên được khoá lại cho giờ mới: trận đó có hai dòng, dòng cũ không được chấm · A match moved by 24 hours or more is locked again for its new time: it has two lines, and the older one is not scored.
- Thời gian theo UTC · Times are UTC.

Không phải lời khuyên đặt cược · Not betting advice.
