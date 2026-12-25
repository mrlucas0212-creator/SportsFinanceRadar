import { emptyDraft, slugify, type Draft, type Kind, type Role, type Status } from "./article.ts";
import { vnDay, vnMoment } from "./time.ts";
import type { Fact } from "../fact-suggest.ts";
import { stakeLines, type Stake, type StakeKind } from "../stakes-view.ts";

/** Bàn làm việc của ban biên tập: việc cần làm, trận đáng viết, bài tranh ý. Hàm thuần; giờ hiện tại do nơi gọi đưa vào. */
export type DeskItem = { id: number; translation_group: string; lang: "vi" | "en"; kind: Kind; title: string; status: Status; updated_at: string; published_at: string | null; created_by: string; match_id: number | null };
export type DeskMatch = { id: number; kickoff_at: string; confirmed: boolean; status: string; home_team_id: number; away_team_id: number; home: string; away: string; competition_id: number | null };
export type Task = { key: string; title: string; why: string; urgent: boolean; ids: number[] };

const DAY = 86_400_000;
export const isLive = (x: Pick<DeskItem, "status" | "published_at">, now: number) => x.status === "published" && x.published_at !== null && Date.parse(x.published_at) <= now;
export const isScheduled = (x: Pick<DeskItem, "status" | "published_at">, now: number) => x.status === "published" && x.published_at !== null && Date.parse(x.published_at) > now;

// --- Trùng ý ---

/** Từ đệm không đổi điều bài trả lời. "là gì", "vì sao", "cách" được giữ vì chúng đổi ý. */
const FILLER = new Set("va cua cho voi trong theo tu nhung cac mot nhu the nay kia den khi thi ma o tai ve the a an of to in on and for with at by from".split(" "));
const tokens = (title: string) => new Set(slugify(title).split("-").filter((w) => w && !FILLER.has(w)));
const numbers = (t: Set<string>) => [...t].filter((w) => /^\d+$/.test(w)).sort().join(",");

/** Hai tiêu đề nhắm cùng một ý: đủ dài, cùng các con số, và từ 60% số từ nội dung giống nhau. */
export function sameIntent(a: string, b: string): boolean {
  const x = tokens(a), y = tokens(b);
  if (Math.min(x.size, y.size) < 3 || numbers(x) !== numbers(y)) return false;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared) >= 0.6;
}

type Subject = { id: number | null; lang: string; kind: Kind; title: string; match_id: number | null };
/** Bài khác đã nhận ý này. Hai bài tranh một câu tìm kiếm thì cả hai cùng yếu: nên gộp hoặc đổi góc. */
export function intentClash<T extends Subject & { status: Status }>(me: Subject, others: readonly T[]): { other: T; why: "match" | "title" } | null {
  for (const o of others) {
    if (o.id === me.id || o.lang !== me.lang || o.status === "withdrawn") continue;
    if (me.match_id !== null && o.match_id === me.match_id) {
      if (o.kind === me.kind) return { other: o, why: "match" };
      continue; // cùng trận nhưng khác loại (nhận định, tường thuật): tiêu đề giống nhau là đúng
    }
    if (sameIntent(me.title, o.title)) return { other: o, why: "title" };
  }
  return null;
}

// --- Việc cần làm ---

export function deskTasks(input: { items: readonly DeskItem[]; edits: ReadonlySet<number>; kickoffs: ReadonlyMap<number, string>; now: number; me: string; role: Role }): Task[] {
  const { items, edits, kickoffs, now, me, role } = input;
  const lead = role === "owner" || role === "editor";
  const kick = (x: DeskItem) => { const k = x.match_id === null ? undefined : kickoffs.get(x.match_id); return k === undefined ? null : Date.parse(k); };
  const open = (x: DeskItem) => x.status === "draft" || x.status === "submitted" || x.status === "changes_requested" || x.status === "approved";
  const own = (x: DeskItem) => lead || x.created_by === me;
  const pick = (test: (x: DeskItem) => boolean) => items.filter((x) => own(x) && test(x));
  const late = pick((x) => x.kind === "preview" && open(x) && kick(x) !== null && kick(x)! <= now);
  const wrong = pick((x) => x.kind === "preview" && isScheduled(x, now) && kick(x) !== null && kick(x)! <= Date.parse(x.published_at!));
  const soon = pick((x) => x.kind === "preview" && open(x) && kick(x) !== null && kick(x)! > now && kick(x)! - now <= DAY);
  const rest = (x: DeskItem) => !late.includes(x) && !soon.includes(x);
  const twins = new Set(items.filter((x) => x.status !== "withdrawn").map((x) => `${x.translation_group}|${x.lang}`));
  const live = pick((x) => isLive(x, now));
  const clash = live.filter((x) => { const c = intentClash(x, live); return c !== null && x.id < c.other.id; });
  const tasks: (Omit<Task, "ids"> & { list: DeskItem[] })[] = [
    { key: "wrong", title: "Hẹn đăng sau giờ bóng lăn", why: "Trận dời giờ sớm hơn. Huỷ hẹn rồi đăng trước khi trận bắt đầu.", urgent: true, list: wrong },
    { key: "soon", title: "Nhận định chưa lên web, trận đá trong 24 giờ", why: "Qua giờ bóng lăn thì bài nhận định không đăng được nữa.", urgent: true, list: soon },
    { key: "submitted", title: "Chờ duyệt", why: "Đọc bài, đối chiếu các dữ kiện tự nhập, rồi duyệt hoặc trả lại.", urgent: false, list: lead ? pick((x) => x.status === "submitted" && rest(x)) : [] },
    { key: "edits", title: "Bản sửa chờ đưa lên web", why: "Người đọc vẫn đang thấy bản cũ.", urgent: false, list: pick((x) => edits.has(x.id)) },
    { key: "approved", title: "Đã duyệt, chưa đăng", why: "Còn một bước: đăng hoặc hẹn giờ.", urgent: false, list: lead ? pick((x) => x.status === "approved" && rest(x)) : [] },
    { key: "changes", title: "Cần sửa theo ghi chú", why: "Người duyệt đã trả lại kèm ghi chú.", urgent: false, list: pick((x) => x.status === "changes_requested" && rest(x)) },
    { key: "late", title: "Nhận định đã lỡ giờ bóng lăn", why: "Đổi loại bài sang Tường thuật hoặc Phân tích, hoặc bỏ.", urgent: false, list: late },
    { key: "clash", title: "Hai bài đang đăng tranh một ý", why: "Gộp phần hay vào một bài rồi gỡ bài kia, hoặc đổi góc của một bài.", urgent: false, list: clash },
    // Nhận định của trận đã đá thì viết bản kia không còn ích gì.
    { key: "twin", title: "Chưa có bản ngôn ngữ kia", why: "Viết riêng từ cùng dữ kiện, không dịch máy.", urgent: false, list: live.filter((x) => !twins.has(`${x.translation_group}|${x.lang === "vi" ? "en" : "vi"}`) && (x.kind === "preview" ? (kick(x) ?? 0) > now : x.kind !== "recap")) },
    { key: "old", title: "Bài giải thích, tài chính đã quá sáu tháng", why: "Đọc lại: số và điều lệ có thể đã đổi.", urgent: false, list: live.filter((x) => (x.kind === "explainer" || x.kind === "finance") && now - Date.parse(x.updated_at) > 182 * DAY) },
    { key: "scheduled", title: "Đang hẹn giờ", why: "Tự lên web đúng giờ, không cần làm gì.", urgent: false, list: pick((x) => isScheduled(x, now) && !wrong.includes(x)) },
  ];
  return tasks.filter((t) => t.list.length > 0).map(({ list, ...t }) => ({ ...t, ids: list.map((x) => x.id) }));
}

// --- Trận đáng viết ---

export type Shares = { p_home: number; p_draw: number | null; p_away: number };
export type Idea = { match: DeskMatch; reason: string };
const SPOT: Record<StakeKind, string> = { title: "khả năng vô địch", top4: "khả năng vào top 4", relegation: "khả năng xuống hạng" };

/**
 * Trận sắp đá đã có dự đoán khoá mà chưa có bài nhận định tiếng Việt. Xếp theo mức kết quả trận làm đổi cuộc đua, rồi tới trận khó đoán nhất.
 * Chỉ nói lý do bằng số đang có trên trang; không có điểm tổng hợp tự nghĩ ra.
 */
export function storyIdeas(input: { matches: readonly DeskMatch[]; items: readonly DeskItem[]; stakes: ReadonlyMap<number, Stake[]>; shares: ReadonlyMap<number, Shares>; now: number }, limit = 6): Idea[] {
  const { matches, items, stakes, shares, now } = input;
  const taken = new Set(items.filter((x) => x.lang === "vi" && x.kind === "preview" && x.status !== "withdrawn").map((x) => x.match_id));
  return matches
    .filter((m) => m.status === "scheduled" && m.confirmed && Date.parse(m.kickoff_at) > now && !taken.has(m.id) && shares.has(m.id))
    .map((match) => {
      const p = shares.get(match.id)!, top = Math.max(p.p_home, p.p_draw ?? 0, p.p_away);
      const line = stakeLines(stakes.get(match.id) ?? [], match.home_team_id)[0] ?? null;
      const name = line?.team_id === match.home_team_id ? match.home : match.away;
      const reason = line ? `Thắng hay thua làm ${SPOT[line.kind]} của ${name} đổi ${Math.round(line.swing * 100)} điểm phần trăm.` : `Kết quả dễ xảy ra nhất theo Radar AI là ${Math.round(top * 100)}%.`;
      return { match, reason, swing: line?.swing ?? 0, top };
    })
    .sort((a, b) => b.swing - a.swing || a.top - b.top || a.match.id - b.match.id)
    .slice(0, limit)
    .map(({ match, reason }) => ({ match, reason }));
}

/** Khung bài nhận định: máy điền phần máy biết chắc (liên kết, giờ đá, dữ kiện, nguồn), chừa trống phần phải nghĩ. */
export function seedPreview(m: DeskMatch, facts: readonly Fact[], authorId: number | null, siteUrl: string): Draft {
  const pair = `${m.home} – ${m.away}`, day = vnDay(m.kickoff_at), [time] = vnMoment(m.kickoff_at).split(", ");
  const year = new Date(Date.parse(m.kickoff_at) + 7 * 3_600_000).getUTCFullYear();
  return {
    ...emptyDraft(), kind: "preview", author_id: authorId, competition_id: m.competition_id, team_id: m.home_team_id, match_id: m.id,
    title: `${pair} ${day}:`, slug: slugify(`nhan dinh ${m.home} ${m.away} ${day.replace("/", " ")} ${year}`), seo_title: `Nhận định ${pair} ${day}, dự đoán tỉ số`,
    facts: [{ label: "Giờ đá (giờ Việt Nam)", value: `${time}, ${day}` }, ...facts],
    sections: [{ layer: "data", heading: "", text: "" }, { layer: "model", heading: "Radar AI đọc trận này thế nào", text: "" }],
    faq: [{ q: `${pair} đá lúc mấy giờ?`, a: `${time} ngày ${day} theo giờ Việt Nam.` }],
    sources: `football-data.org | https://www.football-data.org/\nCách tính của Sports Finance Radar | ${siteUrl}/vi/cach-tinh`,
  };
}
