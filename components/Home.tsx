import type { ReactNode } from "react";
import Link from "next/link";
import { crest } from "@/components/Crest";
import { HomeBoard } from "@/components/HomeBoard";
import { hasEuropeIndex } from "@/components/EuropeIndex";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { getChampionsLeague, getLeagues, getPredictions, getSeasonForecast } from "@/lib/football";
import type { Match, Team } from "@/lib/football-view";
import { dayStrip, HOME_TEXT, type BoardGroup } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";
import { INDEX_PATH } from "@/lib/index-view";
import { CUP_EMBLEM, isFeatured, leagueInfo, leaguePath } from "@/lib/leagues";
import { matchPath } from "@/lib/match-view";
import { daysBetween, percent, QUESTION_TEXT, questionPath } from "@/lib/question-view";
import { HomeMovers, titleQuestions } from "@/components/Questions";
import { vietnamToday } from "@/packages/mystic/sports/day-reading";

const pad = (n: number) => String(n).padStart(2, "0");

/** Dữ liệu trang chủ: mọi giải có số liệu, trận trong khoảng dải ngày (nới một ngày mỗi đầu cho múi giờ người xem), dự đoán đã khoá. */
async function load(locale: Locale) {
  const [leagues, cup, europe] = await Promise.all([getLeagues(), getChampionsLeague(), hasEuropeIndex()]);
  const now = vietnamToday();
  const today = `${now.year}-${pad(now.month)}-${pad(now.day)}`;
  const strip = dayStrip(today, 4, 5);
  const [from, to] = [strip[0]!, strip.at(-1)!];
  const inRange = (m: Match) => m.kickoff_at.slice(0, 10) >= from && m.kickoff_at.slice(0, 10) <= to;
  const picked = leagues.map((l) => l.matches.filter(inRange));
  const predictions = await getPredictions(picked.flat().filter((m) => m.status !== "finished").map((m) => m.id).sort((a, b) => a - b));
  const slim = (teams: Team[], m: Match, linked: boolean) => {
    const side = (id: number) => { const t = teams.find((x) => x.id === id)!; return { name: t.short_name, code: t.code ?? null, crest: t.crest ?? null }; };
    const p = predictions.get(m.id)?.model;
    return {
      id: m.id, iso: m.kickoff_at, confirmed: m.kickoff_confirmed, done: m.status === "finished", home: side(m.home_team_id), away: side(m.away_team_id),
      score: m.home_score !== null && m.away_score !== null ? [m.home_score, m.away_score] as [number, number] : null,
      href: linked ? matchPath(locale, m) : null, p: p ? [p.p_home, p.p_draw, p.p_away] as [number, number, number] : null,
    };
  };
  const groups: BoardGroup[] = [
    ...(cup ? [{ key: "champions-league", name: CUP_NAME, href: CUP_PATH(locale), emblem: CUP_EMBLEM, matches: cup.matches.filter(inRange).map((m) => slim(cup.teams, m, false)) }] : []),
    ...leagues.map((l, i) => ({ key: l.key, name: leagueInfo(l.key).name[locale], href: leaguePath(locale, l.key), emblem: leagueInfo(l.key).emblem, matches: picked[i]!.map((m) => slim(l.teams, m, true)) })),
  ];
  return { leagues, cup, europe, today, groups };
}

/** Trang chủ ba cột: giải đấu (trái), lịch và kết quả theo ngày (giữa), câu hỏi của mùa (phải). Trên điện thoại: lịch trước, rồi câu hỏi, rồi danh sách giải. */
export async function Home({ locale, teaser, news }: { locale: Locale; /** Dải một bài trên lịch đấu, và khối tin dưới lịch đấu. */ teaser: ReactNode; news: ReactNode }) {
  const text = HOME_TEXT[locale];
  const { leagues, cup, europe, today, groups } = await load(locale);
  if (leagues.length === 0) return null;
  const [forecasts, questions] = await Promise.all([Promise.all(leagues.map((l) => getSeasonForecast(l.season_id))), titleQuestions()]);
  const item = (href: string, emblem: string, name: string) => (
    <li key={href}>
      <Link href={href} className="flex min-h-11 items-center gap-3 rounded-lg px-2 font-semibold hover:bg-neutral-100">
        {crest({ crest: emblem }, "md", true)}
        {name}
      </Link>
    </li>
  );
  const card = "rounded-2xl border border-neutral-200 bg-white p-4";
  return (
    <div className="mb-12 grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_19rem]">
      <div className="order-1 min-w-0 lg:order-2">
        {teaser}
        <HomeBoard groups={groups} today={today} locale={locale} />
        <p className="mt-3 text-xs text-neutral-600">{[...new Set(leagues.map((l) => l.attribution))].join(" ")}</p>
        {news}
      </div>
      <aside className="order-2 lg:order-3 lg:col-span-2 xl:col-span-1" aria-labelledby="cau-hoi">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="cau-hoi" className="text-xl font-bold">{text.questions}</h2>
          {questions.size > 0 && <Link href={questionPath(locale)} className="text-sm font-semibold underline">{QUESTION_TEXT[locale].all}</Link>}
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1">
          {leagues.map((l, i) => {
            const f = forecasts[i];
            const ranked = f ? [...f.teams].sort((a, b) => b.title - a.title) : [];
            const [top, second] = ranked;
            const team = (id: number) => l.teams.find((t) => t.id === id);
            if (!f || !top || !team(top.team_id)) return null;
            const pct = Math.round(top.title * 100);
            const asked = questions.get(l.key);
            const change = asked?.list.find((x) => x.team_id === top.team_id)?.change ?? null;
            const points = change === null ? 0 : Math.round(change * 100);
            return (
              <li key={l.key}>
                <Link href={asked ? questionPath(locale, asked.question) : leaguePath(locale, l.key)} className={`${card} block hover:border-neutral-900`}>
                  <p className="flex items-center gap-2 text-xs font-bold uppercase text-accent"><span aria-hidden="true" className="size-2 rounded-sm bg-accent" />{text.layer}</p>
                  <p className="mt-2 flex items-center gap-2 font-semibold">{crest(team(top.team_id)!, "md")}{text.titleQ(team(top.team_id)!.short_name, leagueInfo(l.key).name[locale])}</p>
                  <p className="mt-1 flex items-baseline gap-3 font-display text-5xl font-semibold tabular-nums">
                    {top.title < 0.995 ? `${pct}%` : percent(top.title)}
                    {points !== 0 && <span className="font-sans text-sm font-semibold text-neutral-600">{points > 0 ? "▲" : "▼"} {Math.abs(points)} <span className="font-normal">· {QUESTION_TEXT[locale].days(asked?.board.before ? daysBetween(asked.board.before, asked.board.as_of) : 7)}</span></span>}
                  </p>
                  <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-neutral-200"><span className="block h-full bg-accent" style={{ width: `${pct}%` }} /></span>
                  {second && team(second.team_id) && <p className="mt-2 text-sm text-neutral-600">{text.next(team(second.team_id)!.short_name, Math.round(second.title * 100))}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
        {forecasts.find(Boolean) && <p className="mt-3 text-xs text-neutral-600">{text.asOf(forecasts.find(Boolean)!.iterations)}</p>}
        <HomeMovers locale={locale} />
      </aside>
      <nav className="order-3 space-y-4 lg:order-1 lg:row-start-1" aria-label={text.all}>
        <div className={card}>
          <h2 className="mb-2 font-bold">{text.featured}</h2>
          <ul>
            {cup && item(CUP_PATH(locale), CUP_EMBLEM, CUP_NAME)}
            {leagues.filter((l) => isFeatured(l.key)).map((l) => item(leaguePath(locale, l.key), leagueInfo(l.key).emblem, leagueInfo(l.key).name[locale]))}
            {europe && (
              <li>
                <Link href={INDEX_PATH(locale)} className="flex min-h-11 items-center gap-3 rounded-lg px-2 font-semibold hover:bg-neutral-100">
                  <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-white">RI</span>
                  Radar Index
                </Link>
              </li>
            )}
          </ul>
        </div>
        <div className={card}>
          <h2 className="mb-2 font-bold">{text.all}</h2>
          {cup && (
            <details className="border-b border-neutral-200 py-1">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold">{text.europe}<span className="text-xs text-neutral-600">1</span></summary>
              <ul>{item(CUP_PATH(locale), CUP_EMBLEM, CUP_NAME)}</ul>
            </details>
          )}
          {[...new Set(leagues.map((l) => leagueInfo(l.key).country[locale]))].map((country) => {
            const here = leagues.filter((l) => leagueInfo(l.key).country[locale] === country);
            return (
              <details key={country} className="border-b border-neutral-200 py-1 last:border-b-0">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold">{country}<span className="text-xs text-neutral-600">{here.length}</span></summary>
                <ul>{here.map((l) => item(leaguePath(locale, l.key), leagueInfo(l.key).emblem, leagueInfo(l.key).name[locale]))}</ul>
              </details>
            );
          })}
          <p className="mt-3 text-xs text-neutral-600">{text.more}</p>
        </div>
      </nav>
    </div>
  );
}
