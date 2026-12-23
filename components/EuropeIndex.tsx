import type { Metadata } from "next";
import { crest } from "@/components/Crest";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getChampionsLeague, getLeagues, getMatchModel, getSharedIndex } from "@/lib/football";
import { alternatesOf, leaguePath, teamPath, type Team } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { ESTIMATE_SD, INDEX_PATH, indexRows, leagueStrengths, scaleOf } from "@/lib/index-view";
import { leagueInfo, type LeagueKey } from "@/lib/leagues";
import { social } from "@/lib/social";

const TEXT = {
  vi: {
    layer: "Mô hình", title: "Lucas Index châu Âu",
    description: "Xếp hạng sức mạnh các câu lạc bộ của năm giải hàng đầu châu Âu và Champions League trên cùng một thang điểm, kèm dải bất định và sức mạnh trung bình từng giải.",
    intro: (teams: number) => `${teams} câu lạc bộ trên cùng một thang điểm. Lucas Index được tính chung một bảng cho năm giải quốc nội và Champions League: mỗi trận cúp giữa hai đội khác giải là một lần đo chênh lệch giữa hai giải đó.`,
    asOf: (d: string) => `Chụp đầu ngày ${d} (giờ UTC), gồm các trận đã xong trước đó.`,
    leagues: "Sức mạnh từng giải", leagueCols: { league: "Giải", teams: "Số đội", mean: "Trung bình", top: "Nửa trên", best: "Đội cao nhất" },
    cupOnly: "Đội chỉ dự Champions League",
    leaguesNote: "Trung bình Index của các đội đang đá giải đó mùa này. \"Nửa trên\" là trung bình của nửa số đội có Index cao hơn. Nhóm đội chỉ dự Champions League không phải một giải: đó là các nhà vô địch và đội đầu bảng của nhiều nước, nên không so với trung bình cả một giải được.",
    table: "Bảng xếp hạng", cols: { rank: "Hạng", team: "Đội", league: "Giải", index: "Index", range: "Khoảng 90%", change: (days: number) => `${days} ngày` },
    estimate: "ước lượng", estimateLong: "Ước lượng: đội có ít trận trong dữ liệu chung nên điểm kém chắc",
    rangeLabel: (low: number, high: number) => `từ ${low} tới ${high}`,
    reading: "Cách đọc: hai đội có dải chồng lên nhau nhiều thì mô hình chưa phân biệt được đội nào mạnh hơn. Vạch đậm là điểm Index, thanh xám là khoảng mà mô hình tin 90% rằng sức mạnh thật nằm trong đó.",
    method: (b: { matches: number; seasons: string; brier: number; baseline_brier: number }) =>
      `Cách tính này đã được kiểm lại trên ${b.matches} trận Champions League ${b.seasons}: điểm Brier ${b.brier.toFixed(3).replace(".", ",")} so với ${b.baseline_brier.toFixed(3).replace(".", ",")} của mốc tần suất (càng thấp càng tốt).`,
    limits: `Giới hạn: Index chỉ biết kết quả trận, không biết chấn thương hay chuyển nhượng. Đội ngoài năm giải chỉ có các trận Champions League nên điểm của họ kém chắc; đội có độ bất định từ ${ESTIMATE_SD} trở lên được ghi "ước lượng". Bảng chỉ gồm đội đang đá năm giải hoặc Champions League mùa này. Index ở đây khác Index trên trang từng giải, vốn chỉ tính trong giải đó.`,
    noChange: "–",
  },
  en: {
    layer: "Model", title: "Lucas Index: Europe",
    description: "A strength ranking of clubs from Europe's five big leagues and the Champions League on one scale, with uncertainty ranges and the average strength of each league.",
    intro: (teams: number) => `${teams} clubs on one scale. The Lucas Index is computed in a single table across the five domestic leagues and the Champions League: every cup match between clubs from different leagues is a measurement of the gap between those leagues.`,
    asOf: (d: string) => `Snapshot taken at the start of ${d} (UTC); it includes matches finished before then.`,
    leagues: "League strength", leagueCols: { league: "League", teams: "Clubs", mean: "Average", top: "Top half", best: "Highest club" },
    cupOnly: "Champions League-only clubs",
    leaguesNote: "The average Index of the clubs playing in that league this season. \"Top half\" is the average of the higher-rated half. The Champions League-only group is not a league: it is made of champions and leading clubs from many countries, so it cannot be compared with the average of a whole league.",
    table: "Ranking", cols: { rank: "Rank", team: "Club", league: "League", index: "Index", range: "90% range", change: (days: number) => `${days} days` },
    estimate: "estimate", estimateLong: "Estimate: the club has few matches in the shared data, so its rating is less certain",
    rangeLabel: (low: number, high: number) => `from ${low} to ${high}`,
    reading: "How to read it: when two clubs' ranges overlap a lot, the model cannot yet tell which is stronger. The dark tick is the Index; the grey bar is the range the model is 90% confident the true strength lies in.",
    method: (b: { matches: number; seasons: string; brier: number; baseline_brier: number }) =>
      `This method was backtested on ${b.matches} Champions League matches (${b.seasons}): a Brier score of ${b.brier.toFixed(3)} against ${b.baseline_brier.toFixed(3)} for the frequency baseline (lower is better).`,
    limits: `Limits: the Index only knows results, not injuries or transfers. Clubs outside the five leagues only have their Champions League matches, so their rating is less certain; clubs with an uncertainty of ${ESTIMATE_SD} or more are marked "estimate". The table only includes clubs playing in the five leagues or the Champions League this season. This Index differs from the one on each league page, which is computed within that league only.`,
    noChange: "–",
  },
} as const;

const formatDate = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "long", year: "numeric" }).format(new Date(iso));

async function load() {
  const [index, model, leagues, cup] = await Promise.all([getSharedIndex(), getMatchModel(), getLeagues(), getChampionsLeague()]);
  const tested = model?.backtest?.cup ?? null;
  // Chỉ hiện khi mô hình đã được kiểm trên trận cúp và đã có lần chụp.
  if (!index || !tested || index.rows.length === 0) return null;
  const league = new Map<number, LeagueKey>(leagues.flatMap((l) => l.teams.map((t) => [t.id, l.key] as const)));
  const teams = new Map<number, Team>([...(cup?.teams ?? []), ...leagues.flatMap((l) => l.teams)].map((t) => [t.id, t]));
  // Đội không còn trong dữ liệu trang (hiếm) thì bỏ khỏi bảng thay vì hiện dòng không tên.
  const rows = indexRows(index, (id) => league.get(id) ?? null).filter((r) => teams.has(r.team_id));
  return { index, tested, rows, teams };
}

export const hasEuropeIndex = async () => (await load()) !== null;

export async function indexMetadata(locale: Locale): Promise<Metadata> {
  if (!(await load())) notFound();
  const text = TEXT[locale];
  const page = { title: text.title, description: text.description, path: INDEX_PATH(locale) };
  return { title: page.title, description: page.description, alternates: alternatesOf(locale, INDEX_PATH), ...social(locale, page) };
}

export async function EuropeIndexView({ locale }: { locale: Locale }) {
  const data = await load();
  if (!data) notFound();
  const { index, tested, rows, teams } = data;
  const text = TEXT[locale];
  const at = scaleOf(rows);
  const strengths = leagueStrengths(rows);
  const days = index.before ? Math.round((Date.parse(index.as_of) - Date.parse(index.before.as_of)) / 86_400_000) : null;
  const leagueName = (key: string | null, short = false) => (key === null ? (short ? "UCL" : text.cupOnly) : leagueInfo(key as LeagueKey).name[locale]);
  const club = (id: number, short = false) => {
    const t = teams.get(id)!;
    const label = short ? t.short_name : t.name;
    const mark = <>{crest(t.code, "sm")}{label}</>;
    return rows.find((r) => r.team_id === id)?.league ? <Link href={teamPath(locale, t.slug)} className="inline-flex items-center gap-1.5 hover:underline">{mark}</Link> : <span className="inline-flex items-center gap-1.5">{mark}</span>;
  };
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
  return (
    <>
      <p className="text-sm font-bold uppercase text-neutral-600">{text.layer}</p>
      <h1 className="mt-1 text-4xl font-bold">{text.title}</h1>
      <p className="mt-3 max-w-3xl text-lg">{text.intro(rows.length)}</p>
      <p className="mt-2 max-w-3xl text-neutral-600">{text.asOf(formatDate(index.as_of, locale))}</p>

      <section aria-labelledby="suc-manh-giai" className="mt-10 max-w-3xl">
        <h2 id="suc-manh-giai" className="text-xl font-bold">{text.leagues}</h2>
        <table className="mt-3 w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="border-b border-neutral-300 text-sm text-neutral-600">
              <th scope="col" className="py-2 pr-2 font-semibold">{text.leagueCols.league}</th>
              <th scope="col" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">{text.leagueCols.teams}</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">{text.leagueCols.mean}</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">{text.leagueCols.top}</th>
              <th scope="col" className="py-2 pl-2 font-semibold">{text.leagueCols.best}</th>
            </tr>
          </thead>
          <tbody>
            {strengths.map((s) => (
              <tr key={s.league ?? "cup"} className={`border-b border-neutral-200 ${s.league === null ? "text-neutral-600" : ""}`}>
                <th scope="row" className="py-2 pr-2 font-semibold">
                  {s.league === null ? text.cupOnly : <Link href={leaguePath(locale, s.league as LeagueKey)} className="hover:underline">{leagueName(s.league)}</Link>}
                </th>
                <td className="hidden px-2 py-2 text-right sm:table-cell">{s.teams}</td>
                <td className="px-2 py-2 text-right font-bold">{s.mean}</td>
                <td className="px-2 py-2 text-right">{s.top_half}</td>
                <td className="py-2 pl-2">{club(s.best.team_id, true)} <span className="text-neutral-600">{Math.round(s.best.rating)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-neutral-600">{text.leaguesNote}</p>
      </section>

      <section aria-labelledby="bang-index" className="mt-12">
        <h2 id="bang-index" className="text-xl font-bold">{text.table}</h2>
        <p className="mt-2 max-w-3xl text-sm text-neutral-600">{text.reading}</p>
        <table className="mt-3 w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="border-b border-neutral-300 text-sm text-neutral-600">
              <th scope="col" className="w-10 py-2 pr-2 font-semibold">{text.cols.rank}</th>
              <th scope="col" className="py-2 pr-2 font-semibold">{text.cols.team}</th>
              <th scope="col" className="hidden px-2 py-2 font-semibold md:table-cell">{text.cols.league}</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">{text.cols.index}</th>
              {days !== null && <th scope="col" className="px-2 py-2 text-right font-semibold">{text.cols.change(days)}</th>}
              <th scope="col" className="py-2 pl-2 font-semibold sm:w-2/5">{text.cols.range}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, k) => (
              <tr key={r.team_id} className="border-b border-neutral-200">
                <td className="py-2 pr-2">{k + 1}</td>
                <th scope="row" className="py-2 pr-2 font-semibold">
                  <span className="sm:hidden">{club(r.team_id, true)}</span>
                  <span className="hidden sm:inline">{club(r.team_id)}</span>
                  <span className="block text-sm font-normal text-neutral-600 md:hidden">{leagueName(r.league, true)}</span>
                  {r.estimate && <abbr title={text.estimateLong} className="ml-0 block text-sm font-normal text-neutral-600 no-underline sm:ml-2 sm:inline">({text.estimate})</abbr>}
                </th>
                <td className="hidden px-2 py-2 text-neutral-600 md:table-cell">{leagueName(r.league, true)}</td>
                <td className="px-2 py-2 text-right font-bold">{Math.round(r.rating)}</td>
                {days !== null && <td className="px-2 py-2 text-right">{r.change === null ? text.noChange : signed(r.change)}</td>}
                <td className="py-2 pl-2">
                  <span className="whitespace-nowrap text-sm text-neutral-600">{r.low}–{r.high}</span>
                  {/* Dải bất định trên thang chung của cả bảng; con số đã có ngay bên cạnh nên hình này chỉ để so bằng mắt. */}
                  <svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" className="mt-1 hidden h-2 w-full sm:block">
                    <line x1="0" x2="100" y1="3" y2="3" stroke="var(--color-neutral-200)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    <line x1={at(r.low)} x2={at(r.high)} y1="3" y2="3" stroke="var(--color-neutral-500)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <line x1={at(r.rating)} x2={at(r.rating)} y1="0" y2="6" stroke="var(--color-neutral-900)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                  </svg>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer className="mt-12 max-w-3xl border-t border-neutral-200 pt-4 text-sm text-neutral-600">
        <p>{text.method(tested)}</p>
        <p className="mt-2">{text.limits}</p>
      </footer>
    </>
  );
}
