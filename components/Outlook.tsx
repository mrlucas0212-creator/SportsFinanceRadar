import Link from "@/components/Link";
import { LineChart } from "@/components/LineChart";
import { getRatings, ratingsSince, getSeasonForecast, getSeasonSummary, type League } from "@/lib/football";
import { standings, teamPath } from "@/lib/football-view";
import { schedules, teamStory, teamStoryLabels, type Schedule } from "@/lib/team-story";
import type { Locale } from "@/lib/i18n";
import { methodPath } from "@/lib/method-text";
import { movers, rankRows, ratingSeries, signed, summaryText, thresholds, type Mover } from "@/lib/summary-view";

const number = (n: number, locale: Locale) => n.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB");
const day = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "short" }).format(new Date(iso));
const pct = (p: number) => (p < 0.01 ? "" : `${Math.round(p * 100)}`);

/** Ba khối tự tính của trang giải: mốc điểm cuối mùa, phân bố thứ hạng, và đội nào đang lên hay xuống theo Radar Index. */
export async function SeasonOutlook({ league, locale }: { league: League; locale: Locale }) {
  const text = summaryText(locale);
  const [summary, ratings] = await Promise.all([getSeasonSummary(league.season_id), getRatings(league.teams.map((t) => t.id), ratingsSince(league))]);
  const team = (id: number) => league.teams.find((t) => t.id === id);
  const marks = summary ? thresholds(summary.rank_points, summary.slots, summary.playoff_rank) : [];
  const rows = summary ? rankRows(summary.team_ranks).filter((r) => team(r.team_id)) : [];
  const moved = movers(ratings).filter((m) => team(m.team_id) && Math.round(m.change) !== 0);
  const run = schedules(league.matches, latestRatings(ratings)).filter((s) => team(s.team_id) && s.fixtures.length === RUN);
  const runs: [string, Schedule[]][] = run.length >= 6 ? [[text.hardest, run.slice(0, 3)], [text.easiest, run.toReversed().slice(0, 3)]] : [];
  const groups: [string, Mover[]][] = [[text.up, moved.filter((m) => m.change > 0).slice(0, 3)], [text.down, moved.filter((m) => m.change < 0).toReversed().slice(0, 3)]];
  return (
    <>
      {summary && marks.length > 0 && (
        <section aria-labelledby="moc-diem" className="mt-12">
          <h2 id="moc-diem" className="text-xl font-bold">
            {text.thresholdsTitle}
          </h2>
          <p className="mt-2 max-w-3xl">{text.thresholdsIntro(number(summary.iterations, locale))}</p>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            {marks.map((m) => (
              <div key={m.kind} className="border border-neutral-300 p-4">
                <dt className="text-sm text-neutral-600">{text.threshold[m.kind](m.rank)}</dt>
                <dd className="mt-1">
                  <span className="block text-3xl font-bold tabular-nums">{text.points(m.typical)}</span>
                  <span className="mt-1 block text-sm text-neutral-600">{text.range(m.low, m.high)}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.thresholdsNote}</p>
          {summary.tie_decider && <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.tieDeciderNote}</p>}
          {summary.playoff_rank !== null && <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.playoffNote(summary.playoff_rank)}</p>}
        </section>
      )}
      {rows.length > 0 && (
        <section aria-labelledby="phan-bo-hang" className="mt-12">
          <h2 id="phan-bo-hang" className="text-xl font-bold">
            {text.ranksTitle}
          </h2>
          <p className="mt-2 max-w-3xl">{text.ranksIntro}</p>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-[46rem] border-separate border-spacing-0.5 text-center text-xs tabular-nums">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 bg-white py-1 pr-2 text-left text-sm">{text.team}</th>
                  <th scope="col" className="px-1 text-sm font-normal text-neutral-600">{text.span}</th>
                  {rows.map((_, k) => (
                    // Nhãn đầy đủ nằm ở aria-label: một span ẩn kiểu sr-only sẽ thoát khỏi khung cuộn và làm tràn trang.
                    <th key={k} scope="col" aria-label={text.rankHead(k + 1)} className="w-9 font-normal text-neutral-600">
                      {k + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team_id}>
                    <th scope="row" className="sticky left-0 bg-white py-1 pr-2 text-left text-sm font-semibold whitespace-nowrap">
                      <Link href={teamPath(locale, team(r.team_id)!.slug)} className="hover:underline">
                        {team(r.team_id)!.short_name ?? team(r.team_id)!.name}
                      </Link>
                    </th>
                    <td className="px-1 text-sm whitespace-nowrap text-neutral-600">{text.spanValue(r.low, r.high)}</td>
                    {r.ranks.map((p, k) => (
                      // Một sắc độ, nhạt tới đậm theo xác suất; chữ đổi sang trắng khi nền đủ đậm.
                      <td key={k} title={text.cell(team(r.team_id)!.name, k + 1, p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`)}
                        className={p >= 0.45 ? "text-white" : "text-neutral-900"} style={{ backgroundColor: p < 0.01 ? "var(--color-neutral-100)" : `color-mix(in srgb, var(--color-neutral-900) ${Math.round(100 * (0.08 + 0.92 * Math.min(1, p / 0.8)))}%, transparent)` }}>
                        {pct(p)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {groups.some(([, list]) => list.length > 0) && (
        <section aria-labelledby="len-xuong" className="mt-12">
          <h2 id="len-xuong" className="text-xl font-bold">
            {text.moversTitle}
          </h2>
          <p className="mt-2 max-w-3xl">
            {text.moversIntro(day(moved[0]!.since, locale))}{" "}
            <Link href={methodPath(locale)} className="underline">
              {text.method}
            </Link>
          </p>
          <div className="mt-4 grid gap-x-12 gap-y-6 sm:grid-cols-2">
            {groups.filter(([, list]) => list.length > 0).map(([title, list]) => (
              <div key={title}>
                <h3 className="border-b-2 border-neutral-900 pb-2 font-bold">{title}</h3>
                <ol>
                  {list.map((m) => (
                    <li key={m.team_id} className="flex justify-between gap-3 border-b border-neutral-200 py-2">
                      <Link href={teamPath(locale, team(m.team_id)!.slug)} className="font-semibold hover:underline">
                        {team(m.team_id)!.name}
                      </Link>
                      <span className="shrink-0 tabular-nums">
                        <span aria-hidden>{m.change > 0 ? "▲ " : "▼ "}</span>
                        {text.indexPoints(signed(m.change, locale))} <span className="text-neutral-600">· {number(Math.round(m.rating), locale)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}
      {runs.length > 0 && (
        <section aria-labelledby="lich-kho" className="mt-12">
          <h2 id="lich-kho" className="text-xl font-bold">
            {text.scheduleTitle}
          </h2>
          <p className="mt-2 max-w-3xl">{text.scheduleIntro(RUN)}</p>
          <div className="mt-4 grid gap-x-12 gap-y-6 sm:grid-cols-2">
            {runs.map(([title, list]) => (
              <div key={title}>
                <h3 className="border-b-2 border-neutral-900 pb-2 font-bold">{title}</h3>
                <ol>
                  {list.map((s) => (
                    <li key={s.team_id} className="border-b border-neutral-200 py-2">
                      <span className="flex justify-between gap-3">
                        <Link href={teamPath(locale, team(s.team_id)!.slug)} className="font-semibold hover:underline">
                          {team(s.team_id)!.name}
                        </Link>
                        <span className="shrink-0 tabular-nums">{number(Math.round(s.mean), locale)}</span>
                      </span>
                      <span className="block text-sm text-neutral-600">{s.fixtures.map((f) => team(f.opponent_id)?.short_name ?? "?").join(", ")}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

const RUN = 5;
const latestRatings = (points: { team_id: number; as_of: string; rating: number }[]) => {
  const out = new Map<number, number>();
  for (const p of points.toSorted((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of))) out.set(p.team_id, p.rating);
  return out;
};

/** Dữ kiện và câu chữ của hồ sơ nhanh; dùng cho cả đoạn trên trang lẫn thẻ mô tả. */
export async function teamProfile(league: League, teamId: number, locale: Locale) {
  const ids = league.teams.map((t) => t.id);
  const [ratings, forecast, summary] = await Promise.all([getRatings(ids, ratingsSince(league)), getSeasonForecast(league.season_id), getSeasonSummary(league.season_id)]);
  const row = standings(league.teams, league.matches, league.tiebreakers).find((r) => r.team_id === teamId)!;
  const schedule = schedules(league.matches, latestRatings(ratings)).find((s) => s.team_id === teamId) ?? null;
  const odds = forecast?.teams.find((t) => t.team_id === teamId) ?? null;
  const sentences = teamStory(locale, {
    name: league.teams.find((t) => t.id === teamId)!.name, teams: league.teams.length,
    standing: { rank: row.rank, points: row.points, played: row.played },
    index: movers(ratings, 28).find((m) => m.team_id === teamId) ?? movers(ratings).find((m) => m.team_id === teamId) ?? null,
    odds, ranks: summary ? (rankRows(summary.team_ranks).find((r) => r.team_id === teamId) ?? null) : null, schedule,
  });
  return { sentences, schedule };
}

export async function TeamProfile({ league, teamId, locale }: { league: League; teamId: number; locale: Locale }) {
  const { sentences, schedule } = await teamProfile(league, teamId, locale);
  const text = summaryText(locale);
  const labels = teamStoryLabels(locale);
  const team = (id: number) => league.teams.find((t) => t.id === id);
  if (sentences.length < 2) return null;
  return (
    <section aria-labelledby="ho-so" className="mt-8 max-w-3xl">
      <h2 id="ho-so" className="text-xl font-bold">
        {labels.label}
      </h2>
      <p className="mt-2 text-lg">{sentences.join(" ")}</p>
      {schedule && schedule.fixtures.length > 0 && (
        <>
          <h3 className="mt-4 font-bold">{text.next}</h3>
          <ol className="mt-1">
            {schedule.fixtures.map((f, k) => team(f.opponent_id) && (
              <li key={k} className="flex justify-between gap-3 border-b border-neutral-200 py-1.5">
                <span>
                  <Link href={teamPath(locale, team(f.opponent_id)!.slug)} className="font-semibold hover:underline">
                    {team(f.opponent_id)!.name}
                  </Link>{" "}
                  <span className="text-sm text-neutral-600">({f.at_home ? text.home : text.away})</span>
                </span>
                <span className="shrink-0 tabular-nums">{number(Math.round(f.rating), locale)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="mt-3 text-sm text-neutral-600">{labels.note}</p>
    </section>
  );
}

/** Radar Index của một đội theo thời gian. Cần ít nhất ba mốc mới vẽ. */
export async function TeamIndex({ league, teamId, locale }: { league: League; teamId: number; locale: Locale }) {
  const text = summaryText(locale);
  const history = await getRatings([teamId]);
  const series = ratingSeries(history);
  const last = history.at(-1);
  if (!last || series.length < 3) return null;
  const first = history[0]!;
  return (
    <section aria-labelledby="radar-index" className="mt-12">
      <h2 id="radar-index" className="text-xl font-bold">
        {text.indexTitle}
      </h2>
      <p className="mt-2 max-w-3xl">
        {text.indexNow(number(Math.round(last.rating), locale), last.rank, league.teams.length)} {text.indexChange(signed(last.rating - first.rating, locale), day(first.as_of, locale))}
      </p>
      <div className="mt-4 max-w-3xl">
        <LineChart points={series} indicator={{ unit: "", decimals: 0, frequency: "daily" }} locale={locale} label={text.indexTitle} help={text.indexHelp} />
      </div>
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">
        {text.indexNote}{" "}
        <Link href={methodPath(locale)} className="underline">
          {text.method}
        </Link>
      </p>
    </section>
  );
}
