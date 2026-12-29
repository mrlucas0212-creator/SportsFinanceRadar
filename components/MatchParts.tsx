import { ProbabilityBar } from "@/components/ProbabilityBar";
import { ScenarioBars } from "@/components/ScenarioBars";
import { scenarioRows, scenarios, SCENARIO_TITLE, scoreGrid } from "@/lib/score-grid";
import Link from "@/components/Link";
import type { ReactNode } from "react";
import { Form } from "@/components/Football";
import { methodPath, methodText } from "@/lib/method-text";
import { LocalTime } from "@/components/LocalTime";
import { athletePath, athleteText } from "@/lib/athlete-text";
import { type ModelPrediction, type MysticPrediction } from "@/lib/football";
import { type Match, type Team } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { matchText, oneDecimal } from "@/lib/match-text";
import { recentMatches, type CompareRow } from "@/lib/match-compare";
import { type StrengthPoint } from "@/lib/table-view";
import { matchPath, percents, rangeRows, type PastSummary, type Side } from "@/lib/match-view";
import { type Track } from "@/lib/scoreboard-view";
import { H2H_TITLE, h2hFacts, h2hText } from "@/lib/h2h-facts";

/** Các khối của trang trận, dùng chung cho trận giải (`MatchPage`) và trận cúp (`CupMatchPage`). */
export type Names = { home: string; away: string };

export function Layer({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="scroll-mt-12 border-t-2 border-neutral-900 pt-3 text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** `showRank` false: trận đấu loại, bảng xếp hạng không còn ý nghĩa nên bỏ dòng hạng và điểm. */
export function DataTable({ home, away, rest, names, locale, power, showRank = true }: { showRank?: boolean; home: Side; away: Side; rest: { home: number | null; away: number | null }; names: Names; locale: Locale; power: { home: StrengthPoint; away: StrengthPoint; size: number } | null }) {
  const text = matchText(locale);
  const rows: [string, (s: Side, atHome: boolean) => ReactNode][] = [
    ...(showRank ? ([[text.rows.rank, (s) => s.rank ?? text.noRank], [text.rows.points, (s) => s.points]] satisfies [string, (s: Side) => ReactNode][]) : []),
    [text.rows.form, (s) => (s.form.length > 0 ? <Form form={s.form} locale={locale} /> : "–")],
    [text.rows.scored, (s) => text.perMatch(s.goals_for, s.played)],
    [text.rows.conceded, (s) => text.perMatch(s.goals_against, s.played)],
    ...(power ? ([
      [text.rows.attack, (_s, atHome) => { const p = atHome ? power.home : power.away; return text.strength(Math.round(p.attack * 100), p.attack_rank, power.size); }],
      [text.rows.defence, (_s, atHome) => { const p = atHome ? power.home : power.away; return text.strength(Math.round(p.concede * 100), p.defence_rank, power.size); }],
    ] satisfies [string, (s: Side, atHome: boolean) => ReactNode][]) : []),
  ];
  return (
    <table className="mt-4 w-full max-w-3xl">
      <thead className="border-b-2 border-neutral-900 text-sm">
        <tr>
          <td />
          <th scope="col" className="w-2/5 py-2 text-left">{names.home}</th>
          <th scope="col" className="w-2/5 py-2 text-left">{names.away}</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map(([label, cell]) => (
          <tr key={label} className="border-b border-neutral-200">
            <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-neutral-600">{label}</th>
            <td className="py-2 pr-3">{cell(home, true)}</td>
            <td className="py-2">{cell(away, false)}</td>
          </tr>
        ))}
        <tr className="border-b border-neutral-200">
          <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-neutral-600">
            {text.rows.homeRecord} / {text.rows.awayRecord.toLowerCase()}
          </th>
          <td className="py-2 pr-3">{text.record(home.venue)}</td>
          <td className="py-2">{text.record(away.venue)}</td>
        </tr>
        {rest.home !== null && rest.away !== null && (
          <tr className="border-b border-neutral-200">
            <th scope="row" className="py-2 pr-3 text-left text-sm font-normal text-neutral-600">{text.rows.rest}</th>
            <td className="py-2 pr-3">{text.days(rest.home)}</td>
            <td className="py-2">{text.days(rest.away)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function Meetings({ matches, teams, locale }: { matches: Match[]; teams: Team[]; locale: Locale }) {
  const text = matchText(locale);
  // Chưa gặp nhau mùa này thì không viết gì: phần đối đầu các mùa trước ở dưới đã nói đủ, một dòng "chưa gặp" đặt cạnh nó dễ bị hiểu là chưa từng gặp.
  if (matches.length === 0) return null;
  const name = (id: number) => teams.find((t) => t.id === id)!.short_name;
  return (
    <p className="mt-4">
      <span className="text-sm text-neutral-600">{text.meetings}: </span>
      {matches.map((m, i) => (
        <span key={m.id}>
          {i > 0 && "; "}
          <Link href={matchPath(locale, m)} className="font-semibold underline">
            {name(m.home_team_id)} {m.home_score}–{m.away_score} {name(m.away_team_id)}
          </Link>
        </span>
      ))}
    </p>
  );
}

/** So sánh hai đội bằng thanh đối xứng: chủ nhà mọc sang trái, khách mọc sang phải, số nằm ngoài thanh. Màu theo đội như thanh xác suất. */
export function Compare({ rows, names, locale }: { rows: CompareRow[]; names: Names; locale: Locale }) {
  const text = matchText(locale).compare;
  if (rows.length === 0) return null;
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const show = (r: CompareRow, v: number) => (r.kind === "share" ? `${Math.round(v * 100)}%` : v.toLocaleString(tag, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const wins = (r: CompareRow, mine: number, other: number) => mine !== other && (r.better === "high" ? mine > other : mine < other);
  return (
    <section aria-labelledby="so-sanh" className="mt-8 max-w-3xl">
      <h3 id="so-sanh" className="scroll-mt-14 text-lg font-bold">{text.title}</h3>
      <p className="mt-3 flex justify-between text-sm font-semibold">
        <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-neutral-900" aria-hidden />{names.home}</span>
        <span className="flex items-center gap-2">{names.away}<span className="size-3 rounded-sm bg-data" aria-hidden /></span>
      </p>
      <ul className="mt-2">
        {rows.map((r) => {
          const max = Math.max(r.home, r.away, r.kind === "share" ? 0.1 : 0.5);
          return (
            <li key={r.key} className="border-b border-neutral-200 py-2" aria-label={text.read(text.rows[r.key], names.home, show(r, r.home), names.away, show(r, r.away))}>
              <p className="text-center text-sm text-neutral-600">
                {text.rows[r.key]}
                {r.better === "low" && <> ({text.lowBetter})</>}
              </p>
              <div className="mt-1 grid grid-cols-[3.25rem_1fr_1fr_3.25rem] items-center gap-x-1 tabular-nums" aria-hidden>
                <span className={wins(r, r.home, r.away) ? "font-bold" : ""}>{show(r, r.home)}</span>
                <span className="flex h-3 justify-end"><span className="rounded-l-sm bg-neutral-900" style={{ width: `${(r.home / max) * 100}%` }} /></span>
                <span className="flex h-3"><span className="rounded-r-sm bg-data" style={{ width: `${(r.away / max) * 100}%` }} /></span>
                <span className={`text-right ${wins(r, r.away, r.home) ? "font-bold" : ""}`}>{show(r, r.away)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}

/** Năm trận gần nhất của một đội: kết quả, ngày, sân, đối thủ, tỉ số nhìn từ phía đội. */
export function Recent({ team, prior, teams, locale }: { team: Team; prior: Match[]; teams: Team[]; locale: Locale }) {
  const text = matchText(locale).recent;
  const rows = recentMatches(prior, team.id);
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="text-lg font-bold">{text.title(team.short_name)}</h3>
      <ul className="mt-2">
        {rows.map((r) => (
          <li key={r.match.id} className="flex items-center gap-3 border-b border-neutral-200 py-2">
            <Form form={[r.result]} locale={locale} />
            <span className="w-12 shrink-0 text-sm tabular-nums text-neutral-600">{new Date(r.match.kickoff_at).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", timeZone: "Asia/Ho_Chi_Minh" })}</span>
            <Link href={matchPath(locale, r.match)} className="min-w-0 flex-1 hover:underline">
              <span className="font-semibold tabular-nums">{r.goals_for}–{r.goals_against}</span> {teams.find((t) => t.id === r.opponent_id)?.short_name}
            </Link>
            <span className="shrink-0 text-sm text-neutral-600">{r.at_home ? text.home : text.away}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const seasonLabel = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, "0")}`;

/** Lịch sử đối đầu ở giải trong các mùa trước: một câu tổng, một câu riêng sân chủ nhà, rồi bảng từng trận. */
export function Past({ past, names, teams, homeId, locale }: { past: PastSummary; names: Names; teams: Team[]; homeId: number; locale: Locale }) {
  const text = matchText(locale).past;
  const insights = h2hText(locale, h2hFacts(past.rows, homeId), names);
  const name = (id: number) => teams.find((t) => t.id === id)?.short_name ?? "";
  const row = (m: PastSummary["rows"][number]) => (
    <tr key={m.played_on} className="border-b border-neutral-200">
      <td className="py-2 pr-3 text-neutral-600">{seasonLabel(m.season_year)}</td>
      <td className="pr-3 text-neutral-600">{new Date(`${m.played_on}T12:00:00Z`).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" })}</td>
      <td>
        <span className={m.home_score > m.away_score ? "font-semibold" : ""}>{name(m.home_team_id)}</span> {m.home_score}–{m.away_score} <span className={m.away_score > m.home_score ? "font-semibold" : ""}>{name(m.away_team_id)}</span>
      </td>
    </tr>
  );
  const table = (rows: PastSummary["rows"], head: boolean) => (
    <table className="mt-3 w-full max-w-xl tabular-nums">
      <thead className={head ? "border-b-2 border-neutral-900 text-left text-sm" : "sr-only"}>
        <tr>
          <th scope="col" className="py-2 pr-3">{text.columns.season}</th>
          <th scope="col" className="pr-3">{text.columns.date}</th>
          <th scope="col">{text.columns.match}</th>
        </tr>
      </thead>
      <tbody>{rows.map(row)}</tbody>
    </table>
  );
  return (
    <section aria-labelledby="doi-dau" className="mt-8">
      <h3 id="doi-dau" className="scroll-mt-14 text-lg font-bold">{text.title(seasonLabel(past.first_year))}</h3>
      <p className="mt-2 max-w-3xl">
        {text.record(past.rows.length, names, past.home_wins, past.draws, past.away_wins, past.home_goals, past.away_goals)}
        {past.here.played >= 2 && past.here.played < past.rows.length && <> {text.here(names.home, past.here.played, past.here.won, past.here.drawn, past.here.lost)}</>}
      </p>
      {insights.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-bold uppercase">{H2H_TITLE[locale]}</h4>
          <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">{insights.map((line) => <li key={line}>{line}</li>)}</ul>
        </>
      )}
      {table(past.rows.slice(0, 6), true)}
      {past.rows.length > 6 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm underline">{text.more(past.rows.length - 6)}</summary>
          {table(past.rows.slice(6), false)}
        </details>
      )}
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note}</p>
    </section>
  );
}

export function Locked({ at, hash, locale }: { at: string; hash: string; locale: Locale }) {
  return <p className="mt-4 text-sm text-neutral-600">{matchText(locale).locked(<LocalTime iso={at} locale={locale} />, hash.slice(0, 12))}</p>;
}

/** Khoảng 90% của từng xác suất. Dự đoán khoá trước khi có phần này, và trận cúp liên giải, thì không có gì để hiện. */
export function ModelRange({ forecast, names, locale }: { forecast: ModelPrediction; names: Names; locale: Locale }) {
  const rows = rangeRows(forecast), text = matchText(locale).range;
  if (!rows) return null;
  const label = { home: names.home, draw: matchText(locale).draw, away: names.away };
  return (
    <div className="mt-6 max-w-2xl">
      <h3 className="font-bold">{text.title}</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,8rem)_1fr_4.5rem] items-center gap-3">
            <span className="truncate text-neutral-600">{label[r.key]}</span>
            <span className="relative h-3 rounded bg-neutral-100" aria-hidden>
              <span className="absolute inset-y-0 rounded bg-accent opacity-30" style={{ left: `${r.low}%`, width: `${r.high - r.low}%` }} />
              <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 bg-neutral-900" style={{ left: `${r.p}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums">{r.low}–{r.high}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-neutral-600">{text.note}</p>
    </div>
  );
}

export function Model({ forecast, names, locale, trust, track }: { forecast: ModelPrediction; names: Names; locale: Locale; trust: string | null; track: Track | null }) {
  const text = matchText(locale);
  const r = forecast.reasons;
  const scores = forecast.scoreline.map((s) => `${s.home}–${s.away} (${Math.round(s.p * 100)}%)`).join(", ");
  return (
    <>
      <div className="mt-4 max-w-2xl">
        <ProbabilityBar p={forecast} names={names} locale={locale} />
      </div>
      <ModelRange forecast={forecast} names={names} locale={locale} />
      <h3 className="mt-8 font-bold">{text.why}</h3>
      <ul className="mt-2 max-w-3xl list-disc space-y-1 pl-5">
        <li>{text.reasonIndex(names, r.home, r.away)}</li>
        <li>{text.reasonGoals(names, oneDecimal(r.expected_goals.home, locale), oneDecimal(r.expected_goals.away, locale))}</li>
        <li>{text.reasonScores(scores)}</li>
        <li>{r.shared ? text.reasonShared(r.shared.leagues, r.history.matches - r.shared.cup_matches, r.shared.cup_matches) : text.reasonHistory(r.history.seasons, r.history.matches)}</li>
      </ul>
      <ScoreGridView forecast={forecast} names={names} locale={locale} />
      {(trust || track) && <h3 className="mt-8 font-bold">{text.trustTitle}</h3>}
      {trust && (
        <p className="mt-2 max-w-3xl">
          {trust}{" "}
          <Link href={`${methodPath(locale)}#${methodText(locale).sections[2]!.id}`} className="underline">
            {methodText(locale).link}
          </Link>
        </p>
      )}
      {track && <p className="mt-2 max-w-3xl">{text.track(Math.round(track.from * 100), Math.round(track.to * 100), Math.round(track.hit_rate * 100), track.count)}</p>}
      <Locked at={forecast.locked_at} hash={forecast.content_hash} locale={locale} />
    </>
  );
}

/** Bảng tỉ số dạng ô màu: một sắc, đậm dần theo xác suất. Số nằm trong ô nên không cần đọc màu mới hiểu. */
export function ScoreGridView({ forecast, names, locale }: { forecast: ModelPrediction; names: Names; locale: Locale }) {
  const text = matchText(locale).grid;
  const grid = scoreGrid({ p_draw: forecast.p_draw, expected: forecast.reasons.expected_goals, scoreline: forecast.scoreline });
  if (!grid) return null;
  // Kịch bản cộng trên bảng rộng hơn bảng vẽ ra, để phần "đội nào ghi trên 5 bàn" không bị bỏ sót.
  const wide = scoreGrid({ p_draw: forecast.p_draw, expected: forecast.reasons.expected_goals, scoreline: forecast.scoreline }, 8);
  const lines = wide ? scenarioRows(locale, scenarios(wide), names) : [];
  const top = grid.cells[grid.best.home]![grid.best.away]!;
  const pct = (v: number) => (v < 0.005 ? "<1" : String(Math.round(v * 100)));
  const goals = Array.from({ length: grid.max + 1 }, (_, i) => i);
  return (
    <div className="mt-8">
      <h3 className="font-bold">{text.title}</h3>
      <p className="mt-1 max-w-3xl text-sm text-neutral-600">{text.caption(names.home, names.away)}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="border-separate border-spacing-0.5 text-center tabular-nums">
          <thead>
            <tr>
              <td />
              <th scope="colgroup" colSpan={grid.max + 1} className="pb-1 text-left text-sm font-semibold">{names.away} →</th>
            </tr>
            <tr>
              <th scope="col" className="pr-2 text-left text-sm font-semibold">{names.home} ↓</th>
              {goals.map((a) => <th key={a} scope="col" className="w-11 pb-1 text-sm font-semibold sm:w-14">{a}</th>)}
            </tr>
          </thead>
          <tbody>
            {goals.map((h) => (
              <tr key={h}>
                <th scope="row" className="pr-2 text-right text-sm font-semibold">{h}</th>
                {goals.map((a) => {
                  const v = grid.cells[h]![a]!;
                  const strength = v / top;
                  // Hai đoạn thang: ô nhạt giữ chữ đen, ô đậm giữ chữ trắng, không có ô xám vừa làm chữ khó đọc.
                  const best = h === grid.best.home && a === grid.best.away;
                  return (
                    <td key={a} title={text.cell(names.home, h, names.away, a, `${pct(v)}%`)}
                      className={`h-10 w-11 rounded-sm text-sm sm:h-11 sm:w-14 ${strength >= 0.6 ? "text-white" : "text-neutral-900"} ${best ? "font-bold outline outline-2 outline-offset-1 outline-neutral-900" : ""}`}
                      style={{ backgroundColor: `color-mix(in srgb, var(--color-neutral-900) ${((strength >= 0.6 ? 0.6 + 0.36 * strength : 0.04 + 0.65 * strength) * 100).toFixed(1)}%, transparent)` }}>
                      {pct(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-3xl text-sm text-neutral-600">{text.note(grid.beyond < 0.005 ? (locale === "vi" ? "dưới 1%" : "under 1%") : `${Math.round(grid.beyond * 100)}%`)}</p>
      {lines.length > 0 && (
        <>
          <h4 className="mt-5 text-sm font-bold uppercase">{SCENARIO_TITLE[locale]}</h4>
          <ScenarioBars rows={lines} />
        </>
      )}
    </div>
  );
}

export function Mystic({ reading, names, locale }: { reading: MysticPrediction; names: Names; locale: Locale }) {
  const text = matchText(locale);
  const r = reading.reasons;
  const dayName = athleteText(locale).dayName(r.day.stem, r.day.branch, r.day.branch_index);
  const people = (list: { slug: string; name: string }[]) =>
    list.length === 0 ? "–" : list.map((p, i) => (
      <span key={p.slug}>
        {i > 0 && ", "}
        <Link href={athletePath(locale, p.slug)} className="underline">
          {p.name}
        </Link>
      </span>
    ));
  return (
    <>
      <p className="mt-4">{text.matchDay(dayName, r.zone.replaceAll("_", " "))}</p>
      <div className="mt-4 grid gap-8 sm:grid-cols-2">
        {([["home", names.home], ["away", names.away]] as const).map(([side, name]) => (
          <div key={side}>
            <h3 className="font-bold">{name}</h3>
            <p className="text-sm text-neutral-600">{text.teamReading(r[side].harmony.length, r[side].clash.length, r[side].counted)}</p>
            <dl className="mt-2 space-y-2 text-sm">
              <div>
                <dt className="font-semibold">{text.harmony}</dt>
                <dd>{people(r[side].harmony)}</dd>
              </div>
              <div>
                <dt className="font-semibold">{text.clash}</dt>
                <dd>{people(r[side].clash)}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
      <p className="mt-6 font-semibold">{text.lean(r.lean === 0 ? null : r.lean > 0 ? names.home : names.away)}</p>
      <div className="mt-3 max-w-2xl">
        <ProbabilityBar p={reading} names={names} locale={locale} tone="mystic" />
      </div>
      <p className="mt-4 max-w-3xl text-sm text-neutral-600">{text.conversion(percents([r.base.home, r.base.draw, r.base.away]))}</p>
      <Locked at={reading.locked_at} hash={reading.content_hash} locale={locale} />
    </>
  );
}
