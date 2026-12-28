/**
 * Dòng thời gian của trận, dựng từ các lần trạng thái hay tỉ số đổi mà trang ghi nhận (bảng `match_moments`, 0067).
 * Nguồn có độ trễ nên mọi mốc là "lúc trang ghi nhận", không được viết thành phút thi đấu. Nguồn cũng không cho người ghi bàn. Hàm thuần.
 */
export type Moment = { status: "live" | "halftime" | "finished"; score: [number, number]; at: string };
/** `fix`: nguồn sửa tỉ số (bàn không được công nhận, hay nhập nhầm), kể cả sau khi trận đã xong. */
export type TimelineEvent = { kind: "start" | "goal" | "fix" | "break" | "resume" | "end"; iso: string; /** Phút đồng hồ kể từ giờ bóng lăn. */ x: number; score: [number, number]; add: [number, number] };
export type Timeline = { events: TimelineEvent[]; /** Độ dài trục, tính bằng phút đồng hồ. */ span: number; breaks: { from: number; to: number }[]; /** Trận đang đá tới đâu trên trục. */ upTo: number; over: boolean; score: [number, number] };

const MINUTE = 60_000;
/** Hai hiệp, nghỉ giữa hiệp và bù giờ. Trận dài hơn thì trục tự giãn, tối đa bốn tiếng. */
const USUAL = 115, LONGEST = 240;
const STATUSES: readonly string[] = ["live", "halftime", "finished"];

/** Đọc một mốc từ câu trả lời của máy chủ; sai dạng thì null. */
export function parseMoment(x: unknown): Moment | null {
  const m = x as Partial<Moment> | null;
  const goal = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0;
  return m && STATUSES.includes(m.status!) && Array.isArray(m.score) && m.score.length === 2 && m.score.every(goal) && Number.isFinite(Date.parse(m.at ?? "")) ? { status: m.status!, score: m.score, at: m.at! } : null;
}

/** null: chưa theo dõi được trận lúc đang đá, chỉ có kết quả cuối thì không có gì để kể. */
export function buildTimeline(kickoff: string, moments: readonly Moment[], now: number | null): Timeline | null {
  const rows = moments.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (!rows.some((m) => m.status !== "finished")) return null;
  const minutes = (t: number) => Math.min(LONGEST, Math.max(0, (t - Date.parse(kickoff)) / MINUTE));
  const events: TimelineEvent[] = [], breaks: Timeline["breaks"] = [];
  let score: [number, number] = [0, 0], state: Moment["status"] | null = null, end = 0;
  for (const m of rows) {
    const x = state === "finished" ? end : minutes(Date.parse(m.at));
    const push = (kind: TimelineEvent["kind"], add: [number, number] = [0, 0]) => events.push({ kind, iso: m.at, x, score: m.score, add });
    if (state === null) events.push({ kind: "start", iso: kickoff, x: 0, score: [0, 0], add: [0, 0] });
    const add: [number, number] = [m.score[0] - score[0], m.score[1] - score[1]];
    if (add[0] !== 0 || add[1] !== 0) push(state === "finished" || add[0] < 0 || add[1] < 0 ? "fix" : "goal", add);
    score = m.score;
    // Trận đã xong thì chỉ còn sửa tỉ số, không quay lại đang đá.
    if (state === "finished") continue;
    if (m.status === "halftime" && state !== "halftime") { push("break"); breaks.push({ from: x, to: x }); }
    if (m.status !== "halftime" && state === "halftime") { breaks.at(-1)!.to = x; if (m.status === "live") push("resume"); }
    if (m.status === "finished") { push("end"); end = x; }
    state = m.status;
  }
  const over = state === "finished", last = events.reduce((most, e) => Math.max(most, e.x), 0);
  const upTo = over ? end : Math.max(last, now === null ? 0 : minutes(now));
  if (state === "halftime") breaks.at(-1)!.to = upTo;
  return { events, span: over ? Math.max(end, 1) : Math.max(USUAL, upTo), breaks, upTo, over, score };
}

/** Bàn thắng vừa ghi nhận trong ba phút qua: để báo nổi bật cho người đang xem. */
export const freshGoal = (t: Timeline, now: number | null): TimelineEvent | null => (now === null || t.over ? null : (t.events.findLast((e) => e.kind === "goal" && Math.abs(now - Date.parse(e.iso)) <= 3 * MINUTE) ?? null));

/** Các bậc của một đội trên hình: `[x, số bàn]`, từ đầu trục tới chỗ trận đang đá. */
export function steps(t: Timeline, side: 0 | 1): [x: number, goals: number][] {
  const out: [number, number][] = [[0, 0]];
  for (const e of t.events) if (e.add[side] !== 0) out.push([e.x, e.score[side] - e.add[side]], [e.x, e.score[side]]);
  return [...out, [t.upTo, t.score[side]]];
}

type Names = { home: string; away: string };
export const TIMELINE_TEXT = {
  vi: {
    title: "Diễn biến tỉ số", jump: "Diễn biến", fresh: "Bàn thắng!", recorded: "Ghi nhận", kickoff: "Bóng lăn", ht: "Nghỉ",
    note: "Giờ trên hình là lúc trang nhận được tỉ số, thường chậm hơn trên sân vài phút tới mười lăm phút. Nguồn chưa cho người ghi bàn và phút thi đấu.",
    event: (e: TimelineEvent, n: Names) => {
      if (e.kind === "goal") {
        if (e.add[0] > 0 && e.add[1] > 0) return "Cả hai đội có bàn giữa hai lần cập nhật";
        const team = e.add[0] > 0 ? n.home : n.away, many = e.add[0] + e.add[1];
        return many > 1 ? `${team} có thêm ${many} bàn` : `Bàn cho ${team}`;
      }
      return { start: "Bóng lăn", fix: "Nguồn sửa lại tỉ số", break: "Nghỉ giữa hiệp", resume: "Hiệp hai bắt đầu", end: "Kết thúc" }[e.kind];
    },
  },
  en: {
    title: "How the score moved", jump: "Timeline", fresh: "Goal!", recorded: "Recorded", kickoff: "Kick-off", ht: "HT",
    note: "Times show when this site received the score, usually a few minutes and up to fifteen behind play. The source does not supply scorers or match minutes.",
    event: (e: TimelineEvent, n: Names) => {
      if (e.kind === "goal") {
        if (e.add[0] > 0 && e.add[1] > 0) return "Both sides scored between two updates";
        const team = e.add[0] > 0 ? n.home : n.away, many = e.add[0] + e.add[1];
        return many > 1 ? `${many} more goals for ${team}` : `Goal for ${team}`;
      }
      return { start: "Kick-off", fix: "Score corrected by the source", break: "Half-time", resume: "Second half under way", end: "Full time" }[e.kind];
    },
  },
} as const;
