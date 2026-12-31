/** Chữ của bảng xem nhanh. Tệp riêng để đi cùng gói tải khi bấm, không nằm trong phần tải ngay của trang chủ. */
export const PEEK_TEXT = {
  vi: {
    title: (home: string, away: string) => `Xem nhanh ${home} – ${away}`, close: "Đóng xem nhanh", locked: "Khoá trước giờ bóng lăn", homeWin: "Chủ thắng", awayWin: "Khách thắng",
    likely: (h: number, a: number, p: number) => `Tỉ số dễ xảy ra nhất: ${h}–${a} (${p}%)`, now: "Hiện tại", rank: "Hạng", form: "5 trận gần nhất", letter: { W: "T", D: "H", L: "B" }, result: { W: "Thắng", D: "Hoà", L: "Thua" },
    source: "Người ghi bàn, thẻ và thống kê từ Highlightly, có thể được chỉnh sau trận.",
  },
  en: {
    title: (home: string, away: string) => `Quick view: ${home} v ${away}`, close: "Close quick view", locked: "Locked before kick-off", homeWin: "Home win", awayWin: "Away win",
    likely: (h: number, a: number, p: number) => `Most likely score: ${h}–${a} (${p}%)`, now: "Right now", rank: "Rank", form: "Last 5", letter: { W: "W", D: "D", L: "L" }, result: { W: "Win", D: "Draw", L: "Loss" },
    source: "Scorers, cards and stats come from Highlightly and may be revised after the match.",
  },
} as const;
