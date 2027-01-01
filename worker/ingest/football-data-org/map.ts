import type { MatchStatus, NormalizedMatch, NormalizedScorer, NormalizedSquad } from "../types.ts";

type Goals = { home: number | null; away: number | null };
type Team = { id: number | null; name: string | null };

export type FdoMatch = {
  id: number;
  utcDate: string;
  status: string;
  matchday: number | null;
  /** "REGULAR_SEASON", "LEAGUE_STAGE", "LAST_16"… Giải vô địch chỉ có một giai đoạn. */
  stage?: string | null;
  competition: { id: number; name: string };
  season: { startDate: string };
  homeTeam: Team;
  awayTeam: Team;
  score: { duration: string; fullTime: Goals; halfTime?: Goals; regularTime?: Goals; extraTime?: Goals };
};

export type FdoTeam = Team & { shortName?: string | null; tla?: string | null; crest?: string | null; squad: { id: number; name: string; position: string | null; dateOfBirth: string | null; nationality: string | null }[] };

const STATUS: Record<string, MatchStatus> = {
  SCHEDULED: "scheduled", TIMED: "scheduled",
  IN_PLAY: "live", EXTRA_TIME: "live", PENALTY_SHOOTOUT: "live", SUSPENDED: "live",
  PAUSED: "halftime",
  FINISHED: "finished", AWARDED: "finished",
  POSTPONED: "postponed",
  CANCELLED: "cancelled",
};

const POSITION: Record<string, NormalizedSquad["players"][number]["position"]> = {
  Goalkeeper: "goalkeeper", Defence: "defender", Midfield: "midfielder", Offence: "forward",
};

const pair = (g: Goals | undefined) => (!g || g.home === null || g.away === null ? null : { home: g.home, away: g.away });

/**
 * Giờ bóng lăn đã tin được chưa. TIMED trở đi là giờ thật. SCHEDULED có hai nghĩa: phần lớn giải trả 00:00 UTC làm giờ tạm,
 * riêng Championship để nhãn này cả mùa dù đã có giờ cụ thể (đo 1/1/2027: 12 trận trong ngày khớp nguồn thứ hai).
 * Giờ cụ thể chỉ tin trong hai tuần tới: xa hơn thì trận còn có thể dời theo lịch truyền hình.
 */
const SOON = 14 * 86_400_000;
const timeKnown = (x: FdoMatch, kickoff: number, now: number) => x.status !== "SCHEDULED" || (kickoff % 86_400_000 !== 0 && kickoff - now < SOON);

export function mapMatch(x: FdoMatch, now = Date.now()): NormalizedMatch {
  const where = `trận ${x.id}`;
  const status = STATUS[x.status];
  if (!status) throw new Error(`Trạng thái lạ "${x.status}" ở ${where}`);
  const kickoff = Date.parse(x.utcDate);
  if (Number.isNaN(kickoff)) throw new Error(`Giờ bóng lăn không hợp lệ ở ${where}`);
  const season = /^\d{4}/.exec(x.season.startDate)?.[0];
  if (!season) throw new Error(`Mùa giải không hợp lệ ở ${where}`);

  // Trận có hiệp phụ: `fullTime` của nguồn gộp cả luân lưu, nên phải dựng lại từ từng phần.
  const regular = x.score.duration === "REGULAR" ? pair(x.score.fullTime) : pair(x.score.regularTime);
  const extra = pair(x.score.extraTime) ?? { home: 0, away: 0 };
  const half = pair(x.score.halfTime);
  const played = status !== "scheduled" && status !== "postponed" && status !== "cancelled";
  const score = played && regular ? { home: regular.home + extra.home, away: regular.away + extra.away } : null;
  if (status === "finished" && !score) throw new Error(`Thiếu tỉ số ở ${where} dù đã kết thúc`);
  return {
    provider_key: String(x.id),
    competition: { key: String(x.competition.id), name: x.competition.name },
    season_key: season,
    // Vòng đấu loại của cúp không có số vòng có nghĩa: ghi tên giai đoạn, ví dụ "last-16".
    round: knockout(x.stage) ? x.stage!.toLowerCase().replaceAll("_", "-") : x.matchday === null ? null : String(x.matchday),
    home: { key: String(x.homeTeam.id), name: x.homeTeam.name ?? "" },
    away: { key: String(x.awayTeam.id), name: x.awayTeam.name ?? "" },
    venue: null,
    kickoff_at: new Date(kickoff).toISOString(),
    kickoff_confirmed: timeKnown(x, kickoff, now),
    status,
    minute: null, // gói miễn phí không có phút thi đấu
    score,
    score_90: status === "finished" && regular ? { ...regular, ...(half ? { half } : {}) } : null,
  };
}

const knockout = (stage: string | null | undefined) => Boolean(stage) && stage !== "REGULAR_SEASON" && stage !== "LEAGUE_STAGE" && stage !== "GROUP_STAGE";

/** Trận đấu loại chưa biết đội (chờ bốc thăm hoặc chờ vòng trước): nguồn trả đội rỗng. Chưa nạp được, tới khi biết đội. */
export const teamsKnown = (x: FdoMatch) => x.homeTeam?.id != null && x.awayTeam?.id != null;

/** Chỉ nhận ảnh trên máy chủ huy hiệu của nguồn; cơ sở dữ liệu kiểm lại cùng mẫu này. */
const CREST = /^https:\/\/crests\.football-data\.org\/[A-Za-z0-9_-]+\.(png|svg)$/;

export function mapSquad(team: FdoTeam): NormalizedSquad {
  return {
    // "Arsenal FC", "AFC Bournemouth": người đọc gọi tên không kèm FC.
    team: { key: String(team.id), name: (team.name ?? "").replace(/^AFC |\s+A?FC$/g, ""), short_name: team.shortName ?? null, code: team.tla && /^[A-Z0-9]{2,4}$/.test(team.tla) ? team.tla : null, crest: team.crest && CREST.test(team.crest) ? team.crest : null },
    players: team.squad.map((p) => ({
      key: String(p.id),
      name: p.name,
      position: POSITION[p.position ?? ""] ?? null,
      born: p.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(p.dateOfBirth) && !Number.isNaN(Date.parse(p.dateOfBirth)) ? p.dateOfBirth : null,
      nationality: p.nationality,
    })),
  };
}

export type FdoScorer = { player: { id: number }; team: { id: number }; playedMatches: number | null; goals: number | null; assists: number | null; penalties: number | null };

const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

/** Dòng thiếu số trận hoặc số bàn thì bỏ: không đoán con số. */
export function mapScorer(s: FdoScorer): NormalizedScorer | null {
  const played = count(s.playedMatches), goals = count(s.goals);
  if (played === null || goals === null || !s.player?.id || !s.team?.id) return null;
  return { player_key: String(s.player.id), team_key: String(s.team.id), played, goals, assists: count(s.assists), penalties: count(s.penalties) };
}
