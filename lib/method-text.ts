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
    description: "Sports Finance Radar tính sức mạnh đội bóng, xác suất trận đấu, dự báo cả mùa và bài đọc ngày như thế nào, và tự chấm điểm ra sao.",
    lead: "Mọi con số trên Sports Finance Radar đều có cách tính nói được bằng lời. Trang này giải thích từng con số, và cả những chỗ chúng tôi còn yếu.",
    link: "Cách tính",
    sections: [
      {
        id: "ba-lop",
        title: "Ba lớp, không trộn vào nhau",
        body: ["Mỗi trang trận và trang cầu thủ chia làm ba lớp, lớp nào cũng ghi rõ tên:"],
        points: [
          "Số liệu: điều đã xảy ra. Tỉ số, bảng xếp hạng, phong độ, lấy từ nguồn có ghi tên.",
          "Mô hình: điều có thể xảy ra, tính từ số liệu. Luôn là xác suất, không bao giờ là lời khẳng định.",
          "Huyền học: bài đọc theo lịch can chi, một cách nhìn văn hoá. Nó không dùng phong độ hay tỉ số, và không được cộng vào con số của mô hình.",
        ],
      },
      {
        id: "suc-manh",
        title: "Sức mạnh đội bóng",
        body: [
          "Mỗi đội có một điểm sức mạnh. Thắng đội mạnh hơn thì điểm tăng nhiều, thắng đội yếu hơn thì tăng ít; thua thì ngược lại. Đá sân nhà được tính là một lợi thế.",
          "Đi kèm điểm sức mạnh là độ chắc chắn. Đội mới lên hạng hoặc vừa nghỉ dài thì chúng tôi biết ít hơn, nên độ chắc chắn thấp hơn và dự đoán cho họ cũng dè dặt hơn.",
          "Điểm được tính lại từ đầu qua các mùa gần đây mỗi lần cần dùng, nên một kết quả bị nguồn sửa sẽ tự được tính lại đúng.",
        ],
      },
      {
        id: "tran-dau",
        title: "Xác suất một trận đấu",
        body: [
          "Từ chênh lệch sức mạnh, mô hình ước lượng số bàn mỗi đội thường ghi trong một trận như vậy, rồi tính khả năng của từng tỉ số. Cộng các tỉ số lại thành ba con số: chủ nhà thắng, hoà, khách thắng.",
          "Dự đoán được khoá khi còn khoảng 48 giờ tới giờ bóng lăn. Sau khi khoá, không ai sửa được, kể cả chúng tôi: mỗi dự đoán mang một mã băm và giờ khoá do cơ sở dữ liệu tự ghi.",
          "Mô hình chưa biết chấn thương, đội hình ra sân hay thẻ phạt. Đây là điểm yếu lớn nhất hiện nay.",
        ],
      },
      {
        id: "ca-mua",
        title: "Dự báo cả mùa",
        body: [
          "Mô hình đá thử phần còn lại của mùa 10.000 lần. Mỗi lần, tỉ số từng trận được rút ngẫu nhiên theo xác suất ở trên, và sức mạnh mỗi đội cũng được xê dịch trong khoảng chưa chắc chắn của nó. Cuối mỗi lần, bảng xếp hạng được xếp theo đúng điều lệ của giải.",
          "Xác suất vô địch của một đội là tỉ lệ số lần đội đó đứng đầu. Bảng chỉ được tính lại khi có kết quả trận mới.",
        ],
      },
      {
        id: "chau-au",
        title: "Lucas Index châu Âu và Champions League",
        body: [
          "Ở cúp châu Âu, các đội đến từ nhiều giải khác nhau. Lucas Index được tính chung một bảng cho năm giải quốc nội và Champions League: mọi đội bắt đầu từ cùng một mức, và mỗi trận cúp giữa hai đội khác giải là một lần đo chênh lệch giữa hai giải đó. Không có hệ số riêng cho từng giải.",
          "Bảng chỉ số chung được chụp mỗi ngày một lần, lúc đầu ngày theo giờ UTC. Đội chưa có trận nào trong dữ liệu nhận mức trung bình với độ chưa chắc chắn lớn nhất và được ghi là ước lượng.",
          "Cơ hội vào tốp 8 và tốp 24 đến từ 10.000 lần đá thử các trận còn lại của vòng phân hạng, tính lại khi có kết quả mới ở cúp hoặc ở năm giải quốc nội. Mô hình học theo tỉ số sau 90 phút, kể cả khi trận có hiệp phụ.",
        ],
      },
      {
        id: "huyen-hoc",
        title: "Bài đọc ngày",
        body: [
          "Bài đọc ngày so địa chi năm sinh của từng cầu thủ trưởng thành trong đội với địa chi của ngày thi đấu tại nơi diễn ra trận. Quan hệ hợp (tam hợp, lục hợp) được tính là thuận, quan hệ xung hoặc hại là nghịch.",
          "Đội có nhiều quan hệ thuận hơn được nghiêng nhẹ so với mốc tần suất chung của giải. Mức nghiêng được giữ nhỏ có chủ ý.",
          "Chúng tôi không khẳng định bài đọc này dự đoán được bóng đá. Nó được khoá trước trận và chấm điểm công khai y như mô hình, để ai cũng tự thấy kết quả.",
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
      title: "Mô hình trận đã được kiểm thế nào",
      intro: (b) => `Trước khi dùng, mô hình được chạy lại trên ${b.matches.toLocaleString("vi-VN")} trận ${b.competition} (${b.seasons}), mỗi trận chỉ được dùng những gì đã biết trước giờ bóng lăn.`,
      head: ["", "Mô hình", "Mốc tần suất"],
      rows: (b) => [
        ["Đoán đúng kết quả", pct(b.accuracy, "vi"), pct(b.baseline_accuracy, "vi")],
        ["Điểm Brier (thấp hơn là tốt hơn)", num(b.brier, "vi"), num(b.baseline_brier, "vi")],
      ],
      note: "Mô hình hơn mốc tần suất nhưng vẫn kém mức dự báo của thị trường. Kết quả thật từ nay về sau được chấm công khai ở từng trang trận.",
      none: "Mô hình trận chưa được đăng ký nên chưa có số liệu kiểm lại.",
    },
  },
  en: {
    title: "How it works",
    description: "How Sports Finance Radar works out team strength, match probabilities, season forecasts and day readings, and how it scores itself.",
    lead: "Every number on Sports Finance Radar comes from a method we can explain in plain words. This page walks through each one, including where we are still weak.",
    link: "How it works",
    sections: [
      {
        id: "three-layers",
        title: "Three layers, kept apart",
        body: ["Every match and player page is split into three layers, each clearly labelled:"],
        points: [
          "Data: what has happened. Scores, tables and form, from named sources.",
          "Model: what may happen, worked out from the data. Always a probability, never a claim.",
          "Mysticism: a reading from the traditional stem-and-branch calendar, offered as a cultural lens. It ignores form and scores, and is never blended into the model's numbers.",
        ],
      },
      {
        id: "strength",
        title: "Team strength",
        body: [
          "Each team carries a strength rating. Beating a stronger side moves it up a lot, beating a weaker side only a little; losing works the other way. Playing at home counts as an advantage.",
          "Alongside the rating sits a measure of how sure we are. We know less about a newly promoted side or a team returning from a long break, so their forecasts are more cautious.",
          "Ratings are rebuilt from recent seasons each time they are needed, so a result corrected by the source is picked up automatically.",
        ],
      },
      {
        id: "matches",
        title: "Match probabilities",
        body: [
          "From the gap in strength, the model estimates how many goals each side usually scores in a game like this, then the chance of every scoreline. Adding the scorelines up gives three numbers: home win, draw, away win.",
          "A forecast is locked about 48 hours before kick-off. Once locked, nobody can edit it, including us: each one carries a hash and a lock time written by the database itself.",
          "The model does not yet know about injuries, line-ups or suspensions. That is its biggest weakness today.",
        ],
      },
      {
        id: "season",
        title: "Season forecast",
        body: [
          "The model plays out the rest of the season 10,000 times. Each time, every score is drawn at random from the probabilities above, and each team's strength is nudged within its range of uncertainty. At the end of each run the table is ranked by the league's own rules.",
          "A team's title chance is the share of runs it finishes top. The table is only recalculated when a new result comes in.",
        ],
      },
      {
        id: "europe",
        title: "Lucas Index for Europe and the Champions League",
        body: [
          "European cup matches bring together clubs from different leagues. Lucas Index is kept as one table across the five domestic leagues and the Champions League: every club starts from the same level, and each cup match between clubs from two leagues measures the gap between those leagues. There is no separate factor per league.",
          "The shared table is recorded once a day, at the start of the day in UTC. A club with no match in our data gets the average level with the widest uncertainty and is marked as an estimate.",
          "The chances of finishing in the top 8 and top 24 come from playing the remaining league-phase matches 10,000 times, recalculated when there is a new result in the cup or in the five domestic leagues. The model learns from the score after 90 minutes, even when a match goes to extra time.",
        ],
      },
      {
        id: "mysticism",
        title: "The day reading",
        body: [
          "The day reading compares the birth-year branch of each adult player in a squad with the branch of the match day at the venue. Harmonious pairings count in a team's favour; clashing or harmful pairings count against.",
          "The side with more favourable pairings is tilted slightly away from the league's base rates. The tilt is kept small on purpose.",
          "We do not claim this reading can predict football. It is locked before kick-off and scored in public exactly like the model, so anyone can see how it does.",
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
      title: "How the match model was checked",
      intro: (b) => `Before going live, the model was replayed over ${b.matches.toLocaleString("en-GB")} ${b.competition} matches (${b.seasons}), using only what was known before each kick-off.`,
      head: ["", "Model", "Base rates"],
      rows: (b) => [
        ["Correct result", pct(b.accuracy, "en"), pct(b.baseline_accuracy, "en")],
        ["Brier score (lower is better)", num(b.brier, "en"), num(b.baseline_brier, "en")],
      ],
      note: "The model beats base rates but still trails the market's forecasts. From here on, live results are scored in public on each match page.",
      none: "The match model is not registered yet, so there are no check results to show.",
    },
  },
};

export const methodText = (locale: Locale) => TEXT[locale];
