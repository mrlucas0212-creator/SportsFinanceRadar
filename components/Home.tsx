import type { ReactNode } from "react";
import Link from "@/components/Link";
import { crest } from "@/components/Crest";
import { HomeBoard } from "@/components/HomeBoard";
import { Spotlight } from "@/components/Spotlight";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { getChampionsLeague, getLeagues, getPredictions, getSeasonForecast } from "@/lib/football";
import { standings, type Match, type Team } from "@/lib/football-view";
import { dayStrip, HOME_TEXT, PEEK_SLOT, type BoardGroup, type SpotMatch } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";
import { CUP_EMBLEM, isFeatured, leagueInfo, leaguePath } from "@/lib/leagues";
import { matchPath } from "@/lib/match-view";
import { shownPoints, daysBetween, percent, QUESTION_TEXT, questionPath } from "@/lib/question-view";
import { HomeMovers, titleQuestions } from "@/components/Questions";
import { vietnamToday } from "@/packages/mystic/sports/day-reading";

const pad = (n: number) => String(n).padStart(2, "0");

const builtAt = () => Date.now();

/** Dữ liệu trang chủ: mọi giải có số liệu, trận trong khoảng dải ngày (nới một ngày mỗi đầu cho múi giờ người xem), dự đoán đã khoá. */
async function load(locale: Locale, articles: ReadonlyMap<number, string>) {
  const [leagues, cup] = await Promise.all([getLeagues(), getChampionsLeague()]);
  const now = vietnamToday();
  const today = `${now.year}-${pad(now.month)}-${pad(now.day)}`;
  const strip = dayStrip(today, 4, 5);
  const [from, to] = [strip[0]!, strip.at(-1)!];
  const inRange = (m: Match) => m.kickoff_at.slice(0, 10) >= from && m.kickoff_at.slice(0, 10) <= to;
  const picked = leagues.map((l) => l.matches.filter(inRange));
  const cupMatches = cup?.matches.filter(inRange) ?? [];
  const domestic = new Set(leagues.flatMap((l) => l.teams.map((t) => t.slug)));
  const predictions = await getPredictions([...picked.flat(), ...cupMatches].map((m) => m.id).sort((a, b) => a - b));
  const LETTER = { win: "W", draw: "D", loss: "L" } as const;
  const slim = (teams: Team[], m: Match, table?: ReadonlyMap<number, { rank: number; form: string }>) => {
    const side = (id: number) => { const t = teams.find((x) => x.id === id)!; return { name: t.short_name, slug: domestic.has(t.slug) ? t.slug : null, code: t.code ?? null, crest: t.crest ?? null, ...table?.get(id) }; };
    const p = predictions.get(m.id)?.model;
    const top = p?.scoreline?.reduce((a, b) => (b.p > a.p ? b : a));
    return {
      id: m.id, iso: m.kickoff_at, confirmed: m.kickoff_confirmed, done: m.status === "finished", home: side(m.home_team_id), away: side(m.away_team_id),
      score: m.home_score !== null && m.away_score !== null ? [m.home_score, m.away_score] as [number, number] : null,
      href: matchPath(locale, m), p: p ? [p.p_home, p.p_draw, p.p_away] as [number, number, number] : null,
      ...(top && { likely: [top.home, top.away, top.p] as [number, number, number] }), ...(articles.has(m.id) && { article: articles.get(m.id)! }),
    };
  };
  const groups: BoardGroup[] = [
    ...(cup ? [{ key: "champions-league", name: CUP_NAME, href: CUP_PATH(locale), emblem: CUP_EMBLEM, matches: cupMatches.map((m) => slim(cup.teams, m)) }] : []),
    ...leagues.map((l, i) => {
      const table = new Map(standings(l.teams, l.matches, l.tiebreakers).filter((r) => r.played > 0).map((r) => [r.team_id, { rank: r.rank, form: r.form.map((f) => LETTER[f]).join("") }]));
      return { key: l.key, name: leagueInfo(l.key).name[locale], href: leaguePath(locale, l.key), emblem: leagueInfo(l.key).emblem, matches: picked[i]!.map((m) => slim(l.teams, m, table)) };
    }),
  ];
  return { leagues, cup, today, groups };
}

/**
 * Trang chủ: trận tâm điểm và lịch đấu ở giữa, cột phải là đội của bạn, câu hỏi của mùa và thay đổi trong tuần; dưới cùng là tin trải hết bề ngang.
 * Danh sách giải nằm ở menu trái; điện thoại không có menu đó nên có thêm dải giải cuộn ngang ở đầu. `articles`: mã trận tới bài nhận định đã đăng.
 */
export async function Home({ locale, team, news, articles }: { locale: Locale; team: ReactNode; news: ReactNode; articles: ReadonlyMap<number, string> }) {
  const text = HOME_TEXT[locale];
  const { leagues, cup, today, groups } = await load(locale, articles);
  if (leagues.length === 0) return news;
  const [forecasts, questions] = await Promise.all([Promise.all(leagues.map((l) => getSeasonForecast(l.season_id))), titleQuestions()]);
  const candidates: SpotMatch[] = groups.flatMap((g) => g.matches.filter((m) => m.p && m.href && m.confirmed && !m.done).map((m) => ({ ...m, league: g.name, article: articles.get(m.id) ?? null })))
    .sort((a, b) => a.iso.localeCompare(b.iso) || a.id - b.id);
  const strip = [
    ...leagues.filter((l) => isFeatured(l.key)).map((l) => ({ href: leaguePath(locale, l.key), emblem: leagueInfo(l.key).emblem as string, name: leagueInfo(l.key).name[locale] as string })),
    ...(cup ? [{ href: CUP_PATH(locale), emblem: CUP_EMBLEM, name: CUP_NAME }] : []),
  ];
  const asked = leagues.flatMap((l, i) => {
    const f = forecasts[i];
    const [top, second] = f ? [...f.teams].sort((a, b) => b.title - a.title) : [];
    const find = (id?: number) => l.teams.find((t) => t.id === id);
    const [first, next] = [find(top?.team_id), find(second?.team_id)];
    if (!top || !first) return [];
    const q = questions.get(l.key);
    const line = q?.list.find((x) => x.team_id === top.team_id);
    return [{
      key: l.key, href: q ? questionPath(locale, q.question) : leaguePath(locale, l.key), team: first, title: text.titleQ(first.short_name, leagueInfo(l.key).name[locale]),
      share: top.title < 0.995 ? `${Math.round(top.title * 100)}%` : percent(top.title), width: Math.round(top.title * 100), points: line ? shownPoints(line) : 0,
      days: q?.board.before ? daysBetween(q.board.before, q.board.as_of) : 7, next: next && second ? text.next(next.short_name, Math.round(second.title * 100)) : null,
    }];
  });
  return (
    <>
      <nav aria-label={text.leagues} className="league-strip -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:hidden">
        {strip.map((l) => (
          <Link key={l.href} href={l.href} className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-neutral-200 bg-white pr-4 pl-3 text-sm font-semibold whitespace-nowrap">
            {crest({ crest: l.emblem }, "sm", true)}{l.name}
          </Link>
        ))}
      </nav>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_18.5rem] xl:gap-6">
        <div className="min-w-0">
          <Spotlight candidates={candidates} builtAt={builtAt()} locale={locale} />
          <HomeBoard groups={groups} today={today} locale={locale} />
          <p className="mt-3 text-xs text-neutral-600">{[...new Set(leagues.map((l) => l.attribution))].join(" ")}</p>
        </div>
        <aside className="grid content-start gap-5 md:grid-cols-2 xl:flex xl:flex-col" aria-label={text.questions}>
          {/* Chỗ của bảng xem nhanh (HomeBoard đặt vào). Khi mở thì thay cả cột phải và đi theo khi cuộn. */}
          <div id={PEEK_SLOT} className="peer sticky top-[calc(var(--bar)+1.25rem)] hidden max-h-[calc(100vh-var(--bar)-2.5rem)] overflow-y-auto rounded-2xl xl:not-empty:block" />
          {asked.length > 0 && (
            <section aria-labelledby="cau-hoi" className="xl:peer-[:not(:empty)]:hidden overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-card">
              <div className="flex items-baseline justify-between gap-3 px-4 pt-3 pb-2">
                <h2 id="cau-hoi" className="text-lg font-semibold">{text.questions}</h2>
                {questions.size > 0 && <Link href={questionPath(locale)} className="text-sm font-semibold underline underline-offset-3 hover:text-accent">{QUESTION_TEXT[locale].all}</Link>}
              </div>
              <ul>
                {asked.map((q) => (
                  <li key={q.key} className="border-t border-neutral-200">
                    <Link href={q.href} className="block px-4 py-3 hover:bg-neutral-50">
                      <span className="flex items-center gap-2 text-sm leading-snug font-semibold">{crest(q.team, "sm")}{q.title}</span>
                      <span className="mt-1 flex items-baseline gap-2">
                        <span className="font-display text-3xl font-semibold tabular-nums">{q.share}</span>
                        {q.points !== 0 && <span className="text-xs whitespace-nowrap text-neutral-600">{q.points > 0 ? "▲" : "▼"} {Math.abs(q.points)} · {QUESTION_TEXT[locale].days(q.days)}</span>}
                      </span>
                      <span aria-hidden="true" className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-neutral-200"><span className="grow block h-full rounded-full bg-accent" style={{ width: `${q.width}%` }} /></span>
                      {q.next && <span className="mt-1.5 block text-xs text-neutral-600">{q.next}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="border-t border-neutral-200 px-4 py-2.5 text-xs text-neutral-600"><span className="font-bold text-accent">{text.layer}</span> · {text.asOf()}</p>
            </section>
          )}
          {/* Khối cuối đi theo khi cuộn, để cột phải không trống khi lịch đấu dài hơn. */}
          <div className="xl:flex-1 xl:peer-[:not(:empty)]:hidden">
            <div className="space-y-5 xl:sticky xl:top-[calc(var(--bar)+1.25rem)]">
              {team}
              <HomeMovers locale={locale} />
            </div>
          </div>
        </aside>
      </div>
      {news}
    </>
  );
}
