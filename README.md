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

- `source`: `model` (Radar AI) hoặc `mystic` (bài đọc ngày · day reading).
- `p_home`, `p_draw`, `p_away`: xác suất chủ nhà thắng, hoà, khách thắng · probability of home win, draw, away win.
- Trận dời từ 24 giờ trở lên được khoá lại cho giờ mới: trận đó có hai dòng, dòng cũ không được chấm · A match moved by 24 hours or more is locked again for its new time: it has two lines, and the older one is not scored.
- Thời gian theo UTC · Times are UTC.

## Câu hỏi tài chính · Finance questions

Tệp `cau-hoi-tai-chinh.csv` ghi mọi xác suất của các câu hỏi như "EUR/USD ngày 29/01/2027 cao hơn mốc nào". `cau-hoi-tai-chinh.csv` lists every probability recorded for questions such as "Where will EUR/USD be on 29 January 2027?".

- `p_above`: xác suất cao hơn mốc `level` vào ngày chốt · probability of being above `level` on the closing day.
- `p_baseline`: con số của mốc so sánh. Chỉ lần khoá lúc mở câu hỏi mới có ô này, và chỉ lần đó được chấm · the baseline's number. Only the lock made when the question opened has it, and only that lock is scored.
- `data_period`: ngày của tỉ giá mới nhất lúc ghi · date of the latest rate when it was recorded.

Tệp `cau-hoi-fed.csv` ghi xác suất Fed giảm (`cut`), giữ (`hold`) hay tăng (`hike`) lãi suất ở từng cuộc họp định kỳ. Mỗi cuộc khoá một lần, `p_baseline` là mốc so sánh. `cau-hoi-fed.csv` lists the probability that the Fed cuts, holds or hikes at each scheduled meeting. Each meeting is locked once; `p_baseline` is the baseline.

Tệp `cau-hoi-lam-phat.csv` ghi xác suất lạm phát Mỹ của tháng được hỏi đạt từ `level` phần trăm trở lên (`p_at_least`). Mỗi tháng khoá một lần, trước giờ công bố. `cau-hoi-lam-phat.csv` lists the probability that US inflation for the month in question comes in at `level` percent or higher (`p_at_least`). Each month is locked once, before the release.

Không phải lời khuyên đặt cược hay đầu tư · Not betting or investment advice.
