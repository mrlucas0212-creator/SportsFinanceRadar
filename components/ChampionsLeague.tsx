import type { Metadata } from "next";
import { JUMP, Said } from "@/components/Football";
import { PageJump } from "@/components/PageJump";
import { Tabs } from "@/components/TableCharts";
import { crest } from "@/components/Crest";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { LiveScore } from "@/components/Live";
import { LocalTime } from "@/components/LocalTime";
import { chance, CUP_NAME, CUP_PATH, isLeaguePhase, matchdays, playoffGroups, zoneOf, type Zone } from "@/lib/cup-view";
import { getChampionsLeague, getLeagues, getMatchModel, getPredictions, getSeasonForecast } from "@/lib/football";
import { footballText } from "@/lib/football-text";
import { alternatesOf, standings, teamPath, type Match } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchPath } from "@/lib/match-view";
import { QUESTION_TEXT } from "@/lib/question-view";
import { leagueLd } from "@/lib/schema";
import { CUP_EMBLEM } from "@/lib/leagues";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { social } from "@/lib/social";
import { jsonLd } from "@/lib/text";


const TEXT = {
  vi: {
    metaTail: "bảng xếp hạng, lịch, dự báo",
    description: (season: string) => `Bảng xếp hạng vòng phân hạng Champions League ${season}: 36 đội một bảng, ai vào thẳng vòng 1/8, ai đá play-off, ai bị loại; kết quả và lịch từng lượt.`,
    intro: (season: string, each: number, direct: number, playoff: number, teams: number) =>
      `Mùa ${season}: ${teams} đội xếp chung một bảng, mỗi đội đá ${each} trận với ${each} đối thủ khác nhau. Hạng 1–${direct} vào thẳng vòng 1/8, hạng ${direct + 1}–${playoff} đá play-off hai lượt, hạng ${playoff + 1}–${teams} bị loại.`,
    progress: (done: number, total: number, days: number, allDays: number) => `Đã đá ${done}/${total} trận vòng phân hạng (${days}/${allDays} lượt đã xong).`,
    table: "Bảng vòng phân hạng", zone: { direct: (a: number, b: number) => `Hạng ${a}–${b}: vào thẳng vòng 1/8`, playoff: (a: number, b: number) => `Hạng ${a}–${b}: đá play-off`, out: (a: number, b: number) => `Hạng ${a}–${b}: bị loại` } satisfies Record<Zone, (a: number, b: number) => string>,
    cols: { rank: "Hạng", team: "Đội", played: "Trận", won: "T", drawn: "H", lost: "B", goals: "Bàn", diff: "HS", points: "Điểm" },
    colsLong: { won: "Thắng", drawn: "Hoà", lost: "Thua", goals: "Bàn thắng–bàn thua", diff: "Hiệu số" },
    order: (list: string) => `Bằng điểm thì xét lần lượt: ${list}. Sau đó điều lệ còn xét điểm kỷ luật (thẻ phạt) và hệ số câu lạc bộ; trang chưa có hai số này nên tới đó hai đội cùng hạng.`,
    pairs: "Play-off nếu bảng dừng ở đây", pairsNote: "Theo điều lệ, mỗi nhóm bốc thăm để chia cặp; đội xếp trên được đá lượt về trên sân nhà. Đây là hình dung từ bảng hiện tại, không phải dự đoán.",
    versus: "gặp", or: "hoặc", results: (r: string) => `Kết quả lượt ${r}`, fixtures: (r: string) => `Lịch lượt ${r}`, round: (r: string) => `Lượt ${r}`,
    odds: "Cơ hội đi tiếp", oddsCols: { top8: (n: number) => `Tốp ${n}`, top24: (n: number) => `Tốp ${n}`, points: "Điểm dự kiến" },
    oddsNote: (left: number, date: string) => `Mô phỏng nhiều lần ${left} trận còn lại của vòng phân hạng, tính ngày ${date}. Tốp 8 vào thẳng vòng 1/8; tốp 24 gồm cả các đội đá play-off. Xếp theo cơ hội vào tốp 24, rồi tốp 8. Hai tiêu chí cuối của điều lệ (điểm kỷ luật, hệ số câu lạc bộ) chưa có dữ liệu nên khi bằng nhau tới đó, mô phỏng chia đều.`,
    titleLead: (list: string, clear: boolean) => (clear ? `Có một đội vượt lên: ${list}.` : `Chưa đội nào bỏ xa phần còn lại: ${list}.`),
    stages: { last16: "Vòng 1/8", quarter: "Tứ kết", semi: "Bán kết", final: "Chung kết", title: "Vô địch" },
    others: (n: number) => `Xem ${n} đội còn lại`,
    titleNote: (date: string) => `Tính ngày ${date}, từ kết quả đã có, các trận còn lại và sơ đồ nhánh đấu trong điều lệ UEFA. Mỗi cột là cơ hội tới được chặng đó. Radar AI chưa biết chấn thương và đội hình; đội ngoài năm giải lớn có ít dữ liệu hơn nên con số kém chắc hơn. Khi giải kết thúc, các con số đã công bố sẽ được chấm điểm.`,
    model: "Radar AI",
    modelNote: (b: { matches: number; seasons: string; accuracy: number; baseline_accuracy: number; brier: number; baseline_brier: number }) =>
      `Radar AI khoá dự đoán trong 96 giờ trước giờ bóng lăn và không sửa sau đó. Sức mạnh đội là Radar Index tính chung một bảng cho năm giải quốc nội và Champions League, nên trận cúp chính là cầu nối giữa các giải. Kiểm lại trên ${b.matches} trận Champions League ${b.seasons}: đoán đúng kết quả ${Math.round(b.accuracy * 100)}% (luôn chọn chủ nhà: ${Math.round(b.baseline_accuracy * 100)}%), điểm Brier ${b.brier.toFixed(3).replace(".", ",")} so với ${b.baseline_brier.toFixed(3).replace(".", ",")} của mốc tần suất; càng thấp càng tốt. Đội ngoài năm giải có ít trận hơn nên Index của họ kém chắc hơn.`,
    noModel: "Trang này chỉ có lớp Số liệu. Radar AI của Sports Finance Radar chưa dự đoán các trận liên giải vì chưa có thước đo sức mạnh giữa các giải đã qua kiểm lại.",
    source: (date: string) => `Điều lệ: UEFA, Regulations of the UEFA Champions League, mùa 2026/27 (điều 17–22, phụ lục B), đọc ngày ${date}.`,
  },
  en: {
    metaTail: "table, fixtures, forecast",
    description: (season: string) => `${season} Champions League league-phase table: 36 clubs in one table, who goes straight to the round of 16, who enters the play-offs and who is out, with results and fixtures by matchday.`,
    intro: (season: string, each: number, direct: number, playoff: number, teams: number) =>
      `${season}: ${teams} clubs share one table and each plays ${each} matches against ${each} different opponents. Places 1–${direct} go straight to the round of 16, places ${direct + 1}–${playoff} enter two-legged play-offs, and places ${playoff + 1}–${teams} are eliminated.`,
    progress: (done: number, total: number, days: number, allDays: number) => `${done} of ${total} league-phase matches played (${days} of ${allDays} matchdays complete).`,
    table: "League-phase table", zone: { direct: (a: number, b: number) => `${a}–${b}: straight to the round of 16`, playoff: (a: number, b: number) => `${a}–${b}: play-offs`, out: (a: number, b: number) => `${a}–${b}: eliminated` } satisfies Record<Zone, (a: number, b: number) => string>,
    cols: { rank: "Pos", team: "Club", played: "P", won: "W", drawn: "D", lost: "L", goals: "Goals", diff: "GD", points: "Pts" },
    colsLong: { won: "Won", drawn: "Drawn", lost: "Lost", goals: "Goals for and against", diff: "Goal difference" },
    order: (list: string) => `Clubs level on points are separated by, in order: ${list}. The regulations then use disciplinary points (cards) and club coefficient; the site does not have those two figures, so clubs still level at that point share a position.`,
    pairs: "Play-offs as it stands", pairsNote: "Under the regulations each group is paired by a draw, and the higher-placed club plays the second leg at home. This is read off the current table; it is not a prediction.",
    versus: "v", or: "or", results: (r: string) => `Matchday ${r} results`, fixtures: (r: string) => `Matchday ${r} fixtures`, round: (r: string) => `Matchday ${r}`,
    odds: "Chances of going through", oddsCols: { top8: (n: number) => `Top ${n}`, top24: (n: number) => `Top ${n}`, points: "Expected points" },
    oddsNote: (left: number, date: string) => `The ${left} remaining league-phase matches simulated many times, computed on ${date}. The top 8 go straight to the round of 16; the top 24 includes the play-off places. Sorted by top-24 chance, then top-8. The last two criteria in the regulations (disciplinary points, club coefficient) are not available, so ties that reach them are split evenly.`,
    titleLead: (list: string, clear: boolean) => (clear ? `One club stands out: ${list}.` : `No club has pulled clear: ${list}.`),
    stages: { last16: "Last 16", quarter: "Quarter-final", semi: "Semi-final", final: "Final", title: "Winner" },
    others: (n: number) => `Show the other ${n} clubs`,
    titleNote: (date: string) => `Computed on ${date} from results so far, the remaining matches and the bracket in the UEFA regulations. Each column is the chance of reaching that stage. Radar AI does not know about injuries or line-ups, and clubs outside the five big leagues have less data, so their numbers are less certain. When the competition ends, the published numbers will be scored.`,
    model: "Radar AI",
    modelNote: (b: { matches: number; seasons: string; accuracy: number; baseline_accuracy: number; brier: number; baseline_brier: number }) =>
      `Radar AI locks its forecast within 96 hours of kick-off and never edits it afterwards. Team strength is the Radar Index computed in one table across the five domestic leagues and the Champions League, so the cup matches themselves link the leagues. Backtested on ${b.matches} Champions League matches (${b.seasons}): it picked the right result ${Math.round(b.accuracy * 100)}% of the time (always picking the home side: ${Math.round(b.baseline_accuracy * 100)}%), with a Brier score of ${b.brier.toFixed(3)} against ${b.baseline_brier.toFixed(3)} for the frequency baseline; lower is better. Clubs outside the five leagues have fewer matches, so their Index is less certain.`,
    noModel: "This page is the Data layer only. Radar AI does not yet predict cross-league matches: it has no tested measure of strength between leagues.",
    source: (date: string) => `Rules: UEFA, Regulations of the UEFA Champions League, 2026/27 season (articles 17–22 and Annex B), read on ${date}.`,
  },
} as const;

const ZONE_STYLE: Record<Zone, string> = { direct: "bg-[#257de0]/10", playoff: "bg-neutral-100", out: "bg-[#f47230]/12" };

export async function cupMetadata(locale: Locale): Promise<Metadata> {
  const cup = await getChampionsLeague();
  if (!cup) notFound();
  const page = { title: `${CUP_NAME} ${cup.season}: ${TEXT[locale].metaTail}`, description: TEXT[locale].description(cup.season), path: CUP_PATH(locale) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, CUP_PATH), ...social(locale, page, { league: "champions-league" }) };
}

export async function ChampionsLeagueView({ locale }: { locale: Locale }) {
  const cup = await getChampionsLeague();
  if (!cup) notFound();
  const text = TEXT[locale], jump = JUMP[locale];
  const names = footballText(locale).tiebreakers;
  const phaseMatches = cup.matches.filter(isLeaguePhase);
  const table = standings(cup.teams, phaseMatches, cup.tiebreakers);
  const days = matchdays(cup.matches);
  const complete = days.filter((d) => d.finished === d.matches.length);
  const last = [...days].reverse().find((d) => d.finished > 0);
  const next = days.find((d) => d.finished < d.matches.length);
  // Chỉ đội thuộc năm giải trọng tâm mới có trang đội.
  const linked = new Set((await getLeagues()).flatMap((l) => l.teams.map((t) => t.slug)));
  const team = (id: number) => cup.teams.find((t) => t.id === id)!;
  const name = (id: number, short = false) => {
    const t = team(id);
    const label = short ? t.short_name : t.name;
    const mark = <>{crest(t, "sm")}{label}</>;
    return linked.has(t.slug) ? <Link href={teamPath(locale, t.slug)} className="inline-flex items-center gap-1.5 hover:underline">{mark}</Link> : <span className="inline-flex items-center gap-1.5">{mark}</span>;
  };
  const bounds: Record<Zone, [number, number]> = { direct: [1, cup.phase.direct_to_rank], playoff: [cup.phase.direct_to_rank + 1, cup.phase.playoff_to_rank], out: [cup.phase.playoff_to_rank + 1, cup.phase.teams] };
  const groups = table.every((r) => r.played > 0) ? playoffGroups(table, cup.phase) : [];
  // Dự đoán chỉ hiện khi mô hình bản chính đã được kiểm trên trận cúp.
  const tested = (await getMatchModel())?.backtest?.cup ?? null;
  const shown = [...(next?.matches ?? []), ...(last?.matches ?? [])];
  const predictions = tested ? await getPredictions(shown.map((m) => m.id)) : new Map();
  // Cơ hội đi tiếp: chỉ khi mô hình đã được kiểm trên trận cúp, đã có lần mô phỏng và vòng phân hạng còn trận.
  const left = phaseMatches.filter((m) => m.status !== "finished" && m.status !== "cancelled").length;
  const crowned = cup.matches.some((m) => m.round === "final" && m.status === "finished");
  const forecast = tested && !crowned ? await getSeasonForecast(cup.season_id) : null;
  // Ngôi vô địch và các chặng đấu loại: chặng nào đã chốt thì lần mô phỏng mới không còn cột đó.
  const race = (forecast?.teams ?? []).filter((t) => t.title > 0).sort((a, b) => b.title - a.title || (b.final ?? 0) - (a.final ?? 0));
  const stages = (["last16", "quarter", "semi", "final", "title"] as const).filter((s) => race.some((t) => t[s] !== undefined));
  const odds = (left > 0 ? (forecast?.teams ?? []) : []).filter((t) => t.top24 !== undefined && t.top8 !== undefined)
    .sort((a, b) => b.top24! - a.top24! || b.top8! - a.top8! || (b.mean_points ?? 0) - (a.mean_points ?? 0));
  const formatDay = (iso: string) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "long", year: "numeric" }).format(new Date(iso));
  const date = locale === "vi" ? "23/12/2026" : "23 December 2026";
  const list = (matches: Match[]) => (
      <ol className="mt-3 grid gap-x-8 border-t border-neutral-200 md:grid-cols-2 xl:grid-cols-3">
        {matches.map((m) => (
          <li key={m.id} className="border-b border-neutral-200 py-3">
            <p className="text-sm text-neutral-600">
              <LocalTime iso={m.kickoff_at} confirmed={m.kickoff_confirmed} locale={locale} time={m.status !== "finished"} />
            </p>
            <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-x-1.5 wrap-break-word text-sm min-[24rem]:gap-x-2 min-[24rem]:text-[0.9375rem]">
              <span>{name(m.home_team_id, true)}</span>
              <Link href={matchPath(locale, m)} aria-label={footballText(locale).matchLink(team(m.home_team_id).name, team(m.away_team_id).name)} className="min-w-11 rounded sm:min-w-14 bg-neutral-100 px-2 py-1 text-center font-bold tabular-nums hover:bg-neutral-200"><LiveScore id={m.id} iso={m.kickoff_at} confirmed={m.kickoff_confirmed} done={m.status === "finished"}>{m.home_score !== null ? `${m.home_score}–${m.away_score}` : "–"}</LiveScore></Link>
              <span>{name(m.away_team_id, true)}</span>
            </div>
            <Said p={predictions.get(m.id)?.model} match={m} locale={locale} />
          </li>
        ))}
      </ol>
  );
  // Điện thoại: ba chặng cuối; màn rộng thêm vòng 1/8 và tứ kết.
  const wide = (s: (typeof stages)[number]) => (s === "last16" || s === "quarter" ? "hidden @[34rem]:table-cell" : "");
  const raceTable = (rows: typeof race, offset: number) => (
    <table aria-labelledby="vo-dich-c1" className="w-full border-collapse text-left tabular-nums">
      <thead>
        <tr className="border-b border-neutral-300 text-sm text-neutral-600">
          <th scope="col" className="py-2 pr-2 font-semibold">{text.cols.team}</th>
          {stages.map((s) => <th key={s} scope="col" className={`w-[4.75rem] py-2 pl-2 text-right font-semibold ${wide(s)}`}>{text.stages[s]}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((t, i) => (
          <tr key={t.team_id} className="border-b border-neutral-200">
            <th scope="row" className="py-2.5 pr-2 align-top font-semibold">{name(t.team_id, true)}</th>
            {stages.map((s) => (
              <td key={s} className={`py-2.5 pl-2 text-right align-top ${s === "title" ? "font-bold" : ""} ${wide(s)}`}>
                {t[s] === undefined ? "–" : chance(t[s])}
                {s === "title" && <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-neutral-200"><span className={`block h-full ${i + offset === 0 ? "bg-accent" : "bg-neutral-500"}`} style={{ width: `${(t.title / race[0]!.title) * 100}%` }} /></span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  const TOP = 8;
  const label = (id: number) => team(id).short_name;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(leagueLd({ name: SITE_NAME, url: SITE_URL }, {
        name: CUP_NAME, path: CUP_PATH(locale), season: text.description(cup.season), teams: cup.teams.map((t) => ({ name: t.name, ...(linked.has(t.slug) && { path: teamPath(locale, t.slug) }) })),
      })) }} />
      <Crumbs locale={locale} trail={[{ name: CUP_NAME, path: CUP_PATH(locale) }]} />
      <div className="cards">
      <header className="lg-hero">
        <div className="flex items-start gap-4">
          {crest({ crest: CUP_EMBLEM }, "xl", true)}
          <div className="min-w-0">
            <h1 className="text-3xl font-bold sm:text-4xl">{CUP_NAME}</h1>
            <p className="mt-2 max-w-3xl">{text.intro(cup.season, cup.phase.matches_each, cup.phase.direct_to_rank, cup.phase.playoff_to_rank, cup.phase.teams)}</p>
          </div>
        </div>
        <div className="sp-progress mt-0! w-full self-center"><p>{text.progress(phaseMatches.length - left, phaseMatches.length, complete.length, days.length)}</p><span aria-hidden="true"><i style={{ width: `${((phaseMatches.length - left) / Math.max(1, phaseMatches.length)) * 100}%` }} /></span></div>
      </header>
      <PageJump label={jump.label} items={[[Boolean(forecast) && race.length > 0, "vo-dich", jump.forecast], [Boolean(next ?? last), "lich-dau", jump.matches], [true, "bang-c1", text.table]]} />

      {forecast && race.length > 0 && (
        <section id="vo-dich" aria-labelledby="vo-dich-c1" className={`@container scroll-mt-24 ${groups.length > 0 ? "lg:col-span-7" : ""}`}>
          <p className="flex items-center gap-2 text-sm font-bold uppercase text-accent"><span aria-hidden="true" className="size-2 rounded-sm bg-accent" />{text.model}</p>
          <h2 id="vo-dich-c1" className="mt-1 text-2xl font-bold">{QUESTION_TEXT[locale].cupTitle(cup.season)}</h2>
          {race.length > 2 && <p className="mt-2">{text.titleLead(race.slice(0, 3).map((t) => `${label(t.team_id)} ${chance(t.title)}`).join(", "), race[0]!.title >= 2 * race[1]!.title)}</p>}
          <div className="mt-3">{raceTable(race.slice(0, TOP), 0)}</div>
          {race.length > TOP && (
            <details className="mt-2">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline">{text.others(race.length - TOP)}</summary>
              {raceTable(race.slice(TOP), TOP)}
            </details>
          )}
          <p className="mt-3 text-sm text-neutral-600">{text.titleNote(formatDay(forecast.as_of))}</p>
        </section>
      )}

      {groups.length > 0 && (
        <section aria-labelledby="play-off-c1" className={forecast && race.length > 0 ? "lg:col-span-5" : ""}>
          <h2 id="play-off-c1" className="text-xl font-bold">{text.pairs}</h2>
          <ul className="mt-3 border-t border-neutral-200">
            {groups.map((g) => (
              <li key={g.seeded[0]!.team_id} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-neutral-200 py-3">
                {name(g.seeded[0]!.team_id, true)} {text.or} {name(g.seeded[1]!.team_id, true)}
                <span className="text-neutral-600">{text.versus}</span>
                {name(g.unseeded[0]!.team_id, true)} {text.or} {name(g.unseeded[1]!.team_id, true)}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-neutral-600">{text.pairsNote}</p>
        </section>
      )}

      {(next || last) && (
        <section aria-labelledby="lich-dau">
          <h2 id="lich-dau" className="scroll-mt-16 text-xl font-bold">{jump.board}</h2>
          <Tabs label={jump.board} labels={[...(next ? [text.fixtures(next.round)] : []), ...(last ? [text.results(last.round)] : [])]}>
            {next && list(next.matches.filter((m) => m.status !== "finished"))}
            {last && list(last.matches.filter((m) => m.status === "finished"))}
          </Tabs>
        </section>
      )}

      <section aria-labelledby="bang-c1" className={`@container ${forecast && odds.length > 0 ? "lg:col-span-7" : ""}`}>
        <h2 id="bang-c1" className="scroll-mt-16 text-xl font-bold">{text.table}</h2>
        {/* Điện thoại: chỉ giữ hạng, đội, số trận, hiệu số, điểm để không phải cuộn ngang; màn rộng hiện đủ cột. Vùng của bảng là dòng tiêu đề, không phải cột. */}
        <table aria-labelledby="bang-c1" className="mt-3 w-full border-collapse text-left text-[0.9375rem] sm:text-base tabular-nums">
          <thead>
            <tr className="border-b border-neutral-300 text-sm text-neutral-600">
              <th scope="col" className="w-9 py-2 pr-1.5 font-semibold">{text.cols.rank}</th>
              <th scope="col" className="py-2 pr-2 font-semibold">{text.cols.team}</th>
              <th scope="col" className="px-1.5 py-2 text-right font-semibold">{text.cols.played}</th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-semibold @[34rem]:table-cell"><abbr title={text.colsLong.won} className="no-underline">{text.cols.won}</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-semibold @[34rem]:table-cell"><abbr title={text.colsLong.drawn} className="no-underline">{text.cols.drawn}</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-semibold @[34rem]:table-cell"><abbr title={text.colsLong.lost} className="no-underline">{text.cols.lost}</abbr></th>
              <th scope="col" className="hidden px-1.5 py-2 text-right font-semibold @[34rem]:table-cell"><abbr title={text.colsLong.goals} className="no-underline">{text.cols.goals}</abbr></th>
              <th scope="col" className="px-1.5 py-2 text-right font-semibold"><abbr title={text.colsLong.diff} className="no-underline">{text.cols.diff}</abbr></th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">{text.cols.points}</th>
            </tr>
          </thead>
          <tbody>
            {table.flatMap((r, i) => {
              // Vùng tính theo thứ tự dòng: hai đội cùng hạng vẫn nằm ở hai dòng khác nhau của bảng.
              const zone = zoneOf(i + 1, cup.phase);
              const diff = r.gf - r.ga;
              return [
                ...(i === 0 || zoneOf(i, cup.phase) !== zone ? [
                  <tr key={zone} className={ZONE_STYLE[zone]}>
                    <th scope="colgroup" colSpan={9} className="px-2 py-1.5 text-left text-sm font-bold">{text.zone[zone](...bounds[zone])}</th>
                  </tr>,
                ] : []),
                <tr key={r.team_id} className="border-b border-neutral-200">
                  <td className="py-2 pr-2">{r.rank}</td>
                  <th scope="row" className="py-2 pr-2 font-semibold">
                    <span className="@[40rem]:hidden">{name(r.team_id, true)}</span>
                    <span className="hidden @[40rem]:inline">{name(r.team_id)}</span>
                  </th>
                  <td className="px-1.5 py-2 text-right">{r.played}</td>
                  <td className="hidden px-1.5 py-2 text-right @[34rem]:table-cell">{r.won}</td>
                  <td className="hidden px-1.5 py-2 text-right @[34rem]:table-cell">{r.drawn}</td>
                  <td className="hidden px-1.5 py-2 text-right @[34rem]:table-cell">{r.lost}</td>
                  <td className="hidden whitespace-nowrap px-1.5 py-2 text-right @[34rem]:table-cell">{r.gf}–{r.ga}</td>
                  <td className="whitespace-nowrap px-1.5 py-2 text-right">{diff > 0 ? "+" : diff < 0 ? "−" : ""}{Math.abs(diff)}</td>
                  <td className="py-2 pl-2 text-right font-bold">{r.points}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
        <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.order((cup.tiebreakers ?? []).map((t) => names[t]).join(", "))}</p>
      </section>

      {forecast && odds.length > 0 && (
        <section aria-labelledby="co-hoi-c1" className="@container lg:col-span-5">
          <p className="text-sm font-bold uppercase text-neutral-600">{text.model}</p>
          <h2 id="co-hoi-c1" className="mt-1 text-xl font-bold">{text.odds}</h2>
          <table aria-labelledby="co-hoi-c1" className="mt-3 w-full border-collapse text-left tabular-nums">
            <thead>
              <tr className="border-b border-neutral-300 text-sm text-neutral-600">
                <th scope="col" className="py-2 pr-2 font-semibold">{text.cols.team}</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">{text.oddsCols.top8(cup.phase.direct_to_rank)}</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">{text.oddsCols.top24(cup.phase.playoff_to_rank)}</th>
                <th scope="col" className="hidden py-2 pl-2 text-right font-semibold @[26rem]:table-cell">{text.oddsCols.points}</th>
              </tr>
            </thead>
            <tbody>
              {odds.map((t) => (
                <tr key={t.team_id} className="border-b border-neutral-200">
                  <th scope="row" className="py-2 pr-2 font-semibold">{name(t.team_id, true)}</th>
                  <td className="px-2 py-2 text-right">{chance(t.top8!)}</td>
                  <td className="px-2 py-2 text-right font-bold">{chance(t.top24!)}</td>
                  <td className="hidden py-2 pl-2 text-right @[26rem]:table-cell">{t.mean_points === null ? "–" : t.mean_points.toFixed(1).replace(".", locale === "vi" ? "," : ".")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-neutral-600">{text.oddsNote(left, formatDay(forecast.as_of))}</p>
        </section>
      )}

      </div>

      <footer className="mt-12 max-w-3xl border-t border-neutral-200 pt-4 text-sm text-neutral-600">
        {tested ? <p><span className="mr-2 font-bold uppercase">{text.model}</span>{text.modelNote(tested)}</p> : <p>{text.noModel}</p>}
        <p className="mt-2">{text.source(date)}</p>
        <p className="mt-2" lang="en">{cup.attribution}.</p>
      </footer>
    </>
  );
}
