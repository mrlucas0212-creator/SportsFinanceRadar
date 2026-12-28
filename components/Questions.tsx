import type { Metadata } from "next";
import { BACKTEST_TEXT, SEASON_BACKTEST } from "@/lib/season-backtest";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { crest } from "@/components/Crest";
import { LocalTime } from "@/components/LocalTime";
import { FedCard } from "@/components/FedMeeting";
import { InflationCard } from "@/components/InflationQuestion";
import { hasOpenThreshold, ThresholdCard } from "@/components/Threshold";
import { RaceChart } from "@/components/RaceChart";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { getChampionsLeague, getLeague, getSeasonTrend, type League } from "@/lib/football";
import { buildRace, teamPath } from "@/lib/football-view";
import { LOCALES, type Locale } from "@/lib/i18n";
import { CUP_EMBLEM, leagueInfo, leaguePath } from "@/lib/leagues";
import { methodPath } from "@/lib/method-text";
import { daysBetween, KINDS, movers, MOVERS_SHOWN, percent, playedBetween, QUESTION_TEXT, questionPath, resultLine, signedPoints, splitOf, type Line, type Mover, type Question } from "@/lib/question-view";
import { getBoard, getQuestions, type Board } from "@/lib/questions";
import { getFedQuestions } from "@/lib/fed-questions";
import { getInflationQuestions } from "@/lib/inflation-questions";
import { breadcrumbLd } from "@/lib/schema";
import { scoreboardPath } from "@/lib/scoreboard-view";
import { SEARCH_TEXT } from "@/lib/search";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { THRESHOLD_INDICATORS, THRESHOLD_TEXT } from "@/lib/threshold-view";
import { social } from "@/lib/social";
import { jsonLd } from "@/lib/text";

type Entry = { question: Question; league: League; board: Board; list: Line[] };

/** Mọi câu hỏi có số để hiện: giải đang có mùa này và đã có ít nhất một lần mô phỏng. */
async function load(): Promise<Entry[]> {
  const questions = await getQuestions();
  const keys = [...new Set(questions.map((q) => q.league))];
  const leagues = await Promise.all(keys.map((k) => getLeague(k)));
  const boards = await Promise.all(leagues.map((l) => (l ? getBoard(l.season_id) : null)));
  return questions.flatMap((question) => {
    const i = keys.indexOf(question.league);
    const [league, board] = [leagues[i], boards[i]];
    const list = league && board && league.season_id === question.season_id ? board.kinds.get(question.kind) : undefined;
    return league && board && list ? [{ question, league, board, list }] : [];
  });
}

/** Thay đổi trong 7 ngày: mũi tên và số điểm phần trăm. Không tô màu tốt xấu, vì tăng khả năng xuống hạng không phải tin vui. */
function Change({ change, locale, days }: { change: number | null; locale: Locale; days: number }) {
  if (change === null || Math.round(change * 100) === 0) return null;
  const n = signedPoints(change);
  return (
    <span role="img" aria-label={QUESTION_TEXT[locale].changeAria(n, days)} className="inline-flex items-center gap-0.5 rounded-full border border-neutral-300 px-1.5 text-xs font-semibold tabular-nums text-neutral-600">
      <span aria-hidden="true">{change > 0 ? "▲" : "▼"}</span>{Math.abs(Math.round(change * 100))}
    </span>
  );
}

type MoverItem = { question: Question; league: League; mover: Mover; days: number };
const span = (board: Board) => (board.before ? daysBetween(board.before, board.as_of) : 7);
const allMovers = (entries: Entry[], limit: number): MoverItem[] =>
  entries.flatMap((e) => movers(e.list, 20, e.board.iterations).map((mover) => ({ question: e.question, league: e.league, mover, days: span(e.board) })))
    .sort((a, b) => Math.abs(b.mover.change) - Math.abs(a.mover.change)).slice(0, limit);

function MoverList({ items, locale, columns = "" }: { items: MoverItem[]; locale: Locale; columns?: string }) {
  const text = QUESTION_TEXT[locale];
  return (
    <ul className={`grid grid-cols-1 gap-2 ${columns}`}>
      {items.map(({ question, league, mover, days }) => {
        const team = league.teams.find((x) => x.id === mover.team_id);
        return team && (
          <li key={`${question.id}-${mover.team_id}`}>
            <Link href={questionPath(locale, question)} className="flex min-h-14 items-center gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-2 hover:border-neutral-900">
              {crest(team, "md")}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{team.short_name}</span>
                <span className="block truncate text-xs text-neutral-600">{text.kinds[question.kind]} · {leagueInfo(league.key).name[locale]}</span>
              </span>
              <Change change={mover.change} locale={locale} days={days} />
              <span className="w-12 text-right font-bold tabular-nums">{percent(mover.p)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Khối trang chủ: các thay đổi lớn nhất tuần ở mọi giải. Không có thay đổi đáng kể thì không hiện. */
export async function HomeMovers({ locale }: { locale: Locale }) {
  const items = allMovers(await load(), 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="thay-doi">
      <h2 id="thay-doi" className="mb-3 text-lg font-semibold">{QUESTION_TEXT[locale].movers}</h2>
      <MoverList items={items} locale={locale} />
    </section>
  );
}

/** Câu hỏi "ai vô địch" của một giải, cho thẻ ở trang chủ. */
export async function titleQuestions() {
  const entries = await load();
  return new Map(entries.filter((e) => e.question.kind === "title").map((e) => [e.league.key, e] as const));
}

const alternates = (locale: Locale, q?: Question) => ({
  canonical: questionPath(locale, q),
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, questionPath(l, q)])), "x-default": questionPath("vi", q) },
});

export function questionsMetadata(locale: Locale): Metadata {
  const text = QUESTION_TEXT[locale];
  const page = { title: text.title, description: text.description, path: questionPath(locale) };
  return { title: page.title, description: page.description, alternates: alternates(locale), ...social(locale, page) };
}

type CardData = { href: string; name: string; emblem: string | null; title: string; teams: League["teams"]; list: Line[]; days: number };
const cardOf = (locale: Locale, { question, league, list, board }: Entry): CardData =>
  ({ href: questionPath(locale, question), name: leagueInfo(league.key).name[locale], emblem: leagueInfo(league.key).emblem, title: question.title[locale], teams: league.teams, list, days: span(board) });

/** Champions League không có trang câu hỏi riêng: thẻ dẫn tới khối "Đội nào vô địch" ở trang giải. Có sau migration 0052 và lần mô phỏng đầu tiên. */
async function cupCard(locale: Locale): Promise<CardData | null> {
  const cup = await getChampionsLeague();
  if (!cup || cup.matches.some((m) => m.round === "final" && m.status === "finished")) return null;
  const board = await getBoard(cup.season_id);
  const list = board?.kinds.get("title");
  return board && list ? { href: `${CUP_PATH(locale)}#vo-dich`, name: CUP_NAME, emblem: CUP_EMBLEM, title: QUESTION_TEXT[locale].cupTitle(cup.season), teams: cup.teams, list, days: span(board) } : null;
}

function Card({ card, locale }: { card: CardData; locale: Locale }) {
  const { teams, list, days } = card;
  return (
    <Link href={card.href} className="block h-full rounded-2xl border border-neutral-200 bg-white p-4 hover:border-neutral-900">
      <p className="flex items-center gap-2 text-sm text-neutral-600">{crest({ crest: card.emblem }, "sm", true)}{card.name}</p>
      <h3 className="mt-2 font-bold">{card.title}</h3>
      <ul className="mt-3 space-y-3">
        {list.slice(0, 3).map((l, i) => {
          const team = teams.find((x) => x.id === l.team_id);
          return team && (
            <li key={l.team_id}>
              <span className="flex items-center gap-2">
                {crest(team, "sm")}
                <span className="min-w-0 flex-1 truncate">{team.short_name}</span>
                <Change change={l.change} locale={locale} days={days} />
                <span className="w-11 text-right font-bold tabular-nums">{percent(l.p)}</span>
              </span>
              <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-neutral-200"><span className={`block h-full ${i === 0 ? "bg-accent" : "bg-neutral-500"}`} style={{ width: `${Math.round(l.p * 100)}%` }} /></span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm font-semibold underline">{QUESTION_TEXT[locale].open}</p>
    </Link>
  );
}

/** Kết quả kiểm lại trên các mùa đã kết thúc: bảng "nói bao nhiêu, xảy ra bao nhiêu" và so với cách đoán chỉ nhìn bảng xếp hạng. */
function SeasonTrust({ locale }: { locale: Locale }) {
  const text = BACKTEST_TEXT[locale];
  const b = SEASON_BACKTEST;
  const bar = (x: number, tone: string) => (
    <span aria-hidden="true" className="mt-1 block h-1.5 w-full rounded-full bg-neutral-200"><span className={`block h-1.5 rounded-full ${tone}`} style={{ width: `${Math.round(x * 100)}%` }} /></span>
  );
  return (
    <section id="tin-duoc" aria-labelledby="tin-duoc-h" className="mt-14 scroll-mt-24 border-t border-neutral-300 pt-8">
      <h2 id="tin-duoc-h" className="text-xl font-bold">{text.title}</h2>
      <p className="mt-3 max-w-3xl">{text.lead(b.probabilities, b.league_seasons)}</p>
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <table className="w-full max-w-xl self-start text-sm">
          <caption className="mb-3 text-left font-semibold">{text.caption}</caption>
          <thead>
            <tr className="text-left text-neutral-600">
              <th scope="col" className="w-2/5 pb-2 pr-4 font-normal">{text.cols.said}</th>
              <th scope="col" className="w-2/5 pb-2 pr-4 font-normal">{text.cols.happened}</th>
              <th scope="col" className="pb-2 text-right font-normal">{text.cols.n}</th>
            </tr>
          </thead>
          <tbody>
            {b.bins.map((row) => (
              <tr key={row.said} className="border-t border-neutral-200">
                <td className="py-2 pr-4 tabular-nums">{text.number(row.said)}{bar(row.said, "bg-neutral-500")}</td>
                <td className="py-2 pr-4 font-semibold tabular-nums">{text.number(row.happened)}{bar(row.happened, "bg-accent")}</td>
                <td className="py-2 text-right tabular-nums text-neutral-600">{text.count(row.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="max-w-xl">
          <p>{text.versus(b.better_than_table, b.league_seasons)}</p>
          <h3 className="mt-5 font-bold">{text.limits}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-neutral-600">
            {text.caveats.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

export async function QuestionsIndex({ locale }: { locale: Locale }) {
  const text = QUESTION_TEXT[locale];
  const entries = await load();
  if (entries.length === 0) notFound();
  const moved = allMovers(entries, 6);
  const [threshold, fed, inflation] = [await hasOpenThreshold(), (await getFedQuestions()).open !== null, (await getInflationQuestions()).open !== null];
  const finance = (threshold ? THRESHOLD_INDICATORS.length : 0) + (fed ? 1 : 0) + (inflation ? 1 : 0);
  const cup = await cupCard(locale);
  const groups = KINDS.map((kind) => ({ kind, items: [...entries.filter((e) => e.question.kind === kind).map((e) => cardOf(locale, e)), ...(kind === "title" && cup ? [cup] : [])] })).filter((g) => g.items.length > 0);
  const crumbs = [{ name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, { name: text.title, path: questionPath(locale) }];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, crumbs)) }} />
      <p className="flex items-center gap-2 text-sm font-bold uppercase text-accent"><span aria-hidden="true" className="size-2 rounded-sm bg-accent" />{text.layer}</p>
      <h1 className="mt-1 text-4xl font-bold">{text.title}</h1>
      <p className="mt-3 max-w-3xl text-lg">{text.intro}</p>
      <nav aria-label={text.title} className="mt-6 flex flex-wrap gap-2">
        {groups.map((g) => (
          <a key={g.kind} href={`#${g.kind}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-neutral-300 px-4 font-semibold hover:border-neutral-900">
            {text.kinds[g.kind]} <span className="text-sm font-normal text-neutral-600">{g.items.length}</span>
          </a>
        ))}
        {finance > 0 && (
          <a href="#finance" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-neutral-300 px-4 font-semibold hover:border-neutral-900">
            {THRESHOLD_TEXT[locale].group} <span className="text-sm font-normal text-neutral-600">{finance}</span>
          </a>
        )}
      </nav>
      <section aria-labelledby="thay-doi" className="mt-10">
        <h2 id="thay-doi" className="mb-3 text-xl font-bold">{text.movers}</h2>
        {moved.length > 0 ? <MoverList items={moved} locale={locale} columns="sm:grid-cols-2 lg:grid-cols-3" /> : <p className="text-neutral-600">{text.noMovers}</p>}
      </section>
      {groups.map((g) => (
        <section key={g.kind} id={g.kind} aria-labelledby={`${g.kind}-h`} className="mt-12 scroll-mt-24">
          <h2 id={`${g.kind}-h`} className="mb-4 text-xl font-bold">{text.kinds[g.kind]}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((card) => <li key={card.href}><Card card={card} locale={locale} /></li>)}
          </ul>
        </section>
      ))}
      {finance > 0 && (
        <section id="finance" aria-labelledby="finance-h" className="mt-12 scroll-mt-24">
          <h2 id="finance-h" className="mb-4 text-xl font-bold">{THRESHOLD_TEXT[locale].group}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {THRESHOLD_INDICATORS.map((i) => <li key={i.slug_en} className="empty:hidden"><ThresholdCard indicator={i} locale={locale} /></li>)}
            <li className="empty:hidden"><FedCard locale={locale} /></li>
            <li className="empty:hidden"><InflationCard locale={locale} /></li>
          </ul>
        </section>
      )}
      <SeasonTrust locale={locale} />
      <p className="mt-10 max-w-3xl text-sm text-neutral-600">
        {text.basis()} <LocalTime iso={entries.map((e) => e.board.as_of).sort().at(-1)!} locale={locale} />.{" "}
        <Link href={methodPath(locale)} className="underline">{text.method}</Link> · <Link href={scoreboardPath(locale)} className="underline">{text.record}</Link>
      </p>
      <p lang="en" className="mt-2 text-xs text-neutral-600">{[...new Set(entries.map((e) => e.league.attribution))].join(" ")}</p>
    </>
  );
}

async function find(locale: Locale, slug: string) {
  const entries = await load();
  const entry = entries.find((e) => e.question.slug[locale] === slug);
  return entry ? { entry, entries } : null;
}

export async function questionSlugs(locale: Locale) {
  return (await load()).map((e) => ({ locale, slug: e.question.slug[locale] }));
}

const leadOf = (locale: Locale, { league, list }: Entry) => {
  const name = (id: number) => league.teams.find((x) => x.id === id)?.short_name ?? "";
  const [first, ...rest] = list.slice(0, 3);
  return first ? QUESTION_TEXT[locale].lead(name(first.team_id), percent(first.p), rest.map((l) => `${name(l.team_id)} ${percent(l.p)}`)) : "";
};

export async function questionMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const found = await find(locale, slug);
  if (!found) notFound();
  const { question, league } = found.entry;
  const page = { title: question.title[locale], description: `${leadOf(locale, found.entry)} ${QUESTION_TEXT[locale].basis().split(",")[0]}.`, path: questionPath(locale, question) };
  return { title: page.title, description: page.description, alternates: alternates(locale, question), ...social(locale, page, question.kind === "title" ? { league: league.key } : {}) };
}

export async function QuestionPage({ locale, slug }: { locale: Locale; slug: string }) {
  const found = await find(locale, slug);
  if (!found) notFound();
  const { entry, entries } = found;
  const { question, league, board, list } = entry;
  const text = QUESTION_TEXT[locale];
  const team = (id: number) => league.teams.find((x) => x.id === id);
  const name = (id: number) => team(id)?.short_name ?? "";
  const race = buildRace(await getSeasonTrend(league.season_id, question.kind, list.slice(0, 5).map((l) => l.team_id)), new Map(league.teams.map((x) => [x.id, x.short_name])));
  const played = (id: number) => (board.before ? playedBetween(league.matches, id, board.before, board.as_of).map((m) => resultLine(locale, id, m, name)) : []);
  const moved = movers(list, MOVERS_SHOWN, board.iterations).map((m) => ({ ...m, split: splitOf(board.moved.get(`${question.kind}:${m.team_id}`), m.change, board.before) }));
  const days = span(board);
  const leagueName = leagueInfo(league.key).name[locale];
  const crumbs = [{ name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, { name: text.title, path: questionPath(locale) }, { name: question.title[locale], path: questionPath(locale, question) }];
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, crumbs)) }} />
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-neutral-600">
        <Link href={`/${locale}`} className="hover:underline">{SEARCH_TEXT[locale].nav.home}</Link> <span aria-hidden="true">›</span>{" "}
        <Link href={questionPath(locale)} className="hover:underline">{text.title}</Link>
      </nav>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="flex items-center gap-2 font-bold uppercase text-accent"><span aria-hidden="true" className="size-2 rounded-sm bg-accent" />{text.layer}</span>
        <Link href={leaguePath(locale, league.key)} className="flex items-center gap-1.5 text-neutral-600 hover:underline">{crest({ crest: leagueInfo(league.key).emblem }, "sm", true)}{leagueName} {league.season}</Link>
      </p>
      <h1 className="mt-2 max-w-3xl text-3xl font-bold sm:text-4xl">{question.title[locale]}</h1>
      <p className="mt-4 max-w-3xl text-lg">{leadOf(locale, entry)}</p>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        {text.basis()} <LocalTime iso={board.as_of} locale={locale} />.{question.kind !== "title" && ` ${text.many}`}
      </p>

      {race && (
        <section aria-labelledby="dien-bien" className="mt-10 max-w-3xl">
          <h2 id="dien-bien" className="mb-3 text-xl font-bold">{text.chart}</h2>
          <RaceChart race={race} locale={locale} label={question.title[locale]} help={text.chartHelp} tableLabel={text.tableLabel} dateLabel={text.date} />
          {race.backfilled_until && <p className="mt-3 text-sm text-neutral-600">{text.backfilled(day(race.backfilled_until))}</p>}
        </section>
      )}

      {moved.length > 0 && (
        <section aria-labelledby="vi-sao" className="mt-10 max-w-3xl">
          <h2 id="vi-sao" className="mb-3 text-xl font-bold">{text.moversIn(days)}</h2>
          <ul className="space-y-2">
            {moved.map((m) => {
              const club = team(m.team_id);
              const results = played(m.team_id);
              return club && (
                <li key={m.team_id} className="rounded-xl border border-neutral-200 bg-white p-3">
                  <p className="flex flex-wrap items-center gap-2">
                    {crest(club, "md")}
                    <Link href={teamPath(locale, club.slug)} className="font-semibold hover:underline">{club.short_name}</Link>
                    <span className="font-bold tabular-nums">{percent(m.p)}</span>
                    <span className="text-sm text-neutral-600 tabular-nums">{text.from(percent(m.p - m.change))}</span>
                    <Change change={m.change} locale={locale} days={days} />
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">{text.why}: {results.length > 0 ? results.join(", ") : text.none}.</p>
                  {m.split && <p className="mt-1 text-sm">{text.split(signedPoints(m.split.own / 100), signedPoints(m.split.others / 100))}</p>}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-sm text-neutral-600">{moved.some((m) => m.split) ? text.splitNote : text.whyNote}</p>
        </section>
      )}

      <section aria-labelledby="moi-doi" className="mt-10 max-w-3xl">
        <h2 id="moi-doi" className="mb-3 text-xl font-bold">{text.table}</h2>
        <table className="w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="border-b border-neutral-300 text-sm text-neutral-600">
              <th scope="col" className="py-2 pr-2 font-semibold">{text.cols.team}</th>
              <th scope="col" className="w-24 px-2 py-2 text-right font-semibold">{text.cols.p}</th>
              {board.before && <th scope="col" className="w-16 px-2 py-2 text-right font-semibold">{text.days(days)}</th>}
              {board.before && <th scope="col" className="hidden py-2 pl-2 font-semibold sm:table-cell">{text.cols.played}</th>}
            </tr>
          </thead>
          <tbody>
            {list.map((l) => {
              const club = team(l.team_id);
              return club && (
                <tr key={l.team_id} className="border-b border-neutral-200">
                  <th scope="row" className="py-2 pr-2 font-semibold">
                    <Link href={teamPath(locale, club.slug)} className="inline-flex min-h-8 items-center gap-2 hover:underline">{crest(club, "sm")}{club.short_name}</Link>
                  </th>
                  <td className="px-2 py-2 text-right">
                    <span className={l.p >= 0.1 ? "font-bold" : l.p === 0 ? "text-neutral-400" : ""}>{l.p === 0 ? "–" : percent(l.p)}</span>
                    <span aria-hidden="true" className="mt-1 block h-1 rounded bg-neutral-100"><span className="ml-auto block h-1 rounded bg-accent" style={{ width: `${Math.round(l.p * 100)}%` }} /></span>
                  </td>
                  {board.before && <td className="px-2 py-2 text-right text-sm text-neutral-600">{l.change === null || Math.round(l.change * 100) === 0 ? "–" : signedPoints(l.change)}</td>}
                  {board.before && <td className="hidden py-2 pl-2 text-sm text-neutral-600 sm:table-cell">{played(l.team_id).join(", ") || "–"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <nav aria-label={text.others} className="mt-10 flex max-w-3xl flex-wrap gap-2">
        {entries.filter((e) => e.league.key === league.key && e.question.id !== question.id).map((e) => (
          <Link key={e.question.id} href={questionPath(locale, e.question)} className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-4 font-semibold hover:border-neutral-900">{text.kinds[e.question.kind]}</Link>
        ))}
        <Link href={leaguePath(locale, league.key)} className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-4 font-semibold hover:border-neutral-900">{text.league(leagueName)}</Link>
      </nav>
      <p className="mt-6 max-w-3xl text-sm text-neutral-600">
        <Link href={methodPath(locale)} className="underline">{text.method}</Link> · <Link href={scoreboardPath(locale)} className="underline">{text.record}</Link> · <Link href={`${questionPath(locale)}#tin-duoc`} className="underline">{BACKTEST_TEXT[locale].title}</Link> · <Link href={questionPath(locale)} className="underline">{text.all}</Link>
      </p>
      <p lang="en" className="mt-2 text-xs text-neutral-600">{league.attribution}</p>
    </>
  );
}
