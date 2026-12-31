"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "@/components/Link";
import { SportIcon } from "@/components/SportField";
import { useNow } from "@/components/useNow";
import type { Locale } from "@/lib/i18n";
import { SPORT_TEXT } from "@/lib/sport-text";
import { columnNames, GAMES_TTL, hit, inWindow, lead, mark, sportInfo, tint, winner, type Game, type LeagueTag, type SportKey } from "@/lib/sports";

const ZONE = "Asia/Ho_Chi_Minh", never = () => () => {};
const useZone = () => useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || ZONE, () => ZONE);
type Filter = "all" | "live" | "next" | "done";
const FIRST = 12;

/** Hình khiên tự vẽ: màu suy từ tên đội, chỉ để phân biệt bằng mắt. */
export function Shield({ team, size = 40 }: { team: readonly [string, string | null]; size?: number }) {
  const text = mark(team);
  return (
    <svg aria-hidden="true" width={size} height={size * 1.1} viewBox="0 0 40 44" className="sp-shield shrink-0" style={{ "--tint": tint(team[0]) } as CSSProperties}>
      <path d="M20 1.5 37 6v17c0 10-7.5 16-17 19.5C10.5 39 3 33 3 23V6z" /><path className="sp-shine" d="M20 1.5 37 6v17c0 1.5-.2 3-.5 4.3L3.2 9.5 3 6z" />
      <text x="20" y="25" textAnchor="middle" fontSize={text.length > 3 ? 9.5 : 12}>{text}</text>
    </svg>
  );
}

/** Đường chênh lệch cộng dồn: trên vạch giữa là chủ nhà dẫn. */
export function LeadChart({ sport, game, label }: { sport: SportKey; game: Game; label: string }) {
  const pts = [0, ...lead(sport, game.p)], top = Math.max(1, ...pts.map(Math.abs)), W = 300, H = 88, x = (i: number) => (i / (pts.length - 1)) * W, y = (v: number) => H / 2 - (v / top) * (H / 2 - 8);
  const line = pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(""), id = `lead-${game.id}`;
  return (
    <svg viewBox={`-6 0 ${W + 12} ${H}`} role="img" aria-label={label} className="sp-lead w-full" preserveAspectRatio="none">
      <clipPath id={`${id}-u`}><rect x="-6" y="0" width={W + 12} height={H / 2} /></clipPath><clipPath id={`${id}-d`}><rect x="-6" y={H / 2} width={W + 12} height={H / 2} /></clipPath>
      <path clipPath={`url(#${id}-u)`} className="sp-area-home" d={`${line}L${W} ${H / 2}L0 ${H / 2}Z`} /><path clipPath={`url(#${id}-d)`} className="sp-area-away" d={`${line}L${W} ${H / 2}L0 ${H / 2}Z`} />
      <path className="sp-zero" d={`M-6 ${H / 2}H${W + 6}`} /><path className="sp-line" pathLength={1} d={line} />
      {pts.slice(1).map((v, i) => <circle key={i} cx={x(i + 1)} cy={y(v)} r="3.5" />)}
    </svg>
  );
}

const pct = (q: [number, number, number]) => { const h = Math.round(q[0] * 100), d = Math.round(q[1] * 100); return [h, d, 100 - h - d] as const; };

/** Thanh cơ hội thắng của hai đội, kèm phần hoà ở môn có hoà. */
export function ChanceBar({ q, locale, names }: { q: [number, number, number]; locale: Locale; names: [string, string] }) {
  const text = SPORT_TEXT[locale], [h, d, a] = pct(q);
  return (
    <span className="sp-chance" role="img" aria-label={`${text.radar}: ${names[0]} ${h}%, ${d ? `${text.draw} ${d}%, ` : ""}${names[1]} ${a}%`}>
      <b className="tabular-nums">{h}%</b>
      <span className="sp-bar"><i style={{ width: `${h}%` }} className="sp-home" />{d > 0 && <i style={{ width: `${d}%` }} className="sp-draw" />}<i style={{ width: `${a}%` }} className="sp-away" /></span>
      <b className="tabular-nums">{a}%</b>
    </span>
  );
}

function Card({ g, tag, locale, zone, showLeague }: { g: Game; tag: LeagueTag; locale: Locale; zone: string; showLeague: boolean }) {
  const text = SPORT_TEXT[locale], won = winner(g), date = new Date(g.at), day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, day: "numeric", month: "numeric" }).format(date), time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  const hue = sportInfo(tag.sport)!.hue, played = g.p.length > 1, called = hit(g), cols = columnNames(locale, tag.sport, g);
  const side = (i: 0 | 2) => {
    const team = i ? g.a : g.h, lost = won !== null && won !== i && won !== 1, cr = g.n?.cr?.[i ? 1 : 0], ov = g.n?.ov?.[i ? 1 : 0];
    return (
      <span className={`sp-side ${lost ? "sp-lost" : ""}`}>
        <Shield team={team} size={34} /><span className="sp-name">{team[0]}</span>
        <span className="sp-score tabular-nums">{cr ?? (g.s ? g.s[i ? 1 : 0] : "")}{ov && <small>{ov}</small>}{g.n?.pen && <small>({g.n.pen[i ? 1 : 0]})</small>}</span>
      </span>
    );
  };
  const body = (
    <>
      <span className="sp-top">
        {showLeague ? <span className="sp-tag"><SportIcon sport={tag.sport} size={16} />{tag.name}</span> : <span>{g.r && /^\d+$/.test(g.r) ? `${text.round} ${g.r}` : ""}</span>}
        <span className={g.st === "live" ? "sp-live" : ""}>{g.st === "live" && <i aria-hidden="true" className="pulse-dot" />}{g.st === "scheduled" ? <time dateTime={g.at} className="tabular-nums">{day} · {time}</time> : <>{text.status[g.st]}{g.n?.ot && ` ${g.st === "live" ? text.otNow : text.ot}`}{(g.n?.pen || g.n?.so) && `, ${text.pen}`}{g.st === "finished" && <time dateTime={g.at} className="tabular-nums"> · {day}</time>}</>}</span>
      </span>
      {side(0)}{side(2)}
      {g.q && <span className="sp-radar"><span className="sp-radar-head"><span>{text.radar} <em>· {text.locked}</em></span>{called !== null && <strong data-hit={called}>{called ? `✓ ${text.right}` : `✕ ${text.wrong}`}</strong>}</span><ChanceBar q={g.q} locale={locale} names={[g.h[0], g.a[0]]} /></span>}
    </>
  );
  const style = { "--sp-d": hue[0], "--sp-l": hue[1] } as CSSProperties;
  if (!played) return <li className="sp-card" data-st={g.st} style={style}><div className="sp-body">{body}</div></li>;
  return (
    <li className="sp-card" data-st={g.st} style={style}>
      <details>
        <summary className="sp-body" aria-label={`${text.open}: ${g.h[0]} – ${g.a[0]}`}>{body}<span aria-hidden="true" className="sp-more" /></summary>
        <div className="sp-detail">
          <p className="sp-cap">{text.lead}<small>{text.leadNote(g.h[0])}</small></p>
          <LeadChart sport={tag.sport} game={g} label={`${text.lead}: ${lead(tag.sport, g.p).map((v, i) => `${cols[i]} ${v > 0 ? "+" : ""}${v}`).join(", ")}`} />
          <div className="overflow-x-auto"><table className="sp-periods tabular-nums"><caption className="sr-only">{text.periods}</caption>
            <thead><tr><th scope="col"><span className="sr-only">{text.team}</span></th>{cols.map((c, i) => <th scope="col" key={i}>{c}</th>)}<th scope="col">{text.total}</th></tr></thead>
            <tbody>{([0, 1] as const).map((k) => <tr key={k}><th scope="row">{mark(k ? g.a : g.h)}</th>{g.p.map((p, i) => <td key={i} data-win={p[k] > p[1 - k]!}>{p[k]}</td>)}<td><b>{g.s?.[k]}</b></td></tr>)}</tbody>
          </table></div>
        </div>
      </details>
    </li>
  );
}

/** Danh sách trận có bộ lọc. Trang dựng sẵn từ trước, nên mở trang là hỏi lại một lần, rồi mỗi phút khi có trận trong giờ và thẻ đang mở. */
export function SportBoard({ games: first, tags, locale, feed, start = "all", title }: { games: Game[]; tags: LeagueTag[]; locale: Locale; feed: string; start?: Filter; title: string }) {
  const text = SPORT_TEXT[locale], zone = useZone(), now = useNow();
  const [fresh, setFresh] = useState<Game[]>([]), [filter, setFilter] = useState<Filter>(start), [group, setGroup] = useState(""), [max, setMax] = useState(FIRST);
  const games = useMemo(() => { const m = new Map(first.map((g) => [g.id, g])); for (const g of fresh) m.set(g.id, g); return [...m.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id); }, [first, fresh]);
  const busy = now !== null && games.some((g) => inWindow(g, now));
  useEffect(() => {
    const stop = new AbortController();
    const ask = () => { if (document.visibilityState === "visible") fetch(`/ti-so-mon/${feed}`, { signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((x: { games?: Game[] } | null) => { if (x?.games) setFresh(x.games); }).catch(() => {}); };
    ask();
    const id = busy ? setInterval(ask, GAMES_TTL * 1000) : undefined;
    return () => { stop.abort(); clearInterval(id); };
  }, [feed, busy]);
  const tag = new Map(tags.map((t) => [t.slug, t])), many = new Set(tags.map((t) => t.sport)).size > 1;
  const inGroup = games.filter((g) => tag.has(g.l) && (!group || (many ? tag.get(g.l)!.sport === group : g.l === group)));
  const pick: Record<Filter, Game[]> = { all: inGroup, live: inGroup.filter((g) => g.st === "live"), next: inGroup.filter((g) => g.st === "scheduled" && (now === null || Date.parse(g.at) > now - 8 * 3_600_000)), done: inGroup.filter((g) => g.st === "finished").reverse() };
  const on: Filter = filter !== "all" && pick[filter].length === 0 && filter === "live" ? "all" : filter;
  // "Tất cả": đang đấu trước, rồi trận sắp tới gần nhất, rồi kết quả mới nhất.
  const list = on === "all" ? [...pick.live, ...pick.next, ...pick.done] : pick[on];
  const present = new Set(games.map((g) => (many ? tag.get(g.l)?.sport : g.l)));
  const groups = many ? [...new Set(tags.map((t) => t.sport))].filter((s) => present.has(s)).map((s) => ({ key: s as string, name: sportInfo(s)!.name[locale] as string, sport: s })) : tags.filter((t) => present.has(t.slug)).map((t) => ({ key: t.slug, name: t.name, sport: t.sport }));
  const choose = (f: Filter) => { setFilter(f); setMax(FIRST); };
  return (
    <section aria-labelledby="tran" className="mt-8">
      <h2 id="tran" className="text-2xl font-bold">{title}</h2>
      <div className="sp-chips mt-3">{(["all", "live", "next", "done"] as const).filter((f) => f !== "live" || pick.live.length > 0).map((f) => <button key={f} type="button" aria-pressed={on === f} onClick={() => choose(f)}>{f === "live" && <i aria-hidden="true" className="pulse-dot" />}{text[f]}<small className="tabular-nums">{f === "all" ? inGroup.length : pick[f].length}</small></button>)}</div>
      {groups.length > 1 && <div className="sp-chips sp-chips-2 mt-2"><button type="button" aria-pressed={!group} onClick={() => { setGroup(""); setMax(FIRST); }}>{many ? text.all : text.allLeagues}</button>{groups.map((g) => <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => { setGroup(g.key); setMax(FIRST); }}><SportIcon sport={g.sport} size={16} />{g.name}</button>)}</div>}
      {list.length === 0 ? <p className="mt-4 rounded-2xl border border-neutral-200 bg-white px-4 py-10 text-center text-neutral-600">{text.empty}</p>
        : <ul className="sp-grid mt-4">{list.slice(0, max).map((g) => <Card key={g.id} g={g} tag={tag.get(g.l)!} locale={locale} zone={zone} showLeague={tags.length > 1} />)}</ul>}
      {list.length > max && <button type="button" onClick={() => setMax(max + 24)} className="mt-3 min-h-12 w-full rounded-xl border border-neutral-200 bg-white font-semibold hover:text-accent">{text.more(Math.min(24, list.length - max))}</button>}
      <p className="mt-3 text-sm text-neutral-600">{text.fresh}</p>
      {tags.length > 1 && group && !many && <p className="mt-1"><Link href={tag.get(group)!.href} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">{tag.get(group)!.name} →</Link></p>}
    </section>
  );
}
