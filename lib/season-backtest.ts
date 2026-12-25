/**
 * Kết quả kiểm lại dự báo cả mùa trên các mùa đã kết thúc (24/12/2026): năm giải, mùa 2024/25 và 2025/26, mỗi tuần một mốc.
 * Ở mỗi mốc, mô hình chỉ thấy các trận đã đá tới lúc đó, mô phỏng phần còn lại, rồi so với bảng xếp hạng cuối mùa.
 * Chỉ có kết quả, không có tham số mô hình. Chạy lại phép kiểm thì cập nhật các con số ở đây.
 */
export const SEASON_BACKTEST = {
  probabilities: 19_500,
  league_seasons: 10,
  /** Mỗi dòng: trong `n` lần mô hình nói trung bình `said`, điều đó đã xảy ra `happened` phần số lần. */
  bins: [
    { said: 0.05, happened: 0.054, n: 1872 },
    { said: 0.167, happened: 0.185, n: 1231 },
    { said: 0.368, happened: 0.376, n: 1004 },
    { said: 0.62, happened: 0.595, n: 830 },
    { said: 0.827, happened: 0.791, n: 455 },
    { said: 0.948, happened: 0.94, n: 336 },
  ],
  /** Sai số (Brier) thấp hơn bao nhiêu so với cách đoán chỉ nhìn bảng xếp hạng hiện tại. */
  better_than_table: { all: 0.38, early: 0.46, title: 0.22 },
} as const;

const pct = (x: number, digits = 0) => (x * 100).toFixed(digits);

export const BACKTEST_TEXT = {
  vi: {
    title: "Tin được đến đâu",
    lead: (n: number, seasons: number) => `Chúng tôi cho Radar AI quay lại từng tuần của hai mùa đã kết thúc (2024/25 và 2025/26, năm giải, ${seasons} mùa-giải), để nó dự báo phần còn lại của mùa chỉ bằng những gì đã biết lúc đó, rồi so với bảng xếp hạng cuối mùa. Tổng cộng ${n.toLocaleString("vi-VN")} xác suất.`,
    caption: "Khi Radar AI nói một con số, điều đó đã xảy ra bao nhiêu phần trăm số lần",
    cols: { said: "Radar AI nói", happened: "Thực tế xảy ra", n: "Số lần" },
    number: (x: number) => `${pct(x, 1).replace(".", ",")}%`,
    count: (n: number) => n.toLocaleString("vi-VN"),
    versus: (b: { all: number; early: number; title: number }, seasons: number) =>
      `So với cách đoán chỉ nhìn bảng xếp hạng (đội đang trong nhóm thì coi như chắc chắn), sai số của Radar AI thấp hơn ${pct(b.all)}%, và thấp hơn ở cả ${seasons} mùa-giải. Lợi thế lớn nhất ở đầu mùa (${pct(b.early)}%), nhỏ nhất ở câu hỏi vô địch (${pct(b.title)}%).`,
    limits: "Giới hạn",
    caveats: [
      "Đây là kiểm lại trên quá khứ, không phải thành tích đã công bố. Câu hỏi của mùa này sẽ được đóng và chấm công khai khi mùa kết thúc.",
      "Tham số Radar AI được chọn trên các mùa 2017/18 đến 2021/22 của Ngoại hạng Anh và La Liga, không trùng hai mùa đem ra kiểm. Ba giải còn lại chưa từng được dùng để chọn tham số.",
      "Ở khoảng 60–85%, Radar AI hơi tự tin quá: thực tế thấp hơn con số nó nói từ 2 đến 4 điểm phần trăm.",
      "Mười mùa-giải là ít, và phép kiểm không tính trận play-off trụ hạng.",
    ],
  },
  en: {
    title: "How far to trust this",
    lead: (n: number, seasons: number) => `We sent Radar AI back to every week of two finished seasons (2024/25 and 2025/26, five leagues, ${seasons} league-seasons), let it forecast the rest of the season from only what was known then, and compared with the final table. That is ${n.toLocaleString("en-GB")} probabilities in all.`,
    caption: "When Radar AI gave a number, how often it actually happened",
    cols: { said: "Radar AI said", happened: "It happened", n: "Cases" },
    number: (x: number) => `${pct(x, 1)}%`,
    count: (n: number) => n.toLocaleString("en-GB"),
    versus: (b: { all: number; early: number; title: number }, seasons: number) =>
      `Against simply reading the league table (treating every team currently in a place as certain to stay there), Radar AI's error was ${pct(b.all)}% lower, and lower in all ${seasons} league-seasons. The gap is widest early in the season (${pct(b.early)}%) and narrowest for the title (${pct(b.title)}%).`,
    limits: "Limits",
    caveats: [
      "This is a test on the past, not a published track record. This season's questions will be resolved and scored in public when the season ends.",
      "Radar AI's parameters were chosen on the 2017/18 to 2021/22 seasons of the Premier League and La Liga, which do not overlap the two seasons tested. The other three leagues were never used to choose them.",
      "Between about 60% and 85% Radar AI is slightly overconfident: reality came in 2 to 4 percentage points below what it said.",
      "Ten league-seasons is a small sample, and the test ignores relegation play-offs.",
    ],
  },
} as const;
