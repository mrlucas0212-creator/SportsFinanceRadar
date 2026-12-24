import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";

/**
 * Thư viện thuật ngữ: mỗi thuật ngữ một trang ngắn. Mỗi ngôn ngữ viết riêng, không dịch từng chữ.
 * `see` trỏ tới nơi thuật ngữ được dùng trên Sports Finance Radar (đường dẫn tiếng Việt, tiếng Anh).
 */
const ROOT: Record<Locale, string> = { vi: "/vi/thuat-ngu", en: "/en/glossary" };
export type Group = "forecast" | "football" | "finance";
type Words = { slug: string; term: string; short: string; body: string[]; example?: string };
export type Term = { id: string; group: Group; related: string[]; see?: { vi: string; en: string }; vi: Words; en: Words };

export const TERMS: Term[] = [
  {
    id: "probability", group: "forecast", related: ["calibration", "brier", "simulation"],
    vi: {
      slug: "xac-suat", term: "Xác suất",
      short: "Con số từ 0% tới 100% cho biết một việc dễ xảy ra tới đâu.",
      body: [
        "Xác suất 70% không có nghĩa là việc đó sẽ xảy ra. Nó có nghĩa: nếu gặp 10 tình huống giống hệt, ta chờ việc đó xảy ra khoảng 7 lần và không xảy ra khoảng 3 lần.",
        "Vì vậy một dự đoán 70% mà trượt chưa chắc là dự đoán tồi. Muốn biết một nguồn dự đoán tốt hay tồi, phải nhìn nhiều dự đoán cùng lúc: đó là việc của điểm Brier và của hiệu chuẩn.",
        "Trên Sports Finance Radar, ba xác suất thắng, hoà, thua của một trận luôn cộng lại đúng 100%.",
      ],
      example: "Đội chủ nhà được cho 55% thắng, 25% hoà, 20% thua. Đội khách thắng không làm dự đoán này sai: điều đó vốn được chờ đợi ở 1 trong 5 trận như vậy.",
    },
    en: {
      slug: "probability", term: "Probability",
      short: "A number from 0% to 100% that says how likely something is.",
      body: [
        "A 70% probability does not mean the thing will happen. It means that across 10 identical situations you would expect it about 7 times, and not about 3 times.",
        "So a 70% forecast that misses is not necessarily a bad forecast. To judge a forecaster you have to look at many forecasts together, which is what the Brier score and calibration are for.",
        "On Sports Finance Radar the three probabilities for a match (home win, draw, away win) always add up to exactly 100%.",
      ],
      example: "The home side is given 55% to win, 25% to draw and 20% to lose. An away win does not make that forecast wrong: it was expected in 1 match in 5 like this one.",
    },
  },
  {
    id: "brier", group: "forecast", related: ["probability", "calibration", "locked-forecast"], see: { vi: "/vi/bang-diem", en: "/en/scoreboard" },
    vi: {
      slug: "diem-brier", term: "Điểm Brier",
      short: "Thước đo một dự đoán bằng xác suất cách kết quả thật bao xa. Càng thấp càng tốt.",
      body: [
        "Với mỗi kết quả có thể xảy ra, lấy xác suất đã nói trừ đi 1 nếu nó xảy ra hoặc trừ 0 nếu không, bình phương lên, rồi cộng lại. Với trận bóng có ba kết quả, điểm nằm giữa 0 (nói 100% và đúng) và 2 (nói 100% và sai).",
        "Điểm Brier phạt nặng sự tự tin sai chỗ. Nói 90% mà trượt bị trừ nhiều hơn hẳn nói 50% mà trượt. Vì thế muốn có điểm tốt thì phải nói đúng mức mình biết, không hơn.",
        "Một con số Brier đứng riêng không nói được gì. Phải so với một mốc: mốc Sports Finance Radar dùng là \"không biết gì về hai đội\", tức luôn đoán theo tần suất thắng, hoà, thua chung của giải. Ở bóng đá mốc này thường quanh 0,65.",
      ],
      example: "Nói 60% chủ nhà thắng, 25% hoà, 15% khách thắng. Chủ nhà thắng: (0,6−1)² + 0,25² + 0,15² = 0,245. Khách thắng: 0,6² + 0,25² + (0,15−1)² = 1,145.",
    },
    en: {
      slug: "brier-score", term: "Brier score",
      short: "A measure of how far a probability forecast was from what happened. Lower is better.",
      body: [
        "For each possible outcome, take the stated probability minus 1 if it happened or minus 0 if it did not, square it, and add them up. For a football match with three outcomes the score runs from 0 (said 100% and was right) to 2 (said 100% and was wrong).",
        "The Brier score punishes misplaced confidence. Saying 90% and missing costs far more than saying 50% and missing. The only way to score well is to claim exactly as much as you know.",
        "A Brier score on its own means little. It needs a baseline: the one Sports Finance Radar uses is \"knowing nothing about the teams\", which always forecasts the league's overall share of home wins, draws and away wins. In football that baseline usually sits near 0.65.",
      ],
      example: "Forecast: 60% home win, 25% draw, 15% away win. Home win: (0.6−1)² + 0.25² + 0.15² = 0.245. Away win: 0.6² + 0.25² + (0.15−1)² = 1.145.",
    },
  },
  {
    id: "calibration", group: "forecast", related: ["probability", "brier"], see: { vi: "/vi/bang-diem", en: "/en/scoreboard" },
    vi: {
      slug: "hieu-chuan", term: "Hiệu chuẩn",
      short: "Nói 30% thì việc đó có xảy ra khoảng 30% số lần không.",
      body: [
        "Một nguồn dự đoán được hiệu chuẩn tốt khi xác suất nó nói khớp với tần suất thật. Gom tất cả những lần nó nói \"khoảng 30%\" lại: nếu việc đó xảy ra ở khoảng 30% số lần, nguồn này đáng tin ở mức 30%.",
        "Hiệu chuẩn khác với đoán trúng. Người lúc nào cũng nói 33% cho cả ba kết quả được hiệu chuẩn hoàn hảo nhưng không cho ta biết gì. Dự đoán tốt cần cả hai: hiệu chuẩn tốt và dám nói những con số xa mức trung bình.",
        "Trang Bảng điểm đăng bảng hiệu chuẩn của mô hình, kể cả những khoảng mà mô hình đang quá tự tin.",
      ],
    },
    en: {
      slug: "calibration", term: "Calibration",
      short: "When a forecaster says 30%, does it happen about 30% of the time?",
      body: [
        "A forecaster is well calibrated when its stated probabilities match real frequencies. Gather every time it said \"about 30%\": if those things happened about 30% of the time, it can be trusted at 30%.",
        "Calibration is not the same as being right. Someone who always says 33% for all three outcomes is perfectly calibrated and tells you nothing. A good forecaster needs both: good calibration and the nerve to give numbers far from the average.",
        "The Scoreboard page publishes the model's calibration table, including the ranges where the model is currently overconfident.",
      ],
    },
  },
  {
    id: "locked-forecast", group: "forecast", related: ["brier", "probability"], see: { vi: "/vi/cach-tinh", en: "/en/how-it-works" },
    vi: {
      slug: "du-doan-da-khoa", term: "Dự đoán đã khoá",
      short: "Dự đoán được chốt trước giờ bóng lăn và không ai sửa được sau đó.",
      body: [
        "Ai cũng nói đúng được sau khi biết kết quả. Dự đoán chỉ có giá trị khi chứng minh được nó có trước trận. Sports Finance Radar khoá mỗi dự đoán khoảng 48 giờ trước giờ bóng lăn: cơ sở dữ liệu đóng dấu thời gian, tính một mã băm từ nội dung, và từ chối mọi lệnh sửa hay xoá.",
        "Mã băm là một chuỗi ký tự tính ra từ nội dung dự đoán. Đổi một chữ số trong dự đoán thì mã băm đổi hoàn toàn, nên ai cũng tự kiểm được nội dung có bị sửa hay không.",
        "Mọi dự đoán đã khoá còn được chép sang một sổ cái công khai trên GitHub. Dấu thời gian ở đó do GitHub ghi, không phải do chúng tôi.",
      ],
    },
    en: {
      slug: "locked-forecast", term: "Locked forecast",
      short: "A forecast fixed before kick-off that nobody can change afterwards.",
      body: [
        "Anyone can be right after the result is known. A forecast is only worth something if it can be shown to predate the match. Sports Finance Radar locks each forecast about 48 hours before kick-off: the database stamps the time, computes a hash of the content, and refuses any attempt to edit or delete it.",
        "A hash is a string of characters computed from the forecast's content. Change one digit of the forecast and the hash changes completely, so anyone can check whether the content was altered.",
        "Every locked forecast is also copied to a public ledger on GitHub. The timestamp there is written by GitHub, not by us.",
      ],
    },
  },
  {
    id: "simulation", group: "forecast", related: ["probability", "radar-index", "points-target"], see: { vi: "/vi/ngoai-hang-anh", en: "/en/premier-league" },
    vi: {
      slug: "mo-phong-mua-giai", term: "Mô phỏng mùa giải",
      short: "Cho máy \"đá\" phần còn lại của mùa hàng nghìn lần để đếm xem mỗi kết cục xảy ra bao nhiêu lần.",
      body: [
        "Không có công thức gọn nào cho xác suất vô địch: nó phụ thuộc vào hàng trăm trận còn lại và vào luật xếp hạng. Cách làm thực tế là mô phỏng. Với mỗi trận còn lại, máy rút ngẫu nhiên một tỉ số theo xác suất của mô hình, xếp bảng theo đúng luật giải, rồi ghi lại ai về nhất, ai xuống hạng.",
        "Sports Finance Radar lặp việc đó 10.000 lần mỗi khi có kết quả mới. Xác suất vô địch của một đội là tỉ lệ số lần đội đó về nhất.",
        "Mỗi lần mô phỏng còn rút lại sức mạnh của từng đội trong khoảng bất định của nó. Nếu bỏ bước này, các con số sẽ tự tin quá mức, vì ta đang giả vờ biết chính xác đội nào mạnh tới đâu.",
      ],
    },
    en: {
      slug: "season-simulation", term: "Season simulation",
      short: "Letting a computer \"play\" the rest of the season thousands of times and counting how often each ending occurs.",
      body: [
        "There is no tidy formula for the chance of winning the title: it depends on hundreds of remaining matches and on the ranking rules. The practical approach is simulation. For each remaining match the computer draws a scoreline at random according to the model's probabilities, builds the table under the league's actual rules, and records who finished first and who went down.",
        "Sports Finance Radar repeats this 10,000 times whenever a new result comes in. A team's title chance is the share of runs in which it finished first.",
        "Each run also redraws every team's strength within its range of uncertainty. Skip that step and the numbers come out overconfident, because you are pretending to know exactly how strong each team is.",
      ],
    },
  },
  {
    id: "radar-index", group: "football", related: ["simulation", "schedule-difficulty", "expected-points"], see: { vi: "/vi/cach-tinh", en: "/en/how-it-works" },
    vi: {
      slug: "radar-index", term: "Radar Index",
      short: "Một con số cho sức mạnh ước tính của mỗi đội, cập nhật sau từng trận.",
      body: [
        "Mỗi đội có một điểm Index; trung bình giải quanh 1500. Sau mỗi trận, đội đá tốt hơn mức chờ đợi được cộng điểm, đội đá kém hơn bị trừ. Thắng đội mạnh được cộng nhiều hơn thắng đội yếu, và thắng đậm được tính nhiều hơn thắng sát nút.",
        "Kèm mỗi điểm Index là một độ bất định. Đội mới lên hạng hoặc mới đá vài trận có độ bất định lớn; càng nhiều trận, con số càng chắc.",
        "Chênh lệch Index giữa hai đội, cộng lợi thế sân nhà, cho ra số bàn thắng kỳ vọng của mỗi bên. Từ đó mô hình tính xác suất thắng, hoà, thua.",
      ],
    },
    en: {
      slug: "radar-index", term: "Radar Index",
      short: "A single number for each team's estimated strength, updated after every match.",
      body: [
        "Every team has an Index score; the league average sits around 1500. After each match the side that did better than expected gains points and the side that did worse loses them. Beating a strong team earns more than beating a weak one, and a big win counts for more than a narrow one.",
        "Each Index score comes with an uncertainty. A newly promoted team, or one with only a few matches played, has a wide uncertainty; the more matches, the firmer the number.",
        "The gap between two teams' Index scores, plus home advantage, gives each side's expected goals. From those the model works out the probability of a home win, a draw and an away win.",
      ],
    },
  },
  {
    id: "match-stakes", group: "football", related: ["simulation", "probability"], see: { vi: "/vi/ngoai-hang-anh", en: "/en/premier-league" },
    vi: {
      slug: "do-quan-trong-cua-tran", term: "Độ quan trọng của trận",
      short: "Khả năng vô địch, vào top 4 hay xuống hạng của một đội đổi bao nhiêu tuỳ theo kết quả một trận.",
      body: [
        "Trong 10.000 lần mô phỏng mùa giải, có những lần đội thắng trận sắp tới, có những lần hoà, có những lần thua. Tách riêng ba nhóm đó ra và xem trong mỗi nhóm đội về đích ở đâu, ta có ba con số: khả năng trụ hạng nếu thắng, nếu hoà, nếu thua.",
        "Khoảng cách giữa \"nếu thắng\" và \"nếu thua\" là độ quan trọng của trận với đội đó. Trận nào có khoảng cách lớn nhất là trận đáng xem nhất vòng.",
        "Khoảng cách này gồm hai phần: số điểm thật sự được hay mất, và việc một trận thắng gợi ý rằng đội có thể mạnh hơn mô hình tưởng.",
      ],
    },
    en: {
      slug: "match-stakes", term: "Match stakes",
      short: "How much a team's chance of the title, the top four or relegation shifts with the result of one match.",
      body: [
        "Across 10,000 simulated seasons, the team wins its next match in some runs, draws in others and loses in the rest. Separate those three groups and look at where the team finishes in each, and you get three numbers: its chance of staying up with a win, with a draw, and with a defeat.",
        "The gap between \"with a win\" and \"with a defeat\" is what the match is worth to that team. The match with the widest gap is the one to watch that round.",
        "The gap has two parts: the points actually won or lost, and the fact that a win hints the team may be stronger than the model thought.",
      ],
    },
  },
  {
    id: "points-target", group: "football", related: ["simulation"], see: { vi: "/vi/ngoai-hang-anh", en: "/en/premier-league" },
    vi: {
      slug: "moc-diem", term: "Mốc điểm",
      short: "Số điểm mà đội đứng ở một vị trí chốt thường có khi mùa giải kết thúc.",
      body: [
        "\"Bao nhiêu điểm thì trụ hạng?\" không có một đáp số cố định: mỗi mùa một khác. Từ các lần mô phỏng, Sports Finance Radar ghi lại số điểm của đội đứng ở vị trí an toàn cuối cùng trong từng lần, rồi báo con số ở giữa và khoảng chứa 8 trên 10 lần.",
        "Mốc điểm là số điểm của đội đứng ở vị trí đó, không phải lời bảo đảm. Một đội có điểm bằng mốc vẫn có thể xuống hạng vì thua hiệu số bàn thắng.",
      ],
    },
    en: {
      slug: "points-target", term: "Points target",
      short: "The points that whoever finishes in a key position usually ends the season with.",
      body: [
        "\"How many points to stay up?\" has no fixed answer: it changes every season. From its simulations Sports Finance Radar records the points of the team in the last safe place in each run, then reports the middle value and the range covering 8 runs in 10.",
        "A points target is the tally of the team in that position, not a guarantee. A side level on points with the target can still go down on goal difference.",
      ],
    },
  },
  {
    id: "expected-points", group: "football", related: ["radar-index", "probability"], see: { vi: "/vi/bang-diem", en: "/en/scoreboard" },
    vi: {
      slug: "diem-ky-vong", term: "Điểm kỳ vọng",
      short: "Số điểm một đội \"đáng\" có theo xác suất trước từng trận.",
      body: [
        "Trước mỗi trận, mô hình cho xác suất thắng và hoà. Điểm kỳ vọng của trận đó là 3 × xác suất thắng + 1 × xác suất hoà. Cộng qua mọi trận đã đá, ta có số điểm mô hình chờ đợi ở đội đó.",
        "So với điểm thật, chênh lệch dương nghĩa là đội đang có nhiều điểm hơn mức chờ đợi. Đó có thể là may mắn, cũng có thể là mô hình đánh giá thấp đội. Con số này không phân biệt được hai điều đó, nên Sports Finance Radar không gọi nó là \"chỉ số may mắn\".",
      ],
    },
    en: {
      slug: "expected-points", term: "Expected points",
      short: "The points a team \"should\" have, going by the probabilities before each match.",
      body: [
        "Before each match the model gives a probability of winning and of drawing. The expected points for that match are 3 × the win probability + 1 × the draw probability. Summed over every match played, that is how many points the model expected from the team.",
        "Compared with actual points, a positive gap means the team has more than expected. That may be luck, or the model may be underrating the team. The number cannot tell the two apart, which is why Sports Finance Radar does not call it a \"luck index\".",
      ],
    },
  },
  {
    id: "schedule-difficulty", group: "football", related: ["radar-index"], see: { vi: "/vi/ngoai-hang-anh", en: "/en/premier-league" },
    vi: {
      slug: "do-kho-lich", term: "Độ khó lịch",
      short: "Radar Index trung bình của các đối thủ một đội sắp gặp.",
      body: [
        "Hai đội bằng điểm chưa chắc ở cùng một hoàn cảnh: một đội sắp gặp năm đội đầu bảng, đội kia sắp gặp năm đội cuối bảng. Độ khó lịch lấy Radar Index của năm đối thủ sắp tới rồi tính trung bình.",
        "Con số này chỉ là sức mạnh đối thủ. Nó chưa tính đá sân nhà hay sân khách, và không phải dự đoán số điểm sẽ có.",
      ],
    },
    en: {
      slug: "schedule-difficulty", term: "Schedule difficulty",
      short: "The average Radar Index of the opponents a team is about to face.",
      body: [
        "Two teams level on points are not necessarily in the same position: one may be about to face the top five, the other the bottom five. Schedule difficulty takes the Radar Index of the next five opponents and averages it.",
        "The figure is opponent strength only. It ignores whether the matches are home or away, and it is not a forecast of points.",
      ],
    },
  },
  {
    id: "inflation-yoy", group: "finance", related: ["real-rate", "fed-funds"], see: { vi: "/vi/tai-chinh/lam-phat-my", en: "/en/finance/us-inflation" },
    vi: {
      slug: "lam-phat-so-voi-cung-ky", term: "Lạm phát so với cùng kỳ",
      short: "Giá cả tháng này cao hơn bao nhiêu phần trăm so với đúng tháng này năm trước.",
      body: [
        "Cơ quan thống kê công bố một chỉ số giá (ở Mỹ là CPI): giá của một giỏ hàng hoá và dịch vụ cố định. Lạm phát so với cùng kỳ là mức tăng của chỉ số đó sau 12 tháng.",
        "So với cùng tháng năm trước giúp loại bỏ yếu tố mùa vụ, vì giá xăng hay giá thực phẩm thường lên xuống theo mùa. Đổi lại, con số này phản ứng chậm: nó vẫn mang theo những gì xảy ra từ gần một năm trước.",
      ],
    },
    en: {
      slug: "year-on-year-inflation", term: "Year-on-year inflation",
      short: "How many percent higher prices are this month than in the same month a year earlier.",
      body: [
        "Statistical agencies publish a price index (in the US, the CPI): the cost of a fixed basket of goods and services. Year-on-year inflation is the rise in that index over 12 months.",
        "Comparing with the same month a year earlier strips out seasonality, since petrol and food prices tend to move with the seasons. The trade-off is that the figure reacts slowly: it still carries whatever happened almost a year ago.",
      ],
    },
  },
  {
    id: "fed-funds", group: "finance", related: ["real-rate", "inflation-yoy"], see: { vi: "/vi/tai-chinh/lai-suat-fed", en: "/en/finance/fed-funds-rate" },
    vi: {
      slug: "lai-suat-quy-lien-bang", term: "Lãi suất quỹ liên bang",
      short: "Lãi suất các ngân hàng Mỹ cho nhau vay qua đêm; mốc lãi suất quan trọng nhất của đồng đô la.",
      body: [
        "Cục Dự trữ Liên bang Mỹ (Fed) không ấn định trực tiếp lãi suất này. Fed đặt một khoảng mục tiêu, rồi dùng các công cụ của mình để lãi suất thực tế trên thị trường nằm trong khoảng đó. Con số Sports Finance Radar hiển thị là lãi suất thực tế mỗi ngày, do Fed New York công bố.",
        "Lãi suất này lan sang gần như mọi lãi suất khác bằng đô la: vay mua nhà, vay doanh nghiệp, lãi tiết kiệm. Vì vậy mỗi lần Fed đổi khoảng mục tiêu đều được theo dõi khắp thế giới.",
      ],
    },
    en: {
      slug: "federal-funds-rate", term: "Federal funds rate",
      short: "The rate at which US banks lend to each other overnight; the most important dollar interest rate.",
      body: [
        "The US Federal Reserve does not set this rate directly. It sets a target range and uses its tools to keep the rate actually paid in the market inside it. The figure Sports Finance Radar shows is that actual daily rate, as published by the New York Fed.",
        "The rate feeds into almost every other dollar interest rate: mortgages, business loans, savings. That is why each change to the Fed's target range is watched around the world.",
      ],
    },
  },
  {
    id: "real-rate", group: "finance", related: ["fed-funds", "inflation-yoy"], see: { vi: "/vi/tai-chinh/lai-suat-thuc-my", en: "/en/finance/us-real-interest-rate" },
    vi: {
      slug: "lai-suat-thuc", term: "Lãi suất thực",
      short: "Lãi suất sau khi trừ đi lạm phát: tiền gửi thật sự sinh lời bao nhiêu về sức mua.",
      body: [
        "Lãi suất 4% một năm nghe có vẻ tốt. Nhưng nếu giá cả cũng tăng 4% thì sau một năm số tiền đó mua được đúng lượng hàng như cũ: lãi suất thực bằng 0.",
        "Sports Finance Radar tính lãi suất thực của Mỹ theo cách đơn giản nhất: lãi suất quỹ liên bang trung bình của tháng trừ lạm phát so với cùng kỳ của tháng đó. Đây là cách nhìn lại, dùng lạm phát đã xảy ra.",
        "Giới tài chính thường dùng một cách khác: trừ đi lạm phát được kỳ vọng trong tương lai. Hai cách có thể cho con số khác nhau đáng kể, nên khi so sánh với nguồn khác cần xem họ tính theo cách nào.",
      ],
      example: "Lãi suất trung bình tháng là 4,1%, lạm phát so với cùng kỳ là 3,9%. Lãi suất thực: 4,1 − 3,9 = 0,2%.",
    },
    en: {
      slug: "real-interest-rate", term: "Real interest rate",
      short: "The interest rate after subtracting inflation: what savings actually earn in purchasing power.",
      body: [
        "An interest rate of 4% a year sounds good. But if prices also rise 4%, after a year the money buys exactly what it did before: the real rate is zero.",
        "Sports Finance Radar calculates the US real rate in the simplest way: the month's average federal funds rate minus that month's year-on-year inflation. This looks backwards, using inflation that has already happened.",
        "Finance professionals often use another method: subtracting the inflation expected in the future. The two can give noticeably different figures, so when comparing with another source, check which method it uses.",
      ],
      example: "The month's average rate is 4.1% and year-on-year inflation is 3.9%. Real rate: 4.1 − 3.9 = 0.2%.",
    },
  },
  {
    id: "reference-rate", group: "finance", related: ["volatility"], see: { vi: "/vi/tai-chinh/ti-gia-eur-usd", en: "/en/finance/eur-usd" },
    vi: {
      slug: "ti-gia-tham-chieu", term: "Tỉ giá tham chiếu",
      short: "Một tỉ giá chính thức mỗi ngày, công bố để tham khảo chứ không phải giá để giao dịch.",
      body: [
        "Tỉ giá trên thị trường đổi từng giây. Để có một con số chung cho sổ sách và thống kê, Ngân hàng Trung ương châu Âu (ECB) công bố tỉ giá tham chiếu của đồng euro một lần mỗi ngày làm việc, dựa trên giá thị trường vào đầu giờ chiều theo giờ Trung Âu.",
        "Tỉ giá EUR/USD 1,08 nghĩa là 1 euro đổi được 1,08 đô la Mỹ. Số tăng là euro mạnh lên so với đô la.",
        "Đây không phải giá bạn nhận được khi đổi tiền ở ngân hàng: ngân hàng cộng thêm chênh lệch mua bán.",
      ],
    },
    en: {
      slug: "reference-rate", term: "Reference rate",
      short: "One official exchange rate per day, published for information rather than as a price to trade at.",
      body: [
        "Market exchange rates move every second. To give one common figure for accounts and statistics, the European Central Bank publishes a euro reference rate once per working day, based on market prices in the early afternoon, Central European Time.",
        "A EUR/USD rate of 1.08 means 1 euro buys 1.08 US dollars. A rising number means the euro is strengthening against the dollar.",
        "It is not the rate you get when changing money at a bank: banks add a buy-sell spread.",
      ],
    },
  },
  {
    id: "volatility", group: "finance", related: ["reference-rate"], see: { vi: "/vi/tai-chinh/ti-gia-eur-usd", en: "/en/finance/eur-usd" },
    vi: {
      slug: "do-bien-dong", term: "Độ biến động",
      short: "Giá thường lên xuống mạnh tới đâu trong một ngày, không kể lên hay xuống.",
      body: [
        "Lấy mức thay đổi phần trăm của giá từ ngày này sang ngày kế, rồi đo xem các mức đó tản ra rộng hay hẹp (độ lệch chuẩn). Kết quả là mức thay đổi \"điển hình\" mỗi ngày.",
        "Để dễ so sánh, con số theo ngày thường được quy ra năm bằng cách nhân với căn bậc hai của 252, số ngày giao dịch trong một năm.",
        "Độ biến động không nói giá sẽ đi hướng nào. Nó chỉ cho biết giai đoạn gần đây yên ắng hay sóng gió hơn thường lệ.",
      ],
    },
    en: {
      slug: "volatility", term: "Volatility",
      short: "How much a price typically moves in a day, regardless of direction.",
      body: [
        "Take the percentage change in price from one day to the next, then measure how widely those changes are spread (their standard deviation). The result is the \"typical\" daily move.",
        "To make comparison easier, the daily figure is usually annualised by multiplying by the square root of 252, the number of trading days in a year.",
        "Volatility says nothing about which way the price will go. It only tells you whether the recent period has been calmer or rougher than usual.",
      ],
    },
  },
];

export const glossaryPath = (locale: Locale, term?: Term) => (term ? `${ROOT[locale]}/${term[locale].slug}` : ROOT[locale]);
export const glossaryAlternates = (locale: Locale, term?: Term) => ({
  canonical: glossaryPath(locale, term),
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, glossaryPath(l, term)])), "x-default": glossaryPath(DEFAULT_LOCALE, term) },
});
export const findTerm = (locale: Locale, slug: string) => TERMS.find((t) => t[locale].slug === slug);
export const termById = (id: string) => TERMS.find((t) => t.id === id);

const TEXT = {
  vi: {
    title: "Thuật ngữ", description: "Giải thích ngắn gọn các khái niệm dùng trên Sports Finance Radar: xác suất, điểm Brier, Radar Index, lãi suất thực và hơn thế.",
    lead: "Mỗi con số trên Sports Finance Radar đều có cách tính. Đây là nơi giải thích các khái niệm đứng sau chúng, bằng lời thường.",
    groups: { forecast: "Dự đoán và chấm điểm", football: "Bóng đá", finance: "Tài chính" } as Record<Group, string>,
    example: "Ví dụ", related: "Xem thêm", see: "Xem thuật ngữ này được dùng ở đâu", back: "Tất cả thuật ngữ",
  },
  en: {
    title: "Glossary", description: "Short explanations of the ideas used on Sports Finance Radar: probability, the Brier score, the Radar Index, real interest rates and more.",
    lead: "Every number on Sports Finance Radar has a method behind it. This is where the ideas behind those numbers are explained in plain words.",
    groups: { forecast: "Forecasting and scoring", football: "Football", finance: "Finance" } as Record<Group, string>,
    example: "Example", related: "See also", see: "See where this term is used", back: "All terms",
  },
};
export const glossaryText = (locale: Locale) => TEXT[locale];
