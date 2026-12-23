import type { MatchStatus, NormalizedEvent, NormalizedLineup, NormalizedMatch } from "../types.ts";

type Side<T> = { home: T; away: T };
type Named = { id: number | null; name: string | null };

export type ApiFixture = {
  fixture: { id: number; date: string; venue: Named; status: { short: string; elapsed: number | null } };
  league: { id: number; name: string; season: number; round: string | null };
  teams: Side<{ id: number; name: string }>;
  goals: Side<number | null>;
  score: { fulltime: Side<number | null> };
  events?: { time: { elapsed: number; extra: number | null }; team: { id: number }; player: Named; type: string; detail: string }[];
  lineups?: {
    team: { id: number };
    formation: string | null;
    coach: Named | null;
    startXI: { player: Named & { number: number | null } }[];
    substitutes: { player: Named & { number: number | null } }[];
  }[];
};

const STATUS: Record<string, MatchStatus> = {
  TBD: "scheduled", NS: "scheduled",
  "1H": "live", "2H": "live", ET: "live", BT: "live", P: "live", LIVE: "live", INT: "live", SUSP: "live",
  HT: "halftime",
  FT: "finished", AET: "finished", PEN: "finished", AWD: "finished", WO: "finished",
  PST: "postponed",
  CANC: "cancelled", ABD: "cancelled",
};

const pair = (s: Side<number | null>) => (s.home === null || s.away === null ? null : { home: s.home, away: s.away });
const ref = (x: Named | null) => (x && x.id !== null ? { key: String(x.id), name: x.name ?? "" } : null);

export function mapMatch(x: ApiFixture): NormalizedMatch {
  const where = `trận ${x.fixture.id}`;
  const status = STATUS[x.fixture.status.short];
  if (!status) throw new Error(`Trạng thái lạ "${x.fixture.status.short}" ở ${where}`);
  const kickoff = Date.parse(x.fixture.date);
  if (Number.isNaN(kickoff)) throw new Error(`Giờ bóng lăn không hợp lệ ở ${where}`);
  const score = status === "scheduled" || status === "postponed" || status === "cancelled" ? null : pair(x.goals);
  if (status === "finished" && !score) throw new Error(`Thiếu tỉ số ở ${where} dù đã kết thúc`);
  return {
    provider_key: String(x.fixture.id),
    competition: { key: String(x.league.id), name: x.league.name },
    season_key: String(x.league.season),
    round: x.league.round,
    home: { key: String(x.teams.home.id), name: x.teams.home.name },
    away: { key: String(x.teams.away.id), name: x.teams.away.name },
    venue: ref(x.fixture.venue),
    kickoff_at: new Date(kickoff).toISOString(),
    kickoff_confirmed: x.fixture.status.short !== "TBD",
    status,
    minute: status === "live" || status === "halftime" ? x.fixture.status.elapsed : null,
    score,
    score_90: status === "finished" ? pair(x.score.fulltime) : null,
  };
}

function eventType(type: string, detail: string): NormalizedEvent["type"] | null {
  switch (type.toLowerCase()) {
    case "goal":
      return ({ "Normal Goal": "goal", "Own Goal": "own_goal", Penalty: "penalty" } as const)[detail] ?? null;
    case "card":
      return detail === "Yellow Card" ? "yellow" : /red|second yellow/i.test(detail) ? "red" : null;
    case "subst":
      return "sub";
    default:
      return null;
  }
}

/** Bỏ qua sự kiện không hiển thị (phạt đền hỏng, VAR). */
export function mapEvents(x: ApiFixture): NormalizedEvent[] {
  return (x.events ?? []).flatMap((e) => {
    const type = eventType(e.type, e.detail);
    if (!type) return [];
    const player = e.player.name ? { key: e.player.id === null ? null : String(e.player.id), name: e.player.name } : null;
    return [{ minute: e.time.elapsed, extra_minute: e.time.extra, type, team_key: String(e.team.id), player }];
  });
}

export function mapLineups(x: ApiFixture): NormalizedLineup[] {
  return (x.lineups ?? []).map((l) => {
    const players = (list: { player: Named & { number: number | null } }[], is_starter: boolean) =>
      list.map(({ player: p }) => ({ key: p.id === null ? null : String(p.id), name: p.name ?? "", number: p.number, is_starter }));
    return {
      team_key: String(l.team.id),
      formation: l.formation,
      coach: ref(l.coach),
      players: [...players(l.startXI, true), ...players(l.substitutes, false)],
    };
  });
}
