# CLAUDE.md: sportlucas

Nền tảng thể thao và tài chính song ngữ VI/EN: tin bài, số liệu và dự đoán bằng mô hình. Next.js App Router, TypeScript strict, Tailwind CSS 4, Supabase.

## Bố cục

- `app/[locale]/`: trang `/vi`, `/en`; bài viết và chuyên mục hiện chỉ có `/vi`. `app/`: RSS, sitemap, robots
- `lib/i18n.ts`: ngôn ngữ, chữ giao diện, hreflang
- `packages/engine/core/`: phần chung của engine: kết quả có mã băm đầu vào, số ngẫu nhiên có hạt giống, phân phối tỉ số
- `packages/engine/index/`: Radar Index (sức mạnh đội kèm độ bất định) và đổi Index ra bàn thắng kỳ vọng; tham số do nơi gọi đưa vào
- `packages/engine/rules/`: luật giải và xếp hạng, đọc từ `seasons.rules`; `packages/engine/sim/`: mô phỏng mùa
- `packages/engine/finance/`: xác suất một chỉ số vượt ngưỡng; chỉ nói mức dao động, không đoán chiều
- `packages/mystic/fallback/`: thần số và can chi tự viết theo quy tắc phổ biến; chỉ tính, không diễn giải
- `packages/mystic/sports/`: Lá số fan và danh sách vận động viên (ngày sinh từ Wikidata, mỗi người một ngày duy nhất có nguồn). Trang ở `la-so-fan` và `fan-chart`, chữ ở `lib/fan-text.ts`; tính trong trình duyệt, ngày sinh không được rời máy người xem, không đưa vào URL, log hay bộ nhớ trình duyệt
- Trang giải và đội (`components/Football.tsx`, đọc DB ở `lib/football.ts`, phép tính ở `lib/football-view.ts`): chưa có dữ liệu thì nói chưa có, không có trận mẫu. Trang nào hiện số của football-data.org phải có câu ghi nguồn
- Trang trận ba lớp (`components/MatchPage.tsx`, phép tính ở `lib/match-view.ts`, chữ ở `lib/match-text.tsx`): Số liệu chỉ dùng trận đã xong trước giờ bóng lăn; Mô hình và Huyền học chỉ hiện bản đã khoá trong `predictions`, không tính lại ở web; sau trận chấm cả hai cạnh mốc tần suất. Không nhắc tỉ lệ cược hay nhà cái
- `packages/engine/match/`: Radar Index qua nhiều mùa và xác suất một trận. `packages/mystic/sports/match-reading.ts`: bài đọc ngày của trận, công thức đặt trước và không chỉnh theo kết quả
- `worker/jobs/predict-matches.ts`: khoá dự đoán của mô hình và bài đọc ngày khi còn 48 giờ tới giờ đá, chạy ngay sau việc nạp bóng đá. Tham số đọc từ `model_versions.params` (bản `primary`); chưa có thì chỉ khoá bài đọc ngày
- Độ khớp gần đây của mô hình trận: `modelHealth()` trong `lib/scoreboard-view.ts` (sáu tuần, so với mốc tần suất, chỉ báo khi lệch vượt 1,64 lần sai số chuẩn). `/status.json` có mục `model`; `watch()` trong `lib/status.ts` đổi nó thành cảnh báo, việc kiểm trang thật in ra mà không làm đỏ lượt chạy
- Khoá dự đoán: một lần cho mỗi giờ bóng lăn. Trận xê dịch dưới 24 giờ thì bản cũ còn hiệu lực và vẫn được chấm; dời từ 24 giờ thì khoá lại, bản cũ ở nguyên trong bảng và sổ cái nhưng không chấm. Luật ở `lock_in_force()` (0048) và `lib/lock-in-force.ts`; chỗ nào đọc `predictions` để hiện dự đoán của trận phải bỏ bản hết hiệu lực
- Đa môn (0071): `sport_leagues`, `sport_teams`, `sport_games`, `sport_predictions` (chỉ thêm), `sport_power`; nạp bằng `npm run ingest:sports` mỗi nửa giờ (`worker/jobs/ingest-sports.ts`, đọc nguồn ở `worker/ingest/highlightly/sports.ts`). Giải có xác suất Radar AI là giải có trong `packages/engine/match/margin-leagues.ts` (kho riêng tư), đã qua kiểm lại; đừng hiện xác suất cho giải khác. Nạp đủ chín môn; loạt luân lưu và hiệp phụ mà nguồn chỉ cộng vào tỉ số cuối thì thành một cột riêng (`note.so` là luân lưu). Thêm giải: thêm dòng vào `sport_leagues` bằng migration mới. Tổng lượt gọi mỗi ngày dùng chung 7.500 với Worker tỉ số
- Tỉ số đang đá: trang vẫn dựng sẵn, chỉ ô tỉ số hỏi `/truc-tiep.json` mỗi 30 giây (`POLL_MS`) khi có trận trong giờ và thẻ đang mở (`lib/live.ts`, `components/Live.tsx`). Ô tỉ số mới thì bọc bằng `LiveScore`, đừng viết vòng hỏi riêng
- Dòng thời gian của trận (`lib/timeline.ts`, `components/Timeline.tsx`): dựng từ `match_moments` (0067), trigger tự ghi mỗi lần tỉ số hay trạng thái đổi. `at` là lúc trang ghi nhận, nguồn có độ trễ: không viết thành phút thi đấu. Trận không theo dõi được lúc đang đá thì không hiện. Mốc mới đi cùng `/truc-tiep.json`, không thêm vòng hỏi
- Hỏi tỉ số mỗi phút: `worker/live/` là Worker Cloudflare riêng (`wrangler.live.json`, đặt tay bằng việc "Đặt Worker tỉ số"). Nó không cầm khoá service, chỉ cầm khoá hẹp `LIVE_KEY` gọi `live_update()` (0049): chỉ đổi trạng thái và tỉ số của trận đang trong giờ. Đừng thêm quyền cho khoá này; việc gì cần nhiều hơn thì để cho lượt nạp mỗi giờ. Gói miễn phí cho 10 ms CPU mỗi lượt nên không nhập thư viện nặng
- Nhận định trước trận (`lib/match-preview.ts`): tự ghép từ số trên trang cho trận còn dưới 72 giờ, không AI, không ý kiến; thiếu dữ kiện thì bỏ câu
- Mô hình chạy bóng: phiên bản có `model_versions.status = 'shadow'` được `predict-matches.ts` khoá dự đoán trên cùng trận với bản chính (chỉ giải quốc nội). RLS giấu với người đọc; sổ cái và thẻ ảnh chỉ lấy bản chính. View `shadow_comparison` (0040, chỉ worker đọc) so ghép cặp; việc nạp in kết quả vào nhật ký. Mọi chỗ mới đọc `predictions` bằng khoá service phải lọc theo trạng thái mô hình
- Kiểm chất lượng dữ liệu trận: `lib/data-checks.ts` (hàm thuần; thêm phép kiểm mới ở đây, chỉ bắt điều chắc chắn sai hoặc rất bất thường, và chạy thử trên dữ liệu thật để không báo nhầm). Worker gọi sau mỗi lượt nạp (`worker/jobs/check-data.ts`) và ghi sổ `data_issues`; trang công bố tình trạng hiện tại ở `/status.json` (`checks`), lỗi `error` làm việc "Kiểm trang thật" báo đỏ. Trigger trên `matches` ghi `match_revisions` mỗi lần nguồn sửa một trận đã có kết quả hoặc dời giờ trận đã khoá dự đoán (0041)
- Dữ kiện của đội trước một thời điểm: `lib/team-features.ts` là nơi duy nhất tính (sổ đăng ký `FEATURES` có nhãn hai ngữ, cỡ mẫu tối thiểu, chiều tốt xấu). Chỉ dùng trận đã xong trước mốc; bài thử chống rò rỉ phải còn. Con số mới cho bài viết, trang trận hay mô hình thì thêm vào đây, đừng tính riêng ở nơi dùng Dữ kiện cần nhìn cả giải (Radar Index trước trận, vị trí trên bảng) đi qua `leagueFeaturesBefore`; bảng so sánh hai đội ở trang trận (`lib/match-compare.ts`) đọc từ cùng bộ này, không tự đếm lại.
- Kho tri thức (0042): `kb_sources`, `kb_entries`, hàm `search_kb` (tìm không dấu, không cần tiện ích ngoài). Mục là ghi chú tự viết kèm nơi dẫn, tối đa 1.500 ký tự, không chép câu chữ của sách; không xoá mà chuyển `deprecated`; người đọc chỉ thấy mục `published` và `public`. 0043: `suggest_kb` gợi ý theo thẻ (CMS gọi tự động với chủ đề từ `FEATURE_TOPICS` trong `lib/team-features.ts`; thẻ mới của kho phải khớp bảng đó mới được gợi ý; bài tài chính không gắn trận hay đội thì lấy chủ đề từ tiêu đề và tóm tắt qua `financeTopics` trong `lib/kb-view.ts`; bài gắn trận luôn có mục điều lệ xếp hạng của giải ở đầu, tìm theo thẻ là tên giải tiếng Việt, các mục này sinh từ `seasons.rules` bằng một script ở kho riêng tư). Màn hình "Kho tri thức" trong CMS (`components/admin/KbQueue.tsx`) liệt kê mọi mục theo trạng thái, xếp theo nguồn, để duyệt và đăng hàng loạt; nó cũng nêu chủ đề gợi ý chưa có mục nào (`kbGaps`) và không cho đăng mục từ nguồn phi thương mại (`internalOnly`). Trang giải và trang trận dựng sẵn, nên mục vừa đăng hiện ở đó sau lần đặt trang kế tiếp (tự chạy sau mỗi lượt nạp bóng đá, 1 tới 3 giờ một lần). Mục tự đo của SFR và mục gắn thẻ "nội bộ" không đăng công khai. Mục tiếng Anh mang thẻ tiếng Anh vì thẻ hiện ra cho người đọc; `TOPIC_EN` và `topicIn` trong `lib/kb-view.ts` đổi chủ đề sang thẻ của ngôn ngữ cần tìm, nên thêm thẻ mới thì thêm cả cặp vào bảng đó, `kb_review` cho chủ dự án và biên tập viên duyệt hoặc đánh dấu lỗi thời. 0044: thêm `publish`/`unpublish`; mục đã đăng hiện ở `/vi/kien-thuc` và `/en/knowledge` (`components/Knowledge.tsx`, `lib/kb.ts` nhớ một phút) và vào ô tìm kiếm; không nhảy từ nháp ra công khai. Nội dung nạp bằng SQL từ repo riêng tư. Trang môn và trang giải ở mục Thể thao có khối "Luật và thể thức" (`sportReading`): lấy mục có thẻ là tên môn; trang giải đưa mục mang tên giải lên trước và bỏ mục mang tên giải khác, trang môn đưa luật chung lên trước, bài nhập môn trong `STARTERS` đứng đầu nhóm đó; chưa đăng mục nào thì khối không hiện
- `worker/jobs/resolve-questions.ts`: khi phần giải liên quan đã đá xong và qua hai ngày, đóng câu hỏi cả mùa bằng bảng xếp hạng cuối qua `resolve_season_questions()` (migration 0039). Đội bằng nhau ở mọi tiêu chí vắt qua ranh giới suất thì không đoán, chỉ cảnh báo. Kết quả đã ghi không sửa được qua API; điểm đọc ở view `question_scores` (cột `recomputed` tách lần tính lại sau)
- `worker/jobs/forecast-season.ts`: mô phỏng phần còn lại của mùa mỗi khi có kết quả mới, ghi qua `record_season_forecast()`; luật giải đọc từ `seasons.rules` và phải có nguồn. Trang giải chỉ hiện lần mô phỏng mới nhất
- `lib/method-text.ts` + `components/MethodPage.tsx`: trang "Cách tính" (`/vi/cach-tinh`, `/en/how-it-works`). Đổi cách tính ở engine thì sửa lời giải thích ở đây trong cùng PR; không nêu tham số mô hình
- Biểu đồ xác suất theo thời gian (`components/RaceChart.tsx`, `buildRace`): tối đa năm đội, màu lấy từ `SERIES_COLORS` (đã kiểm cho người mù màu), không dùng màu áo. Điểm "tính lại sau" (`FORECAST_BACKFILL=true`, 0009) phải luôn được ghi chú dưới biểu đồ
- Nơi đặt trang: Cloudflare Workers qua `@opennextjs/cloudflare` (`open-next.config.ts`, `wrangler.json`, workflow `dat-trang.yml`). Trang dựng sẵn nằm trong tệp tĩnh của Worker, chỉ đọc; trang không tự làm mới mà được dựng và triển khai lại khi gộp vào `main` và sau mỗi lần nạp dữ liệu. Không dùng KV, R2, Durable Objects hay dịch vụ nào có thể tính tiền: thêm một dịch vụ như vậy phải hỏi anh Lucas trước.
- Số sống của bài giải thích (`lib/live-facts.ts` hàm thuần, `lib/live-source.ts` đọc số): dòng dữ kiện mang `live.ref` (`indicator:…`, `team:…:points`, `radar:…`), lúc mở bài trang thay giá trị bằng số mới nhất kèm ngày; không đọc được thì hiện số và ngày đã lưu. Chỉ loại `explainer`: nhận định, bài sau trận và bài tài chính giữ số lúc viết. Bộ kiểm chặn số sống gõ tay ở ngoài `{{Nhãn}}`; thêm dạng mã mới thì thêm vào `readRef` và bài thử
- Kiểm bài đang đăng: `lib/audit-source.ts` chạy khi dựng trang (sau mỗi lượt nạp), công bố ở `/kiem-bai.json`; bàn làm việc của CMS và việc kiểm trang sau triển khai đọc tệp này. `lib/fact-read.ts` đọc hiểu nhãn dữ kiện tự đặt; thêm nhãn mới thì thêm luật ở đây kèm bài thử, không chắc thì trả null, không đoán. Thời điểm được nhận của từng loại bài ở `lib/article-audit.ts`. Số của trang cho bài viết chỉ lấy qua `lib/fact-source.ts`, để gợi ý và lượt kiểm không lệch nhau.
- Bài máy soạn: tệp JSON ở nhánh `bai-cho` (hình dạng `Incoming` trong `lib/machine-article.ts`), mỗi trận mỗi ngôn ngữ một tệp. Lượt nạp chạy `npm run articles -- import` với mã của nhánh chính: tệp chỉ là dữ liệu, phải qua `gate()` (mọi dòng dữ kiện khớp số trên trang, không lớp huyền học, còn ít nhất 6 giờ tới trận, đạt điểm chuẩn từ 80) rồi lên web ngay qua hàm `article_machine_submit` (0050, 0051), không có người duyệt: cổng là lớp bảo vệ duy nhất, đừng nới. Trận đã có bài nhận định cùng ngôn ngữ, ở trạng thái nào kể cả đã gỡ, thì lượt nhập bỏ qua trước cổng và không cảnh báo: đẩy tệp sửa lên `bai-cho` không đổi được bài đã có. Rút, sửa và đăng lại bài ở trang quản trị. Trước khi nộp tệp, chạy `npm run articles -- check <tệp>`; xem trận nào cần bài bằng `npm run articles -- queue`. Tiếng Anh viết riêng, không dịch từ tiếng Việt. Trang bài nhận định tự ghi số liệu tính đến lúc nào (`figuresAsOf` trong `lib/article-view.ts`); đừng sửa số trong bài chỉ vì bảng xếp hạng đã chạy tiếp.
- Luật câu chữ của bài máy soạn (`lib/machine-words.ts`, chung cho nhận định, bài sau trận, bài tài chính): hạng viết ngược chiều (bảng đếm từ đội tốt nhất, nên tỉ lệ không ghi bàn hạng 19 không phải "cao thứ 19"), câu "trang chưa có…" sẽ sai khi trang có thêm số, và câu không nêu số đã lặp nguyên văn ở ba bài đang đăng. Trang bài đã tự in lời miễn trừ, nên bài không cần câu kết mẫu. Thấy kiểu sai mới trong bài thật thì thêm luật ở đây kèm bài thử dựng lại câu sai đó.
- Bài sau trận do máy soạn: tệp JSON ở nhánh `bai-sau-tran` (`Incoming` có `"kind": "recap"`), xem trận đáng viết bằng `npm run articles -- queue-recap` (cùng `recapIdeas` với bàn làm việc: trận đã đăng nhận định, rồi kết quả Radar AI cho từ 20% trở xuống; tối đa sáu trận). Đi cùng cổng `gate()`, số lấy từ gói `&after=1`, đăng qua `article_machine_recap_submit` (0065): trận đã xong, trong bốn ngày, có dự đoán khoá, mỗi trận mỗi ngôn ngữ một bài, bài đã gỡ không tự lên lại. Nguồn dữ liệu không có diễn biến trận nên cổng chặn các từ như thẻ đỏ, phạt đền, hiệp hai (`UNSEEN`); đừng nới nếu chưa có nguồn.
- Bài nhận định tài chính: tệp JSON ở thư mục `bai-tai-chinh` (hình dạng `IncomingFinance`), đi qua PR. `facts` chỉ là mã có ghim ngày (các dạng ở đầu `lib/finance-facts.ts`), máy tự điền số từ chuỗi chỉ số và sổ cái công khai nên không gõ số tay được; `gateFinance()` soát mọi con số trong câu chữ, độ mới của số và nguồn phải dẫn. Lượt nạp số tài chính chạy `npm run articles -- import-finance bai-tai-chinh`, bài chưa có thì lên web qua `article_machine_finance_submit` (0059); mỗi `topic` mỗi ngôn ngữ đăng một lần, bài đã rút không tự lên lại. Kiểm trước bằng `npm run articles -- check-finance <tệp>`. Cổng không hiểu ý: các từ "tăng", "cao hơn", "vì" người viết phải tự soát. Sau khi đăng, `/kiem-bai.json` đối chiếu lại từng dòng (`financeStates()`): đọc ngược nhãn về mã rồi tính lại từ nguồn, nên nguồn sửa số của đúng kỳ đã ghim thì bàn làm việc báo; `lib/finance-source.ts` đọc lùi tới kỳ sớm nhất các bài nhắc tới. Đổi chữ của nhãn trong `TEXT` hay tên chỉ số thì dòng của bài cũ chuyển sang "tự đối chiếu", không báo sai. Cùng tệp ghi `events` (`financeEvents()`): giờ của các sự kiện bài nói là sắp tới; bàn làm việc nhắc khi giờ đó đã qua mà bài chưa sửa lại (`updated_at` còn trước sự kiện).
- Trang dựng sẵn được phát như tệp tĩnh: `npm run static:pages` (chạy trong `dat-trang.yml`, sau `opennextjs-cloudflare build`) chép HTML vào thư mục tệp tĩnh, nên lượt xem không tính vào hạn của Worker và vẫn mở được khi hết hạn; tiêu đề `x-dem: TINH`. Các trang này không qua `edge/index.js`: tiêu đề bảo mật đặt ở `public/_headers`, về tên miền chính bằng `homeScript()`, tham số trên đường dẫn chỉ trình duyệt đọc được. Trang phải đổi ngoài lượt triển khai thì khai ở `EDITORIAL`, nó sẽ ở lại Worker.
- Lớp đệm, cho các trang còn lại: cổng vào của Worker là `edge/index.js`, gọi `lib/edge-cache.ts` (Cache API, miễn phí) trước Next.js. Trang số liệu giữ một giờ, bài viết và kho tri thức một phút, trang quản trị và API không giữ; mỗi bản triển khai có kho riêng; tiêu đề `x-dem` cho biết HIT, MISS hay STALE. Thêm đường dẫn mới có nội dung do ban biên tập đăng thì thêm vào `EDITORIAL`.
- Hạn miễn phí của Workers: 100.000 lượt chạy mỗi ngày, 50 lượt hỏi ra ngoài mỗi yêu cầu. Vì vậy: dùng `@/components/Link` (thẻ `<a>` thường, trình duyệt tự tải trước theo `PREFETCH_RULES`), không dùng `next/link` (mỗi lần chuyển trang gọi Worker vài lượt); trang dựng theo lượt xem không gọi `getLeagues()` (36 lượt hỏi), dùng `getLeagueOfMatch`, `getLeagueOfTeam`.
- Trên Workers, một lượt xem không được chờ kết nối của lượt xem khác: nhớ dữ liệu giữa các lượt bằng `remember` (giữ giá trị đã xong), không giữ `Promise` trong biến toàn cục.
- Người chưa đủ 18 tuổi: chỉ hiện tuổi, không ngày sinh, không lớp huyền học (`find()` trong `components/Athletes.tsx`). Giữ luật này ở mọi nơi dùng ngày sinh
- Trang vận động viên ở `van-dong-vien` và `athletes` (`components/Athletes.tsx`, chữ ở `lib/athlete-text.ts`): lớp Số liệu và lớp Huyền học luôn tách nhãn; huyền học chỉ nói tập quán, không mô tả con người thật và không đoán phong độ
- `worker/ingest/`: kiểu chuẩn hoá, giới hạn tốc độ, bộ chuyển đổi API-Football. Mọi lời gọi tới nhà cung cấp, kể cả gọi thử, phải đi qua bộ giới hạn; không gọi bằng `curl`
- `worker/ingest/football-data-org/`: lịch, kết quả và đội hình kèm ngày sinh của 12 giải (gói miễn phí). Bắt buộc ghi nguồn; huy hiệu đội: anh Lucas đã xin phép (24/12/2026), chỉ trỏ tới ảnh trên `crests.football-data.org` qua `components/Crest.tsx`, không sao ảnh về kho hay máy chủ; chưa được duyệt hiển thị thì chỉ nạp, không hiện
- `worker/ingest/official/`: nguồn tài chính chính thức, đọc không cần khoá (ECB, Fed New York, BLS, World Bank)
- `worker/jobs/`: việc chạy theo lịch. `npm run ingest:finance` nạp số tài chính, GitHub Actions gọi mỗi ngày (`nap-so-tai-chinh.yml`), khoá nằm trong secrets của repo
- `npm run ingest:football` nạp lịch, kết quả (mỗi 3 giờ) và đội hình (mỗi ngày) qua `nap-bong-da.yml`; cần secret `FOOTBALL_DATA_ORG_KEY`. Đội và cầu thủ mới chỉ được tạo bởi nguồn ưu tiên số một của giải (`ingest_squad()`)
- `npm run check:build` (sau `npm run build`): ngân sách dung lượng và liên kết gãy của mọi trang dựng sẵn (`lib/built-pages.ts`). CI chặn khi vượt; lúc đặt trang với số liệu thật thì chỉ cảnh báo. Thêm mục có trang dựng theo lượt xem thì thêm vào `ON_DEMAND`. Vượt ngân sách thì tìm phần thừa trước, đừng nâng số cho qua. Bảng nhiều dòng thì viết ở phần giao diện (`components/LeagueTables.tsx`, `IndexTable.tsx`) và chỉ đưa số liệu gọn cùng chữ đã chọn sẵn vào; viết ở máy chủ thì trang nặng gấp hai lần rưỡi
- `npm run check:db`: kiểm Supabase đã chạy đủ migration và khoá quyền đúng chưa, chỉ dùng khoá công khai; thêm migration thì thêm dòng kiểm
- `lib/article-check.ts`: bộ kiểm bài (hàm thuần, dùng chung cho trang quản trị `/vi/quan-tri` và worker). Trang quản trị gọi qua `lib/admin/article.ts`; quyền ghi do các hàm trong migration 0036 ép. Bài nào cũng phải qua trước khi tới người duyệt; sửa luật thì thêm test có lỗi cài sẵn
- `app/[locale]/tai-chinh` và `app/[locale]/finance`: trang chỉ số, mỗi ngôn ngữ một đường dẫn, chung `components/Finance.tsx`
- `lib/posts.ts`, `lib/indicators.ts`: nơi duy nhất đọc Supabase (qua `lib/db.ts`); thiếu env thì trả dữ liệu mẫu có nhãn. `lib/indicator-view.ts`: phép tính và cách viết số, có test
- `app/manifest.ts` + `public/icons/`: cho phép thêm trang vào màn hình chính. Không có service worker: không lưu ngoại tuyến, không thông báo
- `lib/text.ts`: xử lý chữ thuần, có test
- Tên gọi khác của đội và giải (`lib/aliases.ts`): biệt danh, tên tắt ("MU", "Quỷ đỏ", "Cúp C1"), soạn tay. Dùng cho ô tìm kiếm, dòng "Còn gọi là" ở trang đội (kèm `alternateName` trong JSON-LD) và ô chọn trang của trình soạn. Cổng bài máy soạn cố ý không đọc bảng này. Đội mới lên hạng thì thêm vào đây
- Trang Tin tức (`/vi/tin-tuc`, `/en/news`; đường dẫn cũ `bai-viet`, `articles` chuyển hướng): `components/News.tsx` vẽ thẻ, `lib/news-view.ts` xếp nhóm và lọc (hàm thuần), `lib/match-faces.ts` đọc đúng những trận có bài. Trang tin và trang bài dựng theo từng lượt xem nên không gọi `getLeagues()` ở đó. Trang trận chỉ dẫn tới bài, không chứa bài
- Trang quản trị luôn nói rõ người đọc đã thấy bài chưa (`visibility()` trong `lib/admin/article.ts`); thêm trạng thái thì thêm câu
- Sửa bài đang đăng (0046): không gỡ bài. `article_edit_save` giữ bản sửa trong `article_edits`, người đọc vẫn thấy bản cũ tới khi `article_edit_apply` đưa lên với một trong ba loại: `typo` (giữ ngày cập nhật), `update`, `correction` (lời đính chính hiện công khai ở bài). Bài nhận định sau giờ bóng lăn: không đăng mới được, sửa gì cũng phải là đính chính. Đổi đường dẫn thì địa chỉ cũ tự chuyển hướng 308 (`article_slugs`). Lưu kèm `base_revision`: có người lưu trước thì CSDL trả PT409; đừng dùng mã 40001, PostgREST sẽ chạy lại giao dịch mãi
- Hẹn giờ là `published_at` ở tương lai, RLS tự mở bài khi tới giờ, không cần tác vụ nền. Bài từng đăng giữ ngày đăng gốc nên chỉ đăng lại ngay, không hẹn được
- Màn hình đầu của trang quản trị là bàn làm việc: `lib/admin/desk.ts` (hàm thuần) xếp việc cần làm, trận đáng viết và báo trùng ý. Thêm loại việc thì thêm ở đó kèm test. Bảng dữ kiện được đối chiếu với số đang có trên trang (`factStates`): khớp, lệch, hay tự nhập
- Xem trước (`components/admin/preview-action.tsx`) vẽ bằng đúng `ArticleView` của trang bài và tự kiểm phiên đăng nhập. Hàm này phải đi từ `quan-tri/page.tsx` xuống `Admin` qua prop: gọi thẳng từ thành phần phía trình duyệt thì gói thiếu các thành phần của trang bài và xem trước hỏng
- Trận vừa xong (`recapIdeas`, `seedRecap` trong `lib/admin/desk.ts`): nhắc viết bài sau trận trong ba ngày, trận đã đăng nhận định đứng đầu, trận không có nhận định chỉ hiện khi kết quả bất ngờ. Trúng hay trượt đều nhắc như nhau. Số của bài `recap` lấy từ `/goi-y-du-kien?match=…&after=1`, tính tới đúng giờ đá của trận đó nên mở lại lúc nào cũng ra cùng số
- Bố cục trang quản trị: `.admin-root` trong `app/globals.css` ẩn điều hướng của người đọc. Màn soạn có hai cột, điểm và bộ kiểm nằm cột phải và đi theo khi cuộn. Mỗi lời nhắc bấm vào là tới đúng ô: thêm mục chấm hay ô mới thì khai ở `lib/admin/go-to.ts` và gắn `data-o`, test bắt chỗ thiếu
- Điểm chuẩn của bài (`lib/admin/score.ts`): SEO 40%, AEO/GEO 40%, tin cậy 20%; mỗi mục có trọng số và lời chỉ cách sửa, còn lỗi chặn thì điểm dừng ở 40. Điểm đo bài đúng chuẩn chưa, không đo việc Google lập chỉ mục, và không chặn đăng. Màn soạn và danh sách bài đều gọi `scoreFor` nên một bài chỉ có một điểm. Thêm hay đổi mục chấm: kèm test, và chạy thử trên bài thật để bắt chỗ chấm oan. `body.focus` là câu tìm kiếm chính, không hiện cho người đọc
- Trang Dự báo (`/vi/du-bao`, `/en/forecasts`; `components/Questions.tsx`, `lib/questions.ts`, phép tính ở `lib/question-view.ts`): mỗi dòng của bảng `questions` là một trang, số lấy từ lần mô phỏng mùa mới nhất và lần cách đó khoảng 7 ngày. Thay đổi dưới 3 điểm phần trăm không gọi là thay đổi; nhãn ghi đúng số ngày thật; mũi tên không tô màu tốt xấu. Phần "trong khoảng đó" chỉ thuật lại trận đã đá, không viết thành nguyên nhân
- Bài gắn trận (`components/ArticleMatch.tsx`): ảnh bìa là bản đồ tỉ số (`gridCard`; chưa vẽ được thì dùng thẻ trận), còn thẻ chia sẻ của trận là `og:image` và `image` trong JSON-LD, kèm khối số liệu lấy từ bản dự đoán đã khoá. Không dùng ảnh chụp lấy trên mạng
- Câu hỏi cuộc họp Fed (0055): `worker/jobs/fed-questions.ts` chạy sau lượt nạp số tài chính. Lịch họp và mức mục tiêu ở bảng `fed_meetings` (người đọc không thấy); kết quả đọc từ chuỗi ẩn `effr-target` (`indicators.listed = false`: dùng để chốt, không thành trang). Khoá một lần cho mỗi cuộc họp, không cập nhật. Trang (`components/FedMeeting.tsx`, `lib/fed-view.ts`) luôn đặt tần suất quá khứ cạnh con số, ở thẻ cũng như ở khối, và luôn nói giới hạn; không viết là hơn thị trường. Lịch còn dưới ba cuộc thì worker nhắc: thêm dòng vào `fed_meetings` từ trang lịch của Fed, ngày ghi là ngày cuối của cuộc họp, bỏ các cuộc không ra quyết định
- `supabase/migrations/`: mỗi `NNNN_ten.sql` có `NNNN_ten.down.sql`, kiểm bằng `supabase/tests/run.sh`, cả trên bảng trống lẫn trên dữ liệu các bài thử để lại (bài thử vì vậy phải kết thúc bằng một dòng `rollback;`)
- Trận đã `finished` không quay lại `scheduled`/`live`/`halftime` (trigger `matches_keep_result`, 0061), trừ khi đá lại với giờ mới ở tương lai; lần bị từ chối ghi vào `match_revisions` loại `refused`. Biểu đồ xác suất cả mùa đọc qua hàm `season_trend()` (mỗi đội mỗi ngày một điểm). `/status.json` báo đỏ khi trận của giải có Radar AI còn dưới 48 giờ mà chưa có dự đoán khoá, và khi dự báo cả mùa của một giải cũ hơn trận đã xong gần nhất quá 12 giờ
- Điểm chấm dự đoán: đọc `prediction_scores_current` (bản chấm mới nhất của mỗi dự đoán), không cộng thẳng `prediction_scores`. Nguồn sửa tỉ số sau lúc chấm thì `score_predictions()` thêm bản chấm mới (`revision` tăng), bản cũ giữ nguyên (0063)
- Số migration không được trùng (`supabase/tests/run.sh` dừng nếu trùng). Hai phiên cùng làm nên trước khi mở PR có migration: `git fetch origin main` rồi xem số lớn nhất trên `origin/main`; trùng thì đổi tệp của mình sang số kế tiếp
- Không nhờ anh Lucas dán SQL nữa (từ 27/12/2026). Migration vào `main` rồi thì việc "Tự cập nhật cơ sở dữ liệu" ở kho riêng tư tự sao lưu, chạy thử trên bản sao và chạy thật, ba giờ một lần. Vì vậy mã web phải chạy được cả khi migration chưa vào; không sửa migration đã vào `main`; tệp có lệnh xoá bảng, cột hay dòng dữ liệu thì máy dừng chờ anh duyệt

## Sổ cái và điểm chấm

- `worker/jobs/ledger.ts` dựng sổ cái dự đoán; workflow `nap-bong-da.yml` ghi nó vào nhánh `so-cai` (chỉ nối thêm). Công thức mã băm ở đây phải khớp hàm `lock_prediction()` trong migration 0003; đổi một bên thì đổi cả hai.
- Dự đoán của mô hình chưa công khai (`shadow`) không vào sổ cái.
- `score_predictions()` (migration 0010, sửa ở 0027) chấm dự đoán khi trận kết thúc, theo tỉ số sau 90 phút (`matches.extra.score_90`) vì dự đoán thắng–hoà–thua là cho 90 phút; `prediction_score_totals` là bảng cộng dồn theo nguồn.

## Độ quan trọng của trận

- `simulateSeasonStakes` (engine) đếm riêng theo kết quả của các trận sắp đá trong cùng lần mô phỏng mùa; việc dự báo mùa ghi vào `match_stakes` (migration 0011) cho các trận trong mười ngày tới.
- `lib/stakes-view.ts` đổi thành câu chữ; bỏ nhánh dưới 300 lần mô phỏng và chênh lệch dưới 3 điểm phần trăm.
- Con số là xác suất có điều kiện (gồm cả tín hiệu về sức mạnh đội), không phải riêng tác động của ba điểm; lời chú thích trên trang phải giữ ý này.

## Tóm tắt trận

- `lib/match-story.ts` ghép đoạn tóm tắt trang trận từ khuôn câu, chỉ điền số đã có trên trang (vị trí, phong độ, dự đoán đã khoá, độ quan trọng; sau trận: kết quả và mô hình đã nói gì). Không AI. Thiếu dữ kiện thì bỏ câu; không thêm nhận xét hay tính từ đánh giá.

## Tóm tắt mô phỏng và lịch sử Radar Index

- Mỗi lần mô phỏng mùa ghi thêm `simulation_summaries` (migration 0013): phân bố thứ hạng từng đội và số điểm ở từng thứ hạng. Thiếu bảng thì chỉ cảnh báo; có bảng sau thì lần chạy kế bù lại bằng đúng hạt giống cũ.
- Radar Index từng đội ghi vào `ratings` (bảng có từ 0003) cùng mốc với lần mô phỏng; chạy `FORECAST_BACKFILL=true` để bù các mốc hằng tuần.
- Trang: `lib/summary-view.ts` (mốc điểm, khoảng thứ hạng, ai lên ai xuống) và `components/Outlook.tsx`. Mốc điểm là số điểm của đội đứng ở vị trí đó, không viết thành "cần X điểm để trụ hạng".
- Trong khung cuộn ngang không dùng `sr-only` (thoát khỏi khung, làm tràn trang trên điện thoại); dùng `aria-label`.

## Bảng điểm và xác suất tính lại

- `match_expectations` (migration 0014): xác suất trước trận tính lại sau cho trận đã đá, đi từng ngày (`worker/jobs/expectations.ts`). KHÔNG phải dự đoán đã khoá: không vào sổ cái, không cộng vào `prediction_score_totals`, và trang phải luôn nói rõ điều đó.
- Trang Bảng điểm (`components/Scoreboard.tsx`, `lib/scoreboard-view.ts`): bảng chính thức chỉ gồm dự đoán đã khoá; phần kiểm lại, hiệu chuẩn, kết quả bất ngờ và điểm kỳ vọng dùng xác suất tính lại.
- Mô hình và huyền học luôn chấm riêng, cùng thước đo. Không gộp, không "tối ưu" huyền học theo kết quả.

## Nhiều giải bóng đá

- Thêm một giải cần ba chỗ: `LEAGUES` trong `lib/leagues.ts` (web), `COMPETITIONS` trong `worker/jobs/ingest-football.ts` (nạp), và một migration khai báo giải, mùa, mã mùa của nguồn. Giải chưa có trong cơ sở dữ liệu thì worker bỏ qua và trang không hiện giải đó.
- Giải chỉ số liệu (`ingest_only: true` trong `COMPETITIONS`): chỉ nạp lịch, kết quả, đội hình; không khoá dự đoán, không mô phỏng. Champions League (0028) không có trong `LEAGUES` và có trang riêng. Championship, Eredivisie, Primeira Liga, Brasileirão (0035) có trong `LEAGUES` với `model: false`: trang giải, đội, trận chỉ có lớp Số liệu, không lên thanh điều hướng chính (`isFeatured`), và trang trận nói thẳng là giải chưa có dự đoán. Muốn bật mô hình cho nó phải kiểm mô hình trên trận giữa các đội khác giải trước.
- Cúp liên giải (`shared_with` trong `COMPETITIONS`): mô hình trận dùng `rateTogether`, một bảng Radar Index chung cho các giải quốc nội và cúp, mọi đội bắt đầu ở `mean`. Chỉ khoá dự đoán của mô hình (không có bài đọc ngày), và chỉ khi `model_versions.backtest.cup` của bản chính có số kiểm lại; trang cúp cũng chỉ hiện dự đoán khi có khoá đó. Số kiểm lại nằm ở kho riêng. Ngoại lệ về mô phỏng: vòng phân hạng của cúp được mô phỏng khi `rules.slots` có suất (migration 0033: `top8`, `top24`), chỉ trên các trận có `round` là số, bằng Index chung; không ghi vào `ratings`, không tính độ quan trọng, không tính lại lịch sử.
- Radar Index châu Âu (`/lucas-index`, migration 0032): worker chụp Index chung mỗi ngày một lần vào `shared_ratings` (chỉ-thêm) qua `recordSharedIndex`; trang và liên kết điều hướng chỉ hiện khi đã có lần chụp và `backtest.cup`. Index này khác bảng `ratings` (trong từng giải); đừng trộn hai thang.
- `getLeague(key)` cho một giải, `getLeagues()` cho mọi giải có dữ liệu. Trang đội, trận, cầu thủ tự tìm giải của mình; đừng giả định chỉ có Ngoại hạng Anh.
- Dự báo cả mùa chỉ chạy khi `seasons.rules` đã có và điều lệ đã được đọc từ nguồn chính thức (`rules_source_url`, `rules_verified_at`). Không điền điều lệ theo trí nhớ.
- Đối đầu chỉ được tính khi các đội đang bằng điểm đã gặp nhau đủ hai lượt (`rankTeams`); giữa mùa bảng tự xét tiêu chí kế tiếp.
- Giải cho đá trận quyết định khi bằng điểm ở ngôi đầu hoặc suất trụ hạng (Serie A) ghi `"playoff": {"tie_decider": true}`; trang nói rõ mô phỏng không đá trận đó.
- Giải có trận tranh suất trụ hạng ghi `"playoff": {"relegation_rank": N}` trong `seasons.rules`; mô phỏng không tính trận đó và trang phải nói rõ.
- Trang của liên đoàn Đức (bundesliga.com, bundesliga-gruppe.de) cấm mọi chương trình tự động trong robots.txt: không tự tải điều lệ từ đó, nhờ anh Lucas gửi tệp.
- Trận chưa chốt giờ (`matches.kickoff_confirmed = false`): nguồn trả 00:00 UTC làm giờ tạm. Championship để nhãn `SCHEDULED` cả mùa, nên giờ cụ thể trong hai tuần tới được coi là đã chốt (`timeKnown` trong `worker/ingest/football-data-org/map.ts`). Máy tỉ số chỉ hỏi chi tiết trận đã chốt giờ: chốt nhầm thành chưa là mất cả tỉ số nhanh, người ghi bàn và đội hình. Trang chỉ hiện ngày dự kiến qua `LocalTime confirmed={...}`; worker và trigger trong cơ sở dữ liệu đều không cho khoá dự đoán.
- Dung lượng: `maintain_storage()` chạy cuối mỗi lượt nạp bóng đá. Bản thô giữ đủ 30 ngày, cũ hơn thì mỗi tháng một bản cho mỗi đường dẫn; worker cảnh báo khi cơ sở dữ liệu tới 70% của 500 MB. `raw_payloads` vẫn không xoá tay được.
- Sân nhà lấy từ Wikidata (CC0), mỗi tuần một lần (`worker/jobs/ingest-venues.ts`). Bảng ghép đội với mã Q ở `worker/ingest/wikidata/teams.ts` đã soát bằng mắt: đội mới lên hạng phải thêm tay, không ghép tự động theo tên. Wikidata không chọn được đúng một sân thì bỏ trống. Trang trận ghi "sân nhà của đội chủ nhà", không khẳng định trận đá ở đó.
- Đội yêu thích: thứ duy nhất trang ghi vào bộ nhớ trình duyệt là slug của đội (`lib/favourite.ts`, khoá `lucas-sport:doi-cua-toi`). Không gửi về máy chủ. Thứ hai là lựa chọn "Bạn đoán" (`lib/picks.ts`, khoá `lucas-sport:picks`). Muốn lưu thêm gì trên máy người xem thì phải cập nhật trang quyền riêng tư trong cùng PR.
- Trước khi dùng mô hình cho giải mới: chạy `fit/kiem-nam-giai.ts` (kho riêng) và chỉ bật khi mô hình thắng mốc tần suất.

## Lịch trang chủ (01/01/2027)

- Trang chủ dựng sẵn tám ngày quanh hôm nay; các ngày khác nằm ở tệp tháng `/lich-thang/{vi|en}-YYYY-MM.json` (`app/lich-thang/`, chép vào tệp tĩnh ở `worker/jobs/static-pages.ts`), trình duyệt chỉ tải khi người xem bấm tới. Lịch hiện được tới trận xa nhất nguồn đã xếp. Đừng nhét cả mùa vào HTML trang chủ: điện thoại phải tải hết
- Phép tính ở `lib/board.ts` (hàm thuần, chạy được cả ở trình duyệt), đọc dữ liệu ở `lib/board-load.ts`, giao diện ở `components/HomeBoard.tsx`, `BoardRow.tsx`, `SeasonCalendar.tsx`
- Mục "Trực tiếp" nhìn mọi trận đang đá, không theo ngày đang chọn: trận bắt đầu tối qua mà qua nửa đêm vẫn phải thấy. Trận của 00:00 đến 05:59 hôm sau hiện thêm ở cuối ngày hôm trước ("Rạng sáng"), vì người Việt coi đó là trận của đêm nay
- Người ghi bàn, thẻ đỏ và phút đá đi cùng `/truc-tiep.json` (từ `match_details`), không thêm vòng hỏi. Không có phút thì không đoán phút
- Ẩn tỉ số: mọi chỗ in tỉ số trong lịch bọc bằng `score-real` và có `score-mask` đi kèm (`app/globals.css`, `lib/spoiler.ts`). Thêm chi tiết nào làm lộ kết quả (người ghi bàn, băng "VÀO!") thì cũng phải bọc
- "Đáng xem" và dòng "Đại chiến" chỉ dựa trên số trên trang (bảng điểm, xác suất đã khoá), không có danh sách đội lớn viết tay

## Giả sử

- `lib/what-if.ts` + `components/WhatIf.tsx` (trang giải): người đọc chọn kết quả vòng tới, bảng xếp lại trên máy họ bằng `standings()`. Không dùng mô hình, không lưu, không gửi đi. Thắng tính 1–0, hoà 0–0 và lời chú thích phải giữ ý đó. Không biến nó thành dự đoán hay xác suất: tham số mô hình không được xuống trình duyệt.

## Thuật ngữ

- `lib/glossary.ts` giữ toàn bộ thuật ngữ (hai ngôn ngữ viết riêng). Thêm thuật ngữ: thêm một mục vào `TERMS` với `related` trỏ tới mã có thật; bài thử kiểm trùng mã, trùng đường dẫn và liên kết chéo.
- Khi trang nào dùng một khái niệm có trong thư viện, liên kết tới nó bằng `glossaryPath(locale, termById("…"))` thay vì giải thích lại.

## Hồ sơ đội và độ khó lịch

- `lib/team-story.ts`: `schedules` (Index trung bình của đối thủ sắp tới, chưa tính sân nhà) và `teamStory` (đoạn hồ sơ ghép từ khuôn câu, như `matchStory`). Đoạn này cũng là thẻ mô tả của trang đội.
- Thêm dữ kiện mới vào hồ sơ thì thêm khuôn câu cho cả hai ngôn ngữ và một bài thử so nguyên câu.

## Ngày sinh

- Người ngoài không đọc được cột `players.birth_date` (migration 0012). Trang đọc qua view `player_births`: người đã đủ 18 tuổi có ngày sinh, người chưa đủ chỉ có `minor_age`. Worker dùng service_role nên vẫn đọc cột gốc.
- Đừng thêm cột nào suy ra được ngày sinh của người chưa đủ 18 tuổi vào view hay bảng công khai.

## Dữ liệu dẫn xuất

- Con số tính thêm từ dữ liệu đã nạp phải dựng lại được và ghi rõ trên trang là do Sports Finance Radar tính. Tài chính: `packages/engine/finance/stats.ts` (vị trí trong giai đoạn, độ biến động) và `lib/indicator-stats.ts` (câu chữ). Bóng đá: `restDays` (chỉ biết trận của giải), `squadAges`.
- Không trình bày tương quan giữa bóng đá, tài chính và huyền học như phát hiện.

## Quy tắc

- Repo **công khai**: không commit khoá, `.env.local`, dữ liệu người dùng. Mã ước lượng tham số mô hình, tham số đã ước lượng và tài liệu kế hoạch cũng không để ở đây. Không dùng khoá `service_role` ở web.
- Mọi bảng bật RLS và cấp quyền rõ ràng; người đọc chỉ thấy bài đã xuất bản và tới giờ đăng.
- Thân bài lưu là chuỗi chữ với bộ ký hiệu nhỏ của `lib/rich.ts` (đậm, nghiêng, liên kết, danh sách, `{{Nhãn dữ kiện}}`, `### tiêu đề nhỏ`, `::note-…`, và các khối `::chart`, `::indicator`, `::image`, `::quote`, `::video`, `::page`, `::table`); không có HTML tự do. Mọi nơi đọc chữ của bài (bộ kiểm, chấm điểm, so trùng, thuật ngữ) phải đọc qua `plainBody()`. Liên kết chỉ qua `safeHref()`.
- Con số gắn trong câu chỉ lưu nhãn; số lấy từ bảng dữ kiện của chính bài, không tự đổi theo trang sau khi đăng. Riêng hình `::indicator` là chuỗi sống và nói rõ điều đó dưới hình.
- Ảnh chụp (0047): nén và bỏ thông tin máy chụp trong trình duyệt (`lib/admin/photo.ts`), tên tệp là dấu vân tay nội dung, bucket công khai `bai-viet` chỉ cho thêm. Bài lưu tên tệp chứ không lưu đường dẫn. Thiếu mô tả, người giữ quyền hoặc nơi ghi giấy phép thì chặn đăng.
- Thêm một loại khối thì sửa đủ: `lib/rich.ts` (đọc, viết, chữ thuần), `components/RichBlocks.tsx` (trang), `insert.tsx` và `RichField.tsx` (soạn), `richErrors` (chặn đăng), `compare.ts` (lịch sử).
- Gạch chân lỗi trong câu (`lib/admin/inline-check.ts`) dùng chung luật với `checkArticle`; đừng viết luật thứ hai. Dán bài có tiêu đề lớn thì cắt thành phần mới (`splitDoc`).
- Ô soạn (`components/admin/RichField.tsx`, Tiptap) nạp bằng `dynamic(..., { ssr: false })` để không vào gói máy chủ.
- Không bịa tin, tỉ số, trích dẫn; bài mẫu phải ghi rõ là bài mẫu.
- Lỗi Supabase thì ném lỗi, không hiện như "chưa có bài".
- Engine là hàm thuần: không đọc DB, không gọi mạng, không dùng `Math.random()`; mô phỏng nhận `seed` và lưu lại.
- Ghi trận qua `ingest_match()`, ghi chỉ số qua `ingest_observations()`; không ghi thẳng vào `matches` hay `observations`. Nguồn mới phải có dòng trong `data_sources`; chưa đọc điều khoản thì không bật `may_display`.
- Không khuyến nghị đầu tư, không gắn huyền học với tài chính.
- Bảng chỉ-thêm (`observations`, `raw_payloads`, `ratings`, `league_strengths`, `simulation_runs`, `predictions`, `probability_history`, `method_changelog`, `shared_ratings`, `prediction_scores`, `match_revisions`) không được sửa hay xoá dòng. Giờ khoá và mã băm của dự đoán do DB đóng dấu.
- Mã web và lõi engine không được nhập `packages/engine/fit` hay `worker/` (ESLint chặn).
- Mỗi ngôn ngữ viết riêng, không dịch máy.
- Quảng cáo: hỏi `ad_allowed()`, không viết cứng luật trong code. Vị trí huyền học luôn cấm loại nhà cái.
- Google index bị chặn cho tới khi đặt `SITE_INDEXABLE=true`.
- Tên miền riêng: đặt biến `SITE_URL` của repo. `scripts/dia-chi.sh` chỉ dùng tên miền khi nó đã trỏ về trang; lúc đó lớp trước Next chuyển `workers.dev`, `www` và http về địa chỉ chính (`SITE_HOME`). Không viết cứng địa chỉ trang ở nơi khác; địa chỉ lưu trong bài đi qua `currentUrl()`.
- Trước khi đẩy: `npm run lint && npm run typecheck && npm test && npm run build`; đổi SQL thì chạy thêm `./supabase/tests/run.sh`.
- Thẻ ảnh chia sẻ: `npm run cards` vẽ ảnh PNG vào `public/the` (không commit) và ghi `lib/cards-manifest.json` trước khi dựng trang; máy chủ không vẽ ảnh. Tệp danh sách trong kho phải để rỗng: chạy thử trên máy xong thì `git checkout lib/cards-manifest.json`. Thẻ chỉ có lớp Mô hình, không huy hiệu, không kèo. Thẻ đội (`teamCard`) chỉ có số từ bảng xếp hạng và ghi nguồn dữ liệu trận; trang đội dùng thẻ đội, chưa có thì lùi về thẻ giải. Thẻ chỉ số tài chính (`financeCard`): số mới nhất, số một năm trước, đường diễn biến đứt ở chỗ thiếu số, tên nguồn; không nhận định, không nói chiều tăng giảm. `lib/indicator-load.ts` là cách đọc chỉ số dùng chung cho trang và việc vẽ thẻ. Đổi cách vẽ thì tăng `CARD_VERSION`.

## Khung trang, menu và màu (phương án "Điểm nghỉ", 25/12/2026)

- Menu có ở mọi trang và chỉ khai ở một nơi: `buildNav()` trong `lib/nav.ts`. `SideNav` (cột trái, máy tính bảng thu còn biểu tượng) và `BottomNav` (thanh đáy và tấm "Thêm" trên điện thoại) vẽ từ đó. Thêm mục thì thêm ở đây; mục chưa có dữ liệu thì không vào menu. Thanh đáy giữ tối đa bốn mục chính cộng nút "Thêm".
- Menu của riêng một trang (trang giải, đội, trận) dùng `PageJump`, dính dưới thanh trên. Chiều cao thanh trên là biến `--bar`; thứ gì dính ở mép trên thì dùng `top-(--bar)`.
- Mặc định là chế độ tối, không theo cài đặt của máy; chế độ sáng chỉ khi người đọc bấm chọn. Vùng luôn tối (thanh trên, trận tâm điểm) gắn lớp `on-dark`.
- Ba lớp nền: `bg-page` (nền trang), `bg-white` (thẻ), `bg-neutral-50/100` (hàng tiêu đề, ô đang trỏ). Bảng nằm thẳng trên trang mà có cột dính thì cột đó dùng `bg-page`.
- Mỗi màu một nghĩa: `accent` là Radar AI và lựa chọn đang bật, `data` là số liệu, `mystic` là huyền học, đỏ chỉ dành cho thua, xuống hạng và lỗi. Thanh ba phần luôn theo thứ tự accent, xám, `neutral-900`.
- Phát sáng chỉ ở ba chỗ: thanh Radar AI của trận tâm điểm, thẻ đang trỏ, trận đã tới giờ đá. Chuyển động nằm trong khối `prefers-reduced-motion: no-preference` của `globals.css`.
- Trận tâm điểm (`pickSpot` trong `lib/home-text.ts`, hàm thuần có test): đội người đọc đã chọn, rồi trận có bài nhận định, rồi trận cân sức nhất trong 24 giờ. Trình duyệt chọn lại theo giờ thật vì trang chỉ dựng lại vài giờ một lần. Trận đã tới giờ mà chưa có kết quả thì chỉ nói "Đã tới giờ đá", không nói tỉ số.
- Chưa có vị trí quảng cáo nào trên trang. Khi có máy chủ quảng cáo thì theo quy tắc quảng cáo ở mục "Quy tắc"; không có chiến dịch thì vị trí biến mất, không để khung trống.

## Champions League

Trang `/vi/champions-league` và `/en/champions-league` có lớp Số liệu (bảng vòng phân hạng 36 đội, nhóm play-off nếu bảng dừng ở đây, lịch và kết quả theo lượt) và, khi Radar AI đã kiểm lại cho trận liên giải, lớp Radar AI (dự đoán trận đã khoá, cơ hội tốp 8 và tốp 24, cơ hội vô địch theo nhánh đấu). Giải không nằm trong `LEAGUES`; đọc qua `getChampionsLeague()`, chỉ có khi `seasons.rules.league_phase` đã khai báo (migration 0031). `slots` của giải này để rỗng có chủ ý.

Trận cúp có trang riêng ở cùng đường dẫn với trận giải (`/vi/tran-dau/…`, `/en/matches/…`): `MatchPage` nhận ra trận cúp bằng `getCupOfMatch` rồi giao cho `components/CupMatchPage.tsx`; các khối dùng chung nằm ở `components/MatchParts.tsx`, phép tính và chữ riêng ở `lib/cup-match.ts`. Trang này không có lớp Huyền học (trận cúp không khoá bài đọc ngày). "Đội của bạn" và Lá số fan tính cả trận cúp khi tìm trận kế tiếp; thứ hạng, phong độ vẫn chỉ theo giải quốc nội.

## Giữ kín cách tính (quy định của chủ dự án, 25/12/2026)

Chữ hiển thị cho người đọc (trang, thuật ngữ, thẻ ảnh, llms.txt, mục kho tri thức công khai, bài viết) chỉ nói con số **có nghĩa gì, dựa trên loại dữ liệu nào, còn yếu ở đâu và được chấm điểm ra sao**. Không nêu: tham số và hằng số (số lần mô phỏng, mức điểm gốc, mức cộng trừ), các bước tính, tên thuật toán, cách hiệu chỉnh giữa các giải, cách tính bài đọc huyền học, hay kết quả thử nghiệm nội bộ của engine. Điểm Brier và việc khoá trước trận là cam kết với người đọc nên vẫn giải thích đầy đủ.

## Chi tiết trận (28/12/2026)

- Người ghi bàn, thẻ, thay người, đội hình, cú sút, thống kê lấy từ Highlightly, gói Pro mọi môn 7.500 lượt mỗi ngày (bóng đá dùng tối đa 5.500, `detail_cap()` ở 0074). Chỉ Worker tỉ số được gọi nguồn này; việc nào được hỏi do `detail_plan` (0069) chọn và ghi sổ trước khi gọi. Không gọi từ nơi khác, không tăng `cap` khi chưa đổi gói.
- Tỉ số lúc đang đá theo Highlightly (0072): `detail_save` ghi `live_fast`, trigger `matches_fast_score` giữ tỉ số đó trong mười hai phút để football-data.org (chậm khoảng tám phút) không kéo lùi. Kết thúc trận, tỉ số chung cuộc và việc chấm vẫn theo football-data.org. Hiệp phụ và trạng thái lạ thì nhả quyền ngay.
- Bảng tỉ số theo giải (0074, `worker/live/board.ts`): giải có từ hai trận đang đá thì một lời gọi lấy tỉ số, trạng thái và phút của cả giải; giải có một trận thì lượt hỏi chi tiết lo. Worker chạy hai lượt mỗi phút (hai lịch trong `wrangler.live.json`, lượt sau đợi 38 giây kể từ lúc được gọi), nhịp thật do `detail_pace` chọn theo số lượt còn lại trong ngày: 30 giây, một phút hoặc hai phút
- Chỉ `fast_apply` được đổi tỉ số theo nguồn nhanh. Nguồn có lúc trả bản cũ vài giây (đo 01/01/2027: phút 41 rồi lùi về 40), nên phút lùi thì bỏ cả câu trả lời, và tỉ số giảm phải nghe hai lần mới tin. Bỏ lớp này là trang báo bàn bị huỷ giả
- Đặt Worker sau khi migration đã chạy. Worker mới gặp cơ sở dữ liệu cũ thì chỉ thiếu bảng cả giải, phần chi tiết vẫn chạy
- Tỉ số luôn là của nguồn chính. `matchBoard` (`lib/match-detail.ts`) khớp sự kiện với tỉ số: thừa bàn thì bỏ, thiếu thì ghi rõ là chưa có tên, không tự điền.
- Điều khoản của nguồn: được hiển thị, không được cấp lại dữ liệu (không đưa vào API công khai, tệp tải về, tiện ích nhúng) và không dùng cho cá cược: không đặt quảng cáo nhà cái cạnh khối này. Không dùng ảnh của họ.
- Ghép đội bằng mã đã đối chiếu tay trong 0069, không ghép theo tên. Đội mới lên hạng: thêm mã bằng migration mới.
- Giao diện: `components/MatchCentre.tsx`. Hiệu ứng `mc-*` trong `globals.css` chỉ chạy khi người dùng không tắt chuyển động.

## Engine riêng tư (25/12/2026)

Nguồn gốc của engine nằm ở thư mục `engine/` của kho riêng tư; tệp `engine.lock` ghi kho và commit đang dùng. Mọi workflow chạy `scripts/lay-engine.sh` ngay sau bước checkout: có secret `ENGINE_TOKEN` (token chỉ đọc kho engine) thì lấy engine về `packages/engine`. Sửa engine: sửa ở kho riêng tư, đẩy lên, rồi đổi `commit=` trong `engine.lock` bằng một PR ở đây. Trên máy phát triển, sau khi clone chạy `ENGINE_DIR=<đường dẫn kho riêng tư>/engine bash scripts/lay-engine.sh` trước khi chạy bài thử hay build; các tệp lấy về đã nằm trong `.gitignore`. PR từ fork hoặc bot không có secret nên CI của chúng sẽ dừng ở bước lấy engine: đó là chủ ý. Không đưa lại mã engine vào kho này. Ba tệp `rules/league.ts`, `core/result.ts`, `core/slug.ts` ở lại vì trình duyệt cần (điều lệ xếp bảng là thông tin công khai).

## Tên gọi "Radar AI" (quyết định của chủ dự án, 25/12/2026)

Trên giao diện, hệ thống dự báo của trang gọi là **Radar AI** ở cả hai ngôn ngữ; không dùng "mô hình" hay "model" trong chữ hiển thị (trong mã, tên biến và khoá dữ liệu như `source: "model"`, `layer: "model"` giữ nguyên). Ba lớp của trang: Số liệu, Radar AI, Huyền học. Thẻ kho tri thức tương ứng là `Radar AI`.
