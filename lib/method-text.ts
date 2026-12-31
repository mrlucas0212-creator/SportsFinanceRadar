import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";
import type { Backtest } from "./football.ts";

const PATHS: Record<Locale, string> = { vi: "/vi/cach-tinh", en: "/en/how-it-works" };
export const methodPath = (locale: Locale) => PATHS[locale];
export const methodAlternates = (locale: Locale) => ({
  canonical: PATHS[locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[l]])), "x-default": PATHS[DEFAULT_LOCALE] },
});

export type Section = { id: string; title: string; body: string[]; points?: string[] };
type Text = {
  title: string;
  metaTitle: string;
  description: string;
  lead: string;
  link: string;
  sections: Section[];
  record: { title: string; intro: (b: Backtest) => string; rows: (b: Backtest) => [string, string, string][]; head: [string, string, string]; note: string; none: string };
};

const pct = (x: number, locale: Locale) => `${(x * 100).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: 1 })}%`;
const num = (x: number, locale: Locale) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

const TEXT: Record<Locale, Text> = {
  vi: {
    title: "Cách tính",
    metaTitle: "Cách tính: Radar AI dựa vào đâu, còn yếu ở đâu",
    description: "Sports Finance Radar tính sức mạnh đội bóng, xác suất trận đấu, dự báo cả mùa và bài đọc ngày như thế nào, và tự chấm điểm ra sao.",
    lead: "Trang này nói mỗi con số trên Sports Finance Radar có nghĩa gì, dựa trên điều gì và còn yếu ở đâu. Chi tiết cách tính là tài sản riêng của chúng tôi; thứ chúng tôi công khai là kết quả: mọi dự đoán được khoá trước trận và chấm điểm cho ai cũng xem được.",
    link: "Cách tính",
    sections: [
      {
        id: "ba-lop",
        title: "Ba lớp, không trộn vào nhau",
        body: ["Mỗi trang trận và trang cầu thủ chia làm ba lớp, lớp nào cũng ghi rõ tên:"],
        points: [
          "Số liệu: điều đã xảy ra. Tỉ số, bảng xếp hạng, phong độ, lấy từ nguồn có ghi tên.",
          "Radar AI: điều có thể xảy ra, tính từ số liệu. Luôn là xác suất, không bao giờ là lời khẳng định.",
          "Huyền học: bài đọc theo lịch can chi, một cách nhìn văn hoá. Nó không dùng phong độ hay tỉ số, và không được cộng vào con số của Radar AI.",
        ],
      },
      {
        id: "suc-manh",
        title: "Sức mạnh đội bóng",
        body: [
          "Mỗi đội có một điểm sức mạnh, gọi là Radar Index, cập nhật sau từng trận theo kết quả và theo đối thủ đã gặp.",
          "Đi kèm điểm sức mạnh là độ chắc chắn. Đội mới lên hạng hoặc vừa nghỉ dài thì chúng tôi biết ít hơn, nên dự đoán cho họ cũng dè dặt hơn.",
        ],
      },
      {
        id: "tran-dau",
        title: "Xác suất một trận đấu",
        body: [
          "Từ sức mạnh hai đội và việc ai đá sân nhà, Radar AI đưa ra ba con số: chủ nhà thắng, hoà, khách thắng.",
          "Dưới ba con số là khoảng 90% của từng con số. Khoảng này đến từ độ chắc chắn của Radar Index hai đội. Trước khi hiện, chúng tôi đã kiểm trên ba mùa của năm giải lớn: để Radar Index đứng yên rồi xem mỗi đội đá ra sao trong khoảng ba tháng sau đó. Kết quả nằm trong khoảng 90% ở 91,5% số lần. Với Champions League, chúng tôi đã kiểm và chưa đạt: khoảng 90% ở đó quá hẹp, nên trận cúp không hiện.",
          "Dự đoán được khoá khi còn khoảng 96 giờ tới giờ bóng lăn. Sau khi khoá, không ai sửa được, kể cả chúng tôi: mỗi dự đoán mang một mã băm và giờ khoá do cơ sở dữ liệu tự ghi. Nếu ban tổ chức dời trận từ 24 giờ trở lên, trận được khoá lại cho ngày mới; bản cũ vẫn nằm trong sổ cái và không được chấm.",
          "Radar AI chưa biết chấn thương, đội hình ra sân hay thẻ phạt. Đây là điểm yếu lớn nhất hiện nay.",
        ],
      },
      {
        id: "ca-mua",
        title: "Dự báo cả mùa",
        body: [
          "Radar AI mô phỏng phần còn lại của mùa rất nhiều lần, mỗi lần xếp bảng theo đúng điều lệ của giải, rồi đếm xem mỗi đội về đích ở đâu.",
          "Xác suất vô địch của một đội là tỉ lệ số lần đội đó đứng đầu. Bảng được tính lại khi có kết quả trận mới.",
          "Khi con số của một đội đổi nhiều trong khoảng một tuần, Radar AI tính lại cả mùa như thể trận của đội đó, rồi trận của các đội khác, chưa đá. Nhờ vậy trang câu hỏi nói được bao nhiêu phần thay đổi đến từ trận của chính đội và bao nhiêu đến từ các đội khác.",
        ],
      },
      {
        id: "chau-au",
        title: "Radar Index châu Âu và Champions League",
        body: [
          "Ở cúp châu Âu, các đội đến từ nhiều giải khác nhau. Radar Index đặt mọi câu lạc bộ của năm giải quốc nội và Champions League lên cùng một thang, nên so được đội của giải này với đội của giải kia.",
          "Đội chưa có đủ trận trong dữ liệu được ghi rõ là ước lượng. Cơ hội vào tốp 8 và tốp 24 đến từ việc mô phỏng các trận còn lại của vòng phân hạng.",
        ],
      },
      {
        id: "huyen-hoc",
        title: "Bài đọc ngày",
        body: [
          "Bài đọc ngày dựa trên lịch can chi: so năm sinh của các cầu thủ trưởng thành trong đội với ngày thi đấu, theo các quan hệ hợp và xung truyền thống.",
          "Chúng tôi không khẳng định bài đọc này dự đoán được bóng đá. Nó được khoá trước trận và chấm điểm công khai y như Radar AI, để ai cũng tự thấy kết quả.",
        ],
      },
      {
        id: "cham-diem",
        title: "Tự chấm điểm",
        body: [
          "Sau mỗi trận, từng dự đoán được chấm bằng điểm Brier: lấy xác suất đã đưa cho từng kết quả, trừ đi điều đã xảy ra (1 nếu xảy ra, 0 nếu không), bình phương rồi cộng lại. Điểm 0 là hoàn hảo, 2 là sai hoàn toàn; càng thấp càng tốt.",
          "Ví dụ: đưa 60% chủ nhà thắng, 25% hoà, 15% khách thắng, và chủ nhà thắng. Điểm là 0,4² + 0,25² + 0,15² = 0,245.",
          "Điểm chỉ có nghĩa khi so với một mốc. Mốc của chúng tôi là người không biết gì về hai đội, lúc nào cũng đưa tần suất chung của giải. Dự đoán nào không hơn được mốc đó thì chưa có giá trị.",
        ],
      },
      {
        id: "tai-chinh",
        title: "Câu hỏi về tỉ giá, lãi suất và lạm phát",
        body: [
          "Mỗi tháng Radar AI trả lời một câu: tỉ giá EUR/USD ngày chốt có cao hơn từng mốc không. Con số dựa trên mức dao động gần đây của tỉ giá do Ngân hàng Trung ương châu Âu công bố, nên chỉ nói tỉ giá có thể đi xa tới đâu, không nói sẽ lên hay xuống.",
          "Xác suất được khoá ngay khi mở câu hỏi, và chính con số đó đem chấm bằng điểm Brier. Vì mỗi mốc chỉ có hai khả năng, điểm ở đây tính trung bình qua các mốc và chạy từ 0 tới 1, không so trực tiếp với điểm của trận bóng.",
          "Trước mỗi cuộc họp định kỳ của Fed, Radar AI cho biết khả năng Fed giảm, giữ hay tăng lãi suất. Con số dựa vào các quyết định trước đây của Fed; từ câu cho cuộc họp tháng 3/2027 còn tính tới lợi suất trái phiếu Kho bạc Mỹ ngắn hạn, nơi thể hiện kỳ vọng của thị trường. Radar AI không đọc phát biểu của Fed và vẫn yếu nhất vào lúc Fed đổi hướng. Mỗi câu khoá một lần, đặt cạnh tần suất quá khứ, và chốt bằng số của Fed New York.",
          "Mỗi tháng, Radar AI cho biết khả năng lạm phát Mỹ ở lần công bố tới tăng, giữ hay giảm. Mười một trên mười hai tháng của phép so đã biết, nên phần phải đoán chỉ là giá đổi bao nhiêu trong một tháng, dựa vào nhịp theo mùa và đà gần đây. Con số khoá một lần trước giờ công bố và chốt bằng số của Cục Thống kê Lao động Mỹ.",
        ],
      },
      {
        id: "khong-lam",
        title: "Điều chúng tôi không làm",
        body: [],
        points: [
          "Không đưa tỉ lệ cược, không dẫn tới nhà cái, không khuyên đặt cược hay đầu tư.",
          "Không hiện ngày sinh và không viết bài đọc huyền học cho cầu thủ chưa đủ 18 tuổi.",
          "Không dùng huyền học cho các con số tài chính.",
          "Không lấy dữ liệu từ nguồn không cho phép; mỗi con số đều ghi nguồn ngay tại trang.",
        ],
      },
    ],
    record: {
      title: "Radar AI đã được kiểm thế nào",
      intro: (b) => `Trước khi dùng, Radar AI được chạy lại trên ${b.matches.toLocaleString("vi-VN")} trận ${b.competition} (${b.seasons}), mỗi trận chỉ được dùng những gì đã biết trước giờ bóng lăn.`,
      head: ["", "Radar AI", "Mốc tần suất"],
      rows: (b) => [
        ["Đoán đúng kết quả", pct(b.accuracy, "vi"), pct(b.baseline_accuracy, "vi")],
        ["Điểm Brier (thấp hơn là tốt hơn)", num(b.brier, "vi"), num(b.baseline_brier, "vi")],
      ],
      note: "Radar AI hơn mốc tần suất nhưng vẫn kém mức dự báo của thị trường. Kết quả thật từ nay về sau được chấm công khai ở từng trang trận.",
      none: "Radar AI chưa được đăng ký nên chưa có số liệu kiểm lại.",
    },
  },
  en: {
    title: "How it works",
    metaTitle: "How Radar AI works, and where it falls short",
    description: "How Sports Finance Radar works out team strength, match probabilities, season forecasts and day readings, and how it scores itself.",
    lead: "This page says what each number on Sports Finance Radar means, what it is based on and where it is still weak. The detailed method is our own work and stays private; what we make public is the outcome: every forecast is locked before kick-off and scored where anyone can see.",
    link: "How it works",
    sections: [
      {
        id: "three-layers",
        title: "Three layers, kept apart",
        body: ["Every match and player page is split into three layers, each clearly labelled:"],
        points: [
          "Data: what has happened. Scores, tables and form, from named sources.",
          "Radar AI: what may happen, worked out from the data. Always a probability, never a claim.",
          "Mysticism: a reading from the traditional stem-and-branch calendar, offered as a cultural lens. It ignores form and scores, and is never blended into Radar AI's numbers.",
        ],
      },
      {
        id: "strength",
        title: "Team strength",
        body: [
          "Each team carries a strength rating, the Radar Index, updated after every match from the result and the opponent faced.",
          "Alongside the rating sits a measure of how sure we are. We know less about a newly promoted side or a team returning from a long break, so their forecasts are more cautious.",
        ],
      },
      {
        id: "matches",
        title: "Match probabilities",
        body: [
          "From the two teams' strength and who is at home, Radar AI gives three numbers: home win, draw, away win.",
          "Below the three numbers is a 90% range for each of them, taken from how sure we are of the two teams' Radar Index. We tested it before showing it, on three seasons of the five big leagues: freeze the Index, then see how each team does over roughly the next three months. Results fell inside the 90% range 91.5% of the time. We ran the same test on the Champions League and it did not pass: the 90% range came out too narrow there, so cup matches do not carry one.",
          "A forecast is locked about 96 hours before kick-off. Once locked, nobody can edit it, including us: each one carries a hash and a lock time written by the database itself. If a match is moved by 24 hours or more, it is locked again for the new date; the old forecast stays in the ledger and is not scored.",
          "Radar AI does not yet know about injuries, line-ups or suspensions. That is its biggest weakness today.",
        ],
      },
      {
        id: "season",
        title: "Season forecast",
        body: [
          "Radar AI simulates the rest of the season many times, ranking the table by the league's own rules each time, then counts where every team finishes.",
          "A team's title chance is the share of runs it finishes top. The table is recalculated when a new result comes in.",
          "When a team's number moves a lot in about a week, Radar AI reruns the season as if that team's matches, then everyone else's, had not been played. That lets the question page say how much of the move came from the team's own matches and how much from the others.",
        ],
      },
      {
        id: "europe",
        title: "Radar Index for Europe and the Champions League",
        body: [
          "European cup matches bring together clubs from different leagues. Radar Index puts every club from the five domestic leagues and the Champions League on one scale, so a club from one league can be compared with a club from another.",
          "A club without enough matches in our data is clearly marked as an estimate. The chances of finishing in the top 8 and top 24 come from simulating the remaining league-phase matches.",
        ],
      },
      {
        id: "mysticism",
        title: "The day reading",
        body: [
          "The day reading is based on the traditional stem-and-branch calendar: it compares the birth years of a squad's adult players with the match day, using the traditional harmonious and clashing pairings.",
          "We do not claim this reading can predict football. It is locked before kick-off and scored in public exactly like Radar AI, so anyone can see how it does.",
        ],
      },
      {
        id: "scoring",
        title: "Scoring ourselves",
        body: [
          "After each match, every forecast gets a Brier score: take the probability given to each outcome, subtract what happened (1 if it did, 0 if not), square it, and add the three up. Zero is perfect and 2 is completely wrong; lower is better.",
          "For example: 60% home win, 25% draw, 15% away win, and the home side wins. The score is 0.4² + 0.25² + 0.15² = 0.245.",
          "A score only means something next to a baseline. Ours is someone who knows nothing about the two teams and always quotes the league's base rates. A forecast that cannot beat that has no value yet.",
        ],
      },
      {
        id: "finance",
        title: "Questions on exchange rates, interest rates and inflation",
        body: [
          "Each month Radar AI answers one question: will EUR/USD be above each of several levels on the closing day? The numbers rest on how much the European Central Bank's published rate has moved recently, so they say how far it could travel, not whether it will rise or fall.",
          "The probabilities are locked the moment the question opens, and those are the numbers that get a Brier score. Each level has only two outcomes, so the score here is averaged across levels and runs from 0 to 1. It cannot be compared directly with match scores.",
          "Before each scheduled Fed meeting, Radar AI gives the chance of a cut, a hold or a rise. It looks at the Fed's past decisions and, from the March 2027 meeting on, at short-term US Treasury yields, where market expectations show up. It does not read Fed speeches and is still weakest when the Fed changes direction. Each question is locked once, shown next to past frequencies, and settled on New York Fed figures.",
          "Each month Radar AI gives the chance that US inflation rises, holds or falls at the next release. Eleven of the twelve months in the comparison are already known, so the only thing to estimate is one month of price changes, from seasonal patterns and the recent pace. The numbers are locked once, before the release, and settled on U.S. Bureau of Labor Statistics figures.",
        ],
      },
      {
        id: "limits",
        title: "What we do not do",
        body: [],
        points: [
          "No betting odds, no links to bookmakers, no betting or investment advice.",
          "No birth dates and no mystic readings for players under 18.",
          "No mysticism applied to financial figures.",
          "No data from sources that do not allow it; every number names its source on the page.",
        ],
      },
    ],
    record: {
      title: "How Radar AI was checked",
      intro: (b) => `Before going live, Radar AI was replayed over ${b.matches.toLocaleString("en-GB")} ${b.competition} matches (${b.seasons}), using only what was known before each kick-off.`,
      head: ["", "Radar AI", "Base rates"],
      rows: (b) => [
        ["Correct result", pct(b.accuracy, "en"), pct(b.baseline_accuracy, "en")],
        ["Brier score (lower is better)", num(b.brier, "en"), num(b.baseline_brier, "en")],
      ],
      note: "Radar AI beats base rates but still trails the market's forecasts. From here on, live results are scored in public on each match page.",
      none: "Radar AI is not registered yet, so there are no check results to show.",
    },
  },
};

export const methodText = (locale: Locale) => TEXT[locale];
