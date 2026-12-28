import "server-only";
import { sideFactsOf } from "./article-audit";
import type { ArticleBody } from "./article-check";
import { getLeagueOfTeam, getScoreTotals } from "./football";
import type { Locale } from "./i18n";
import { getIndicators } from "./indicators";
import { canLive, freshRows, liveNeeds, liveNotices, liveRefs, type LiveNeeds, type LiveSite } from "./live-facts";

const dayOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);

/** Đọc đúng phần số mà các mã cần. */
export async function getLiveSite(needs: LiveNeeds): Promise<LiveSite> {
  const [indicators, totals, teams] = await Promise.all([
    needs.indicators ? getIndicators() : [], needs.radar ? getScoreTotals() : [],
    Promise.all(needs.teams.map(async (slug) => {
      const league = await getLeagueOfTeam(slug), team = league?.teams.find((t) => t.slug === slug);
      const done = league?.matches.filter((m) => m.status === "finished") ?? [], last = done.map((m) => m.kickoff_at).sort().at(-1);
      return league && team && last ? [[slug, { side: sideFactsOf(league, done, team.id), as_of: dayOf(new Date(last)), attribution: league.attribution }] as const] : [];
    })),
  ]);
  return { indicators, radar: totals.find((t) => t.source === "model") ?? null, teams: new Map(teams.flat()), today: dayOf(new Date()) };
}

/** Thân bài với số hiện tại. Đọc hỏng thì trả bài như đã lưu: số cũ có ghi ngày vẫn đúng, còn trang lỗi thì không ai đọc được. */
export async function withLiveNumbers(kind: string, locale: Locale, body: ArticleBody): Promise<{ body: ArticleBody; notices: string[] }> {
  const refs = canLive(kind) ? liveRefs(body.key_numbers ?? []) : [];
  if (refs.length === 0) return { body, notices: [] };
  try {
    const site = await getLiveSite(liveNeeds(refs));
    return { body: { ...body, key_numbers: freshRows(body.key_numbers, locale, site) }, notices: liveNotices(refs, site) };
  } catch (e) {
    console.error("số sống của bài", e);
    return { body, notices: [] };
  }
}
