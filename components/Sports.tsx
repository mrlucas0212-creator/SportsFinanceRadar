import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import Link from "@/components/Link";
import { ChanceBar, Shield, SportBoard } from "@/components/SportBoard";
import { SportField, SportIcon } from "@/components/SportField";
import { CUP_NAME, CUP_PATH } from "@/lib/cup-view";
import { alternatesOf } from "@/lib/football-view";
import type { Locale } from "@/lib/i18n";
import { getKnowledge } from "@/lib/kb";
import { KB_TEXT, kbPath, sportReading } from "@/lib/kb-view";
import { LEAGUES, leaguePath } from "@/lib/leagues";
import { breadcrumbLd } from "@/lib/schema";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { pageMeta } from "@/lib/social";
import { SPORT_TEXT, seasonLabel } from "@/lib/sport-text";
import { pickSpotlight, sportBySlug, sportInfo, sportPath, SPORTS, type Game, type SportKey } from "@/lib/sports";
import { jsonLd } from "@/lib/text";
import { getGamesAround, getSportLeague, getSportLeagues, tagOf, type LeagueData, type LeagueRow } from "@/lib/sports-data";

const hueOf = (sport: SportKey) => { const [d, l] = sportInfo(sport)!.hue; return { "--sp-d": d, "--sp-l": l } as CSSProperties; };
const builtAt = () => Date.now();
const nameOf = (locale: Locale, l: LeagueRow) => (locale === "vi" ? l.name_vi : l.name_en);
const num = (locale: Locale, v: number, digits = 1) => new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
const percent = (locale: Locale, v: number) => `${num(locale, v * 100)}%`;

function Crumbs({ locale, trail }: { locale: Locale; trail: { name: string; path: string }[] }) {
  const all = [{ name: SPORT_TEXT[locale].home, path: `/${locale}` }, ...trail];
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-neutral-600"><ol className="flex flex-wrap items-center gap-x-2">{all.map((c, i) => <li key={c.path}>{i === all.length - 1 ? <span aria-current="page">{c.name}</span> : <><Link href={c.path} className="inline-flex min-h-11 items-center hover:text-accent">{c.name}</Link><span aria-hidden="true" className="ml-2">/</span></>}</li>)}</ol></nav>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, all) }) }} />
    </>
  );
}

function Hero({ sport, title, children, aside }: { sport: SportKey; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <header className="sp-hero" style={hueOf(sport)}>
      <SportField sport={sport} />
      <div className="sp-hero-in"><div><h1 className="text-3xl font-bold sm:text-5xl">{title}</h1>{children}</div>{aside}</div>
    </header>
  );
}

/** Trận tâm điểm: hai khiên lớn và cơ hội thắng. */
function Spotlight({ g, locale, league }: { g: Game; locale: Locale; league?: string }) {
  const text = SPORT_TEXT[locale];
  return (
    <div className="sp-spot">
      <p className="sp-spot-cap"><span>{text.spotlight}</span>{league && <span>{league}</span>}</p>
      <div className="sp-duel"><div><Shield team={g.h} size={64} /><p>{g.h[0]}</p></div><span aria-hidden="true" className="sp-vs" /><div><Shield team={g.a} size={64} /><p>{g.a[0]}</p></div></div>
      <ChanceBar q={g.q!} locale={locale} names={[g.h[0], g.a[0]]} />
      <p className="mt-2 text-xs">{text.radar} · {text.locked}{g.q![1] > 0.005 && ` · ${text.draw} ${Math.round(g.q![1] * 100)}%`}</p>
    </div>
  );
}
const upcoming = (games: Game[], now: number) => games.filter((g) => g.st === "scheduled" && Date.parse(g.at) > now);

function Foot({ locale }: { locale: Locale }) {
  const text = SPORT_TEXT[locale];
  return <p className="mt-10 text-sm text-neutral-600">{text.advice} {text.source}</p>;
}

/** Các giải của một môn, dạng thẻ. */
function LeagueCards({ leagues, locale }: { leagues: LeagueRow[]; locale: Locale }) {
  const text = SPORT_TEXT[locale];
  return <ul className="sp-leagues">{leagues.map((l) => <li key={l.id}><Link href={sportPath(locale, l.sport, l.slug)} className="lift" style={hueOf(l.sport)}><SportIcon sport={l.sport} /><span className="min-w-0 flex-1"><b>{nameOf(locale, l)}</b>{l.radar && <small>{text.withRadar}</small>}</span><span aria-hidden="true">→</span></Link></li>)}</ul>;
}
/** Luật và thể thức từ kho tri thức. Chưa có mục nào được đăng thì không hiện gì. */
async function Reading({ sport, league, leagues, locale }: { sport: SportKey; league: LeagueRow | null; leagues: LeagueRow[]; locale: Locale }) {
  const list = sportReading(await getKnowledge(locale), sportInfo(sport)!.name[locale], league && nameOf(locale, league), leagues.map((l) => nameOf(locale, l)));
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="luat" className="mt-10"><h2 id="luat" className="text-2xl font-bold">{KB_TEXT[locale].sport}</h2>
      <ul className="sp-leagues">{list.map((e) => <li key={e.slug}><Link href={kbPath(locale, e.slug)} className="lift h-full" style={hueOf(sport)}><span className="min-w-0 flex-1"><b>{e.title}</b><small>{KB_TEXT[locale].kind[e.kind]}</small></span><span aria-hidden="true">→</span></Link></li>)}</ul>
    </section>
  );
}
const TEN = (locale: Locale) => [{ key: "champions-league", name: CUP_NAME as string, href: CUP_PATH(locale) as string }, ...LEAGUES.map((l) => ({ key: l.key as string, name: l.name[locale] as string, href: leaguePath(locale, l.key) as string }))];
const Football = ({ locale }: { locale: Locale }) => (
  <section aria-labelledby="muoi-giai" className="mt-10"><h2 id="muoi-giai" className="text-2xl font-bold">{SPORT_TEXT[locale].football}</h2>
    <ul className="sp-leagues mt-3">{TEN(locale).map((l) => <li key={l.key}><Link href={l.href} className="lift" style={hueOf("football")}><SportIcon sport="football" /><span className="min-w-0 flex-1"><b>{l.name}</b></span><span aria-hidden="true">→</span></Link></li>)}</ul>
  </section>
);

export async function sportsMetadata(locale: Locale): Promise<Metadata> {
  const text = SPORT_TEXT[locale];
  return { ...pageMeta(locale, text.hubTitle, text.hubDesc, alternatesOf(locale, (l) => sportPath(l))), ...((await getSportLeagues()).length === 0 ? { robots: { index: false } } : {}) };
}
export async function SportsHub({ locale }: { locale: Locale }) {
  const leagues = await getSportLeagues(), text = SPORT_TEXT[locale], now = builtAt(), games = await getGamesAround(leagues, now);
  const sports = SPORTS.map((s) => ({ ...s, leagues: leagues.filter((l) => l.sport === s.key) })).filter((s) => s.leagues.length > 0);
  const sportOf = new Map(leagues.map((l) => [l.slug, l])), rank = new Map(leagues.map((l) => [l.slug, l.rank]));
  const spot = pickSpotlight(upcoming(games, now).map((g) => ({ ...g, strength: -(rank.get(g.l) ?? 99) / 20 })));
  return (
    <div className="sp-page">
      <Crumbs locale={locale} trail={[{ name: text.title, path: sportPath(locale) }]} />
      <Hero sport={spot ? sportOf.get(spot.l)!.sport : "football"} title={text.hubTitle} aside={spot && <Spotlight g={spot} locale={locale} league={nameOf(locale, sportOf.get(spot.l)!)} />}>
        <p className="mt-3 max-w-xl text-base sm:text-lg">{text.hubIntro(leagues.length + LEAGUES.length + 1, sports.length)}</p>
      </Hero>
      <ul className="sp-tiles">{sports.map((s) => <li key={s.key}><Link href={sportPath(locale, s.key)} className="lift" style={hueOf(s.key)}><SportField sport={s.key} /><b>{s.name[locale]}</b><small>{text.leagues(s.leagues.length + (s.key === "football" ? LEAGUES.length + 1 : 0))} · {text.games(games.filter((g) => sportOf.get(g.l)!.sport === s.key).length)}</small></Link></li>)}</ul>
      <Football locale={locale} />
      <SportBoard games={games.slice(0, 160)} tags={leagues.map((l) => tagOf(locale, l))} locale={locale} feed="tat-ca" title={text.board} />
      <Foot locale={locale} />
    </div>
  );
}

export const sportParams = async (locale: Locale) => [...new Set((await getSportLeagues()).map((l) => l.sport))].map((s) => sportInfo(s)!.slug[locale]);
export const sportLeagueParams = async (locale: Locale) => (await getSportLeagues()).map((l) => ({ sport: sportInfo(l.sport)!.slug[locale] as string, league: l.slug }));

export async function sportMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const s = sportBySlug(locale, slug);
  if (!s) return {};
  const text = SPORT_TEXT[locale], n = (await getSportLeagues()).filter((l) => l.sport === s.key).length;
  return pageMeta(locale, text.sportTitle(s.name[locale]), text.sportDesc(s.name[locale], n), alternatesOf(locale, (l) => sportPath(l, s.key)));
}
export async function SportPage({ locale, slug }: { locale: Locale; slug: string }) {
  const s = sportBySlug(locale, slug), leagues = (await getSportLeagues()).filter((l) => l.sport === s?.key), text = SPORT_TEXT[locale];
  if (!s || leagues.length === 0) notFound();
  const now = builtAt(), games = await getGamesAround(leagues, now, 48, 72, 300), rank = new Map(leagues.map((l) => [l.slug, l.rank]));
  const spot = pickSpotlight(upcoming(games, now).map((g) => ({ ...g, strength: -(rank.get(g.l) ?? 99) / 20 })));
  return (
    <div className="sp-page">
      <Crumbs locale={locale} trail={[{ name: text.title, path: sportPath(locale) }, { name: s.name[locale], path: sportPath(locale, s.key) }]} />
      <Hero sport={s.key} title={s.name[locale]} aside={spot && <Spotlight g={spot} locale={locale} league={nameOf(locale, leagues.find((l) => l.slug === spot.l)!)} />}><p className="mt-3 text-base sm:text-lg">{text.leagues(leagues.length)} · {text.games(games.length)}</p></Hero>
      {s.key === "football" && <Football locale={locale} />}
      {s.key === "football" && <h2 className="mt-8 text-2xl font-bold">{text.moreFootball}</h2>}
      <LeagueCards leagues={leagues} locale={locale} />
      <SportBoard games={games} tags={leagues.map((l) => tagOf(locale, l))} locale={locale} feed={`mon-${s.key}`} title={text.board} />
      <Reading sport={s.key} league={null} leagues={leagues} locale={locale} />
      <Foot locale={locale} />
    </div>
  );
}

const label = (locale: Locale, d: LeagueData) => seasonLabel(d.games.map((g) => g.at), d.league.season);
export async function sportLeagueMetadata(locale: Locale, slug: string, league: string): Promise<Metadata> {
  const d = await getSportLeague(league);
  if (!d || sportInfo(d.league.sport)!.slug[locale] !== slug) return {};
  const text = SPORT_TEXT[locale], name = nameOf(locale, d.league), season = label(locale, d);
  return pageMeta(locale, text.leagueTitle(name, season), text.leagueDesc(name, season), alternatesOf(locale, (l) => sportPath(l, d.league.sport, league)));
}

/** Năm trận gần nhất: chấm trên là thắng, giữa là hoà, dưới là thua, nên không phải phân biệt bằng màu. */
function Form({ form, locale }: { form: (1 | 0 | -1)[]; locale: Locale }) {
  const text = SPORT_TEXT[locale];
  return <svg role="img" aria-label={form.map((f) => (f > 0 ? text.win : f < 0 ? text.loss : text.draw)).join(", ")} width="58" height="22" viewBox="0 0 58 22" className="sp-form"><path d="M2 11h54" />{form.map((f, i) => <rect key={i} data-f={f} x={4 + i * 11} y={f > 0 ? 2 : f < 0 ? 12 : 8} width="7" height={f === 0 ? 6 : 8} rx="2" />)}</svg>;
}

function Standings({ d, locale }: { d: LeagueData; locale: Locale }) {
  const text = SPORT_TEXT[locale];
  return (
    <section aria-labelledby="bang" className="mt-10"><h2 id="bang" className="text-2xl font-bold">{text.standings}</h2>
      {d.standings.some((s) => s.own) && <p className="mt-1 text-sm text-neutral-600">{text.own}</p>}
      <div className={d.standings.length > 1 ? "sp-groups" : ""}>{d.standings.map((s, i) => {
        const has = (k: "d" | "pts" | "nrr") => s.rows.some((r) => r[k] !== null && r[k] !== undefined), diff = s.rows.some((r) => r.f !== null && r.a !== null), points = has("pts");
        return (
          <div key={i} className="mt-3 overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
            <table className="sp-table tabular-nums">{d.standings.length > 1 ? <caption>{s.name}</caption> : <caption className="sr-only">{text.standings}</caption>}
              <thead><tr><th scope="col">{text.pos}</th><th scope="col">{text.team}</th><th scope="col">{text.played}</th><th scope="col">{text.won}</th>{has("d") && <th scope="col">{text.drawn}</th>}<th scope="col">{text.lost}</th>{diff && <th scope="col" className="sp-wide">{text.diff}</th>}{has("nrr") && <th scope="col">NRR</th>}<th scope="col">{points ? text.points : text.rate}</th><th scope="col" className="sp-wide">{text.form}</th></tr></thead>
              <tbody>{s.rows.map((r) => { const team = d.teams.get(r.t) ?? ["?", null], gap = r.f !== null && r.a !== null ? r.f - r.a : null; return (
                <tr key={r.t}><td>{r.pos}</td><th scope="row"><span><Shield team={team} size={24} />{team[0]}</span></th><td>{r.p}</td><td>{r.w}</td>{has("d") && <td>{r.d ?? 0}</td>}<td>{r.l}</td>{diff && <td className="sp-wide">{gap === null ? "" : gap > 0 ? `+${gap}` : String(gap).replace("-", "−")}</td>}{has("nrr") && <td>{r.nrr === undefined ? "" : num(locale, r.nrr, 2)}</td>}
                  <td><b>{points ? r.pts : r.p > 0 ? percent(locale, r.w / r.p) : ""}</b></td><td className="sp-wide">{d.form.has(r.t) && <Form form={d.form.get(r.t)!} locale={locale} />}</td></tr>); })}</tbody>
            </table>
          </div>
        );
      })}</div>
    </section>
  );
}

const TOP = 12;
function PowerChart({ d, locale }: { d: LeagueData; locale: Locale }) {
  const text = SPORT_TEXT[locale], span = Math.max(...d.power.map((p) => Math.abs(p.v) + p.sd)), at = (v: number) => 50 + (v / span) * 48;
  const row = (p: LeagueData["power"][number], i: number) => {
    const team = d.teams.get(p.t)!;
    return (
      <li key={p.t} style={{ "--i": Math.min(i, 14) } as CSSProperties}><span className="sp-pos tabular-nums">{i + 1}</span><Shield team={team} size={26} /><span className="sp-name">{team[0]}</span>
        <span aria-hidden="true" className="sp-power-bar"><i data-up={p.v >= 0} style={{ left: `${Math.min(50, at(p.v))}%`, width: `${Math.abs(at(p.v) - 50)}%` }} /><u style={{ left: `${at(p.v - p.sd)}%`, width: `${at(p.v + p.sd) - at(p.v - p.sd)}%` }} /></span>
        <b className="tabular-nums">{Math.abs(p.v) < 0.05 ? "" : p.v > 0 ? "+" : "−"}{num(locale, Math.abs(p.v))}</b></li>
    );
  };
  return (
    <section aria-labelledby="suc-manh" className="sp-panel" style={hueOf(d.league.sport)}><h2 id="suc-manh" className="text-2xl font-bold">{text.power}</h2><p className="mt-1 text-sm text-neutral-600">{text.powerNote(text.unit[d.league.sport])}</p>
      <ol className="sp-power">{d.power.slice(0, TOP).map(row)}</ol>
      {d.power.length > TOP && <details><summary className="min-h-11 cursor-pointer py-2 font-semibold text-accent">{text.powerMore(d.power.length)}</summary><ol className="sp-power" start={TOP + 1}>{d.power.slice(TOP).map((p, i) => row(p, i + TOP))}</ol></details>}
    </section>
  );
}

/** Kết quả thử của Radar AI: hai thanh trên cùng một trục từ 0 tới 100%. */
function Trust({ d, locale }: { d: LeagueData; locale: Locale }) {
  const text = SPORT_TEXT[locale], r = d.league.radar;
  if (!r) return <section className="sp-panel"><h2 className="text-xl font-bold">{text.radar}</h2><p className="mt-2 text-neutral-700">{text.dataOnly}</p></section>;
  const bars = [[text.radar, r.test.hit, true], [locale === "vi" ? "Theo sân nhà" : "Home side", r.test.base_hit, false]] as const;
  return (
    <section aria-labelledby="tin-cay" className="sp-panel" style={hueOf(d.league.sport)}><h2 id="tin-cay" className="text-xl font-bold">{text.test}</h2>
      <div className="sp-trust" aria-hidden="true">{bars.map(([n, v, main]) => <div key={n}><span>{n}</span><span className="sp-trust-bar"><i data-main={main} style={{ width: `${v * 100}%` }} /></span><b className="tabular-nums">{percent(locale, v)}</b></div>)}</div>
      <p className="mt-3 text-sm text-neutral-700">{text.testText(percent(locale, r.test.hit), percent(locale, r.test.base_hit), r.test.games)}</p>
      <p className="mt-2 text-sm text-neutral-700">{r.record && r.record.n > 0 ? text.record(Math.round(r.record.hit), r.record.n) : text.noRecord}</p>
    </section>
  );
}

export async function SportLeaguePage({ locale, slug, league }: { locale: Locale; slug: string; league: string }) {
  const [d, all] = await Promise.all([getSportLeague(league), getSportLeagues()]), text = SPORT_TEXT[locale];
  if (!d || sportInfo(d.league.sport)!.slug[locale] !== slug) notFound();
  const sport = sportInfo(d.league.sport)!, name = nameOf(locale, d.league), now = builtAt(), power = new Map(d.power.map((p) => [p.t, p.v])), span = Math.max(1, ...d.power.map((p) => Math.abs(p.v)));
  const near = upcoming(d.games, now).map((g) => { const [h, a] = d.sides.get(g.id)!; return { ...g, strength: ((power.get(h) ?? 0) + (power.get(a) ?? 0)) / span }; }), spot = pickSpotlight(near), total = d.total.done + d.total.left, others = all.filter((l) => l.sport === d.league.sport && l.slug !== league);
  return (
    <div className="sp-page">
      <Crumbs locale={locale} trail={[{ name: text.title, path: sportPath(locale) }, { name: sport.name[locale], path: sportPath(locale, sport.key) }, { name, path: sportPath(locale, sport.key, league) }]} />
      <Hero sport={sport.key} title={name} aside={spot && <Spotlight g={spot} locale={locale} />}>
        <p className="mt-2 text-lg">{sport.name[locale]} · {text.season} {label(locale, d)}</p>
        {total > 0 && <div className="sp-progress"><p><span>{text.progress}</span><b className="tabular-nums">{d.total.done}/{total}</b></p><span aria-hidden="true"><i style={{ width: `${(d.total.done / total) * 100}%` }} /></span></div>}
      </Hero>
      <SportBoard games={d.games} tags={[tagOf(locale, d.league)]} locale={locale} feed={league} title={text.board} />
      <div className="sp-two">{d.power.length > 1 && <PowerChart d={d} locale={locale} />}<Trust d={d} locale={locale} /></div>
      {d.standings.length > 0 && <Standings d={d} locale={locale} />}
      <Reading sport={sport.key} league={d.league} leagues={all.filter((l) => l.sport === sport.key)} locale={locale} />
      {others.length > 0 && <section aria-labelledby="giai-khac" className="mt-10"><h2 id="giai-khac" className="text-2xl font-bold">{text.other}</h2><LeagueCards leagues={others} locale={locale} /></section>}
      <Foot locale={locale} />
    </div>
  );
}
