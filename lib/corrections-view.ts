import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";

/** Trang Sổ đính chính dữ liệu: những lần dữ liệu trận bị sửa sau khi đã lên trang. Hàm thuần, chữ theo từng ngôn ngữ. */
const PATHS: Record<Locale, string> = { vi: "/vi/dinh-chinh", en: "/en/corrections" };
export const correctionsPath = (locale: Locale) => PATHS[locale];
export const correctionsAlternates = (locale: Locale) => ({
  canonical: PATHS[locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[l]])), "x-default": PATHS[DEFAULT_LOCALE] },
});

export type Revision = {
  id: number; match_id: number; kind: "result" | "kickoff" | "refused"; changed_at: string;
  old_status: string; new_status: string;
  old_home_score: number | null; old_away_score: number | null; new_home_score: number | null; new_away_score: number | null;
  old_kickoff_at: string; new_kickoff_at: string;
};

/** Bốn loại việc người đọc cần phân biệt. `withdrawn`: nguồn rút lại một kết quả đã công bố (về chưa đá, hoãn, huỷ). */
export type Event = "score" | "withdrawn" | "kept" | "moved";
export const EVENTS = ["score", "withdrawn", "kept", "moved"] as const satisfies readonly Event[];
export const eventOf = (r: Pick<Revision, "kind" | "new_status">): Event =>
  r.kind === "refused" ? "kept" : r.kind === "kickoff" ? "moved" : r.new_status === "finished" ? "score" : "withdrawn";

export const score = (home: number | null, away: number | null) => (home === null || away === null ? null : `${home}–${away}`);

type Text = {
  title: string; description: string; intro: string; why: string; empty: string; limited: (n: number) => string;
  columns: { when: string; match: string; what: string };
  event: Record<Event, string>; count: Record<Event, string>;
  status: Record<string, string>;
  detail: {
    score: (before: string | null, after: string | null) => string;
    withdrawn: (before: string | null, status: string) => string;
    kept: (kept: string | null, status: string) => string;
    /** Kết quả hiện nay của một trận từng bị rút kết quả: cho thấy nguồn đã trả lại hay chưa. */
    now: (current: string) => string;
    moved: string; to: string;
  };
  unknownMatch: string; scoreboard: string;
};

const TEXT: Record<Locale, Text> = {
  vi: {
    title: "Sổ đính chính dữ liệu",
    description: "Mỗi lần nguồn sửa kết quả một trận, dời giờ một trận đã có dự đoán khoá, hoặc trang từ chối một lượt dữ liệu sai, đều ghi lại ở đây.",
    intro: "Dữ liệu trận đến từ nguồn bên ngoài và nguồn có lúc sửa lại. Mỗi lần một điều đã lên trang bị đổi, máy tự ghi một dòng vào sổ này. Không ai sửa hay xoá dòng nào bằng tay.",
    why: "Vì sao công bố: điểm chấm dự đoán dựa trên kết quả trận. Kết quả mà đổi lặng lẽ thì điểm chấm không còn kiểm được. Khi tỉ số bị sửa sau lúc chấm, dự đoán được chấm lại theo tỉ số mới và bản chấm cũ vẫn được giữ.",
    empty: "Chưa có lần đính chính nào được ghi.",
    limited: (n) => `Đang hiện ${n} lần gần nhất.`,
    columns: { when: "Lúc ghi", match: "Trận", what: "Điều đã đổi" },
    event: { score: "Nguồn sửa tỉ số", withdrawn: "Nguồn rút kết quả", kept: "Trang giữ kết quả", moved: "Dời giờ đá" },
    count: { score: "lần nguồn sửa tỉ số", withdrawn: "lần nguồn rút kết quả", kept: "lần trang giữ kết quả", moved: "lần dời giờ đá" },
    status: { scheduled: "chưa đá", live: "đang đá", halftime: "nghỉ giữa hiệp", finished: "đã xong", postponed: "hoãn", cancelled: "huỷ" },
    detail: {
      score: (before, after) => `Tỉ số ${before ?? "?"} được sửa thành ${after ?? "?"}.`,
      withdrawn: (before, status) => `Kết quả ${before ?? "?"} bị nguồn báo lại là “${status}”.`,
      kept: (kept, status) => `Nguồn báo lại là “${status}” sau khi trận đã có kết quả. Trang không nhận và giữ ${kept ?? "kết quả cũ"}.`,
      now: (current) => `Hiện trận ghi ${current}.`,
      moved: "Trận đã có dự đoán khoá, nên dự đoán được khoá lại theo giờ mới:", to: "thành",
    },
    unknownMatch: "Trận không còn trong lịch",
    scoreboard: "Bảng điểm dự đoán",
  },
  en: {
    title: "Data corrections log",
    description: "Every time the source corrects a result, moves a match that already has a locked forecast, or the site refuses a faulty update, it is recorded here.",
    intro: "Match data comes from an outside source, and the source sometimes revises it. Whenever something already shown on the site changes, a line is written to this log automatically. Nobody edits or removes lines by hand.",
    why: "Why this is public: forecasts are scored against match results. If results could change quietly, the scores could not be checked. When a score is corrected after scoring, the forecast is scored again on the new result and the earlier score is kept on record.",
    empty: "No corrections have been recorded yet.",
    limited: (n) => `Showing the ${n} most recent.`,
    columns: { when: "Recorded", match: "Match", what: "What changed" },
    event: { score: "Source corrected the score", withdrawn: "Source withdrew the result", kept: "Site kept the result", moved: "Kick-off moved" },
    count: { score: "score corrections by the source", withdrawn: "results withdrawn by the source", kept: "results the site kept", moved: "kick-offs moved" },
    status: { scheduled: "not started", live: "in play", halftime: "half-time", finished: "finished", postponed: "postponed", cancelled: "cancelled" },
    detail: {
      score: (before, after) => `The score ${before ?? "?"} was corrected to ${after ?? "?"}.`,
      withdrawn: (before, status) => `The result ${before ?? "?"} was reported again as “${status}”.`,
      kept: (kept, status) => `The source reported “${status}” after the match already had a result. The site refused it and kept ${kept ?? "the earlier result"}.`,
      now: (current) => `The match now stands at ${current}.`,
      moved: "The match already had a locked forecast, so the forecast was locked again for the new time:", to: "to",
    },
    unknownMatch: "Match no longer in the schedule",
    scoreboard: "Prediction scoreboard",
  },
};
export const correctionsText = (locale: Locale) => TEXT[locale];

export const tally = (rows: readonly Pick<Revision, "kind" | "new_status">[]): Record<Event, number> => {
  const out: Record<Event, number> = { score: 0, withdrawn: 0, kept: 0, moved: 0 };
  for (const r of rows) out[eventOf(r)] += 1;
  return out;
};
