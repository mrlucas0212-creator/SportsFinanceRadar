"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "@/components/Link";
import { crest } from "@/components/Crest";
import { Tabs, type RankZone } from "@/components/TableCharts";
import type { Result } from "@/lib/football-view";

/**
 * Các bảng nhiều dòng của trang giải. Next gửi kèm mỗi trang một bản chép lại của phần dựng ở máy chủ, nên bảng viết ở máy chủ nặng gấp hai lần rưỡi.
 * Bảng ở đây là phần giao diện: HTML vẫn có đủ chữ và số, còn bản chép lại chỉ gồm số liệu gọn trong tham số. Chữ do máy chủ chọn sẵn rồi đưa vào,
 * để tệp chữ hai thứ tiếng không phải tải xuống máy người đọc.
 */
export type ResultText = Record<Result, { short: string; long: string }>;
const RESULT_STYLE: Record<Result, string> = { win: "bg-green-700 text-white", draw: "bg-neutral-200 text-neutral-900", loss: "bg-red-700 text-white" };

export function ResultBadge({ result, text }: { result: Result; text: ResultText }) {
  const { short, long } = text[result];
  return (
    <span title={long} className={`inline-grid size-6 place-items-center rounded text-xs font-bold ${RESULT_STYLE[result]}`}>
      <span aria-hidden>{short}</span>
      <span className="sr-only">{long}</span>
    </span>
  );
}

export function ResultList({ form, text }: { form: Result[]; text: ResultText }) {
  return (
    <span className="flex gap-1">
      {form.map((r, i) => (
        <ResultBadge key={i} result={r} text={text} />
      ))}
    </span>
  );
}

/** Đội trong bảng: tên và đường dẫn trang đội. */
export type TeamLink = { name: string; href: string; crest?: string | null; code?: string | null };
/** Một dòng: đội, hạng, trận, thắng, hoà, thua, bàn thắng, bàn thua, điểm. */
export type StandingRow = readonly [team: number, rank: number, played: number, won: number, drawn: number, lost: number, gf: number, ga: number, points: number];
type StandingHead = { rank: string; team: string; played: string; won: string; drawn: string; lost: string; goals: string; diff: string; points: string; form: string };

/** Vạch màu đầu dòng; nghĩa của từng màu ghi thành chữ ngay dưới bảng. */
const ZONE_TONE: Record<RankZone["tone"], string> = { up: "bg-data", mid: "bg-neutral-500", down: "bg-red-700" };

/** Bảng xếp hạng: chung, sân nhà, sân khách. Cột phong độ chỉ có ở bảng chung. */
export function StandingsTabs({ label, labels, teams, tables, form, head, results, zones }: {
  label: string; labels: string[]; teams: Record<number, TeamLink>; tables: StandingRow[][]; form: Record<number, Result[]>; head: StandingHead; results: ResultText; zones: RankZone[];
}) {
  // Cột ẩn hiện theo bề ngang của chính thẻ (`@container` ở nơi gọi), không theo màn hình: ở máy tính thẻ này đứng cạnh thẻ lịch đấu.
  const wide = "hidden px-1.5 text-right @[40rem]:table-cell", goals = "hidden px-1.5 text-right whitespace-nowrap @[44rem]:table-cell";
  const toneOf = (rank: number) => { const z = zones.find((x) => rank >= x.from && rank <= x.to); return z ? ZONE_TONE[z.tone] : "bg-transparent"; };
  return (
    <>
    <Tabs label={label} labels={labels}>
      {tables.map((rows, at) => (
        <table key={at} className="mt-4 w-full text-[0.9375rem] tabular-nums sm:text-base">
          <thead className="border-b-2 border-neutral-900 text-left text-xs sm:text-sm">
            <tr>
              <th scope="col" className="py-2 pr-2">{head.rank}</th>
              <th scope="col" className="w-full py-2">{head.team}</th>
              <th scope="col" className="px-1.5 text-right sm:px-2">{head.played}</th>
              <th scope="col" className={wide}>{head.won}</th>
              <th scope="col" className={wide}>{head.drawn}</th>
              <th scope="col" className={wide}>{head.lost}</th>
              <th scope="col" className={goals}>{head.goals}</th>
              <th scope="col" className="px-1.5 text-right sm:px-2 sm:whitespace-nowrap">{head.diff}</th>
              <th scope="col" className="px-1.5 text-right sm:px-2">{head.points}</th>
              {at === 0 && <th scope="col" className="hidden pl-3 whitespace-nowrap @[31rem]:table-cell">{head.form}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(([id, rank, played, won, drawn, lost, gf, ga, points]) => (
              <tr key={id} className="border-b border-neutral-200">
                <td className="relative py-2 pr-1.5 pl-2.5"><span aria-hidden="true" className={`absolute inset-y-1.5 left-0 w-1 rounded-full ${at === 0 ? toneOf(rank) : "bg-transparent"}`} />{rank}</td>
                <th scope="row" className="text-left leading-tight font-semibold">
                  <Link href={teams[id]!.href} className="inline-flex items-center gap-2 py-2 hover:underline">{crest(teams[id]!, "sm")}{teams[id]!.name}</Link>
                </th>
                <td className="px-1.5 text-right sm:px-2">{played}</td>
                <td className={wide}>{won}</td>
                <td className={wide}>{drawn}</td>
                <td className={wide}>{lost}</td>
                <td className={goals}>{`${gf}–${ga}`}</td>
                <td className="px-1.5 text-right sm:px-2">{gf > ga ? `+${gf - ga}` : String(gf - ga).replace("-", "−")}</td>
                <td className="px-1.5 text-right sm:px-2 font-bold">{points}</td>
                {at === 0 && <td className="hidden pl-3 @[31rem]:table-cell"><ResultList form={form[id] ?? []} text={results} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </Tabs>
    {zones.length > 0 && (
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
        {zones.map((z) => <li key={z.label} className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-3.5 w-1 rounded-full ${ZONE_TONE[z.tone]}`} />{z.label}</li>)}
      </ul>
    )}
    </>
  );
}

/** Một ô xác suất: số và một vạch mảnh để nhìn lướt cũng so được. Dưới 1% thì ghi "<1%", bằng 0 thì để trống. */
function Chance({ p, tone }: { p: number; tone: string }) {
  const label = p === 0 ? "–" : p < 0.01 ? "<1%" : p > 0.99 && p < 1 ? ">99%" : `${Math.round(p * 100)}%`;
  return (
    <td className="px-1 py-2 text-right sm:px-2">
      <span className={p === 0 ? "text-neutral-400" : p >= 0.1 ? "font-bold" : ""}>{label}</span>
      <span className="mt-1 block h-1 rounded bg-neutral-100" aria-hidden>
        <span className={`ml-auto block h-1 rounded ${tone}`} style={{ width: `${Math.round(p * 100)}%` }} />
      </span>
    </td>
  );
}

export type OddsRow = TeamLink & { mean: string; title: number; top4: number; relegation: number };

export function SeasonOddsRows({ rows, head }: { rows: OddsRow[]; head: { team: string; expected: string; title: string; top4: string; relegation: string } }) {
  return (
    <table className="mt-4 w-full max-w-3xl tabular-nums">
      <thead className="border-b-2 border-neutral-900 text-left text-xs sm:text-sm">
        <tr>
          <th scope="col" className="w-full py-2">{head.team}</th>
          <th scope="col" className="hidden px-2 text-right whitespace-nowrap sm:table-cell">{head.expected}</th>
          <th scope="col" className="min-w-14 px-1 text-right whitespace-nowrap sm:min-w-16 sm:px-2">{head.title}</th>
          <th scope="col" className="min-w-14 px-1 text-right whitespace-nowrap sm:min-w-16 sm:px-2">{head.top4}</th>
          <th scope="col" className="min-w-14 px-1 text-right whitespace-nowrap sm:min-w-16 sm:px-2">{head.relegation}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.href} className="border-b border-neutral-200">
            <th scope="row" className="text-left leading-tight font-semibold">
              <Link href={r.href} className="inline-block py-2 hover:underline">{r.name}</Link>
            </th>
            <td className="hidden px-2 text-right sm:table-cell">{r.mean}</td>
            <Chance p={r.title} tone="bg-neutral-900" />
            <Chance p={r.top4} tone="bg-neutral-500" />
            <Chance p={r.relegation} tone="bg-red-700" />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type HeatRow = TeamLink & { /** Tên đầy đủ, cho câu hiện khi trỏ vào ô. */ full: string; span: string; ranks: number[] };

/** Phân bố thứ hạng cuối mùa. `cells[k]`: câu của ô hạng k + 1, chừa chỗ `{t}` cho tên đội và `{p}` cho xác suất. */
export function RankHeat({ rows, cells, heads, head }: { rows: HeatRow[]; cells: string[]; heads: string[]; head: { team: string; span: string } }) {
  return (
    <table className="heat min-w-[46rem] border-separate border-spacing-0.5 text-center text-xs tabular-nums">
      <thead>
        <tr>
          <th scope="col" className="sticky left-0 bg-page py-1 pr-2 text-left text-sm">{head.team}</th>
          <th scope="col" className="px-1 text-sm font-normal text-neutral-600">{head.span}</th>
          {heads.map((h, k) => (
            // Nhãn đầy đủ nằm ở aria-label: một span ẩn kiểu sr-only sẽ thoát khỏi khung cuộn và làm tràn trang.
            <th key={k} scope="col" aria-label={h} className="w-9 font-normal text-neutral-600">{k + 1}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.href}>
            <th scope="row" className="sticky left-0 bg-page py-1 pr-2 text-left text-sm font-semibold whitespace-nowrap">
              <Link href={r.href} className="hover:underline">{r.name}</Link>
            </th>
            <td className="px-1 text-sm whitespace-nowrap text-neutral-600">{r.span}</td>
            {r.ranks.map((p, k) => {
              const low = p < 0.01, title = cells[k]!.replace("{t}", r.full).replace("{p}", low ? "<1%" : `${Math.round(p * 100)}%`);
              // Một sắc độ, nhạt tới đậm theo xác suất (`.heat` trong globals.css); chữ đổi sang trắng khi nền đủ đậm.
              return low ? <td key={k} title={title} /> : (
                <td key={k} title={title} className={p >= 0.45 ? "text-white" : undefined} style={{ "--p": `${Math.round(100 * (0.08 + 0.92 * Math.min(1, p / 0.8)))}%` } as CSSProperties}>
                  {Math.round(p * 100)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type ScorerRow = TeamLink & { rank: number; team: TeamLink | null; goals: number; penalties: number; bar: string; played: number; per_match: string; share: string; last: string | null };
type ScorerHead = { player: string; goals: string; played: string; per_match: string; share: string; share_help: string; last: string | null; last_help: string };

/** Bảng ghi bàn. Thanh ngang cùng một thang (`top`); phần nhạt là phạt đền. Từ dòng `shown` trở đi nằm trong mục bấm để mở. */
export function ScorerTable({ rows, top, shown, head, more }: { rows: ScorerRow[]; top: number; shown: number; head: ScorerHead; more: string }) {
  const table = (list: ScorerRow[]): ReactNode => (
    <table className="w-full min-w-[34rem] border-collapse">
      <thead>
        <tr className="border-b-2 border-neutral-900 text-sm">
          <th scope="col" className="py-2 pr-3 text-left font-bold">#</th>
          <th scope="col" className="py-2 pr-3 text-left font-bold">{head.player}</th>
          <th scope="col" className="py-2 pr-3 text-left font-bold">{head.goals}</th>
          <th scope="col" className="py-2 pr-3 text-right font-bold">{head.played}</th>
          <th scope="col" className="py-2 pr-3 text-right font-bold">{head.per_match}</th>
          <th scope="col" className={`py-2 text-right font-bold ${head.last ? "pr-3" : ""}`}><abbr title={head.share_help} className="no-underline">{head.share}</abbr></th>
          {head.last && <th scope="col" className="py-2 text-right font-bold"><abbr title={head.last_help} className="no-underline">{head.last}</abbr></th>}
        </tr>
      </thead>
      <tbody>
        {list.map((l) => (
          <tr key={l.href} className="border-b border-neutral-200">
            <td className="py-2 pr-3 tabular-nums text-neutral-600">{l.rank}</td>
            <th scope="row" className="py-2 pr-3 text-left font-semibold">
              <Link href={l.href} className="hover:underline">{l.name}</Link>
              {l.team && (
                <span className="block text-sm font-normal text-neutral-600">
                  <Link href={l.team.href} className="hover:underline">{l.team.name}</Link>
                </span>
              )}
            </th>
            <td className="w-2/5 py-2 pr-3">
              <span className="flex items-center gap-2" title={l.bar}>
                <span className="w-6 shrink-0 text-right font-bold tabular-nums">{l.goals}</span>
                <span className="flex h-3 flex-1 gap-0.5" aria-hidden="true">
                  <span className="rounded-r-sm bg-neutral-900" style={{ width: `${((l.goals - l.penalties) / top) * 100}%` }} />
                  {l.penalties > 0 && <span className="rounded-r-sm bg-neutral-400" style={{ width: `${(l.penalties / top) * 100}%` }} />}
                </span>
                <span className="sr-only">{l.bar}</span>
              </span>
            </td>
            <td className="py-2 pr-3 text-right tabular-nums">{l.played}</td>
            <td className="py-2 pr-3 text-right tabular-nums">{l.per_match}</td>
            <td className={`py-2 text-right tabular-nums ${head.last ? "pr-3" : ""}`}>{l.share}</td>
            {head.last && <td className="py-2 text-right tabular-nums text-neutral-600">{l.last}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <>
      <div className="mt-3 overflow-x-auto">{table(rows.slice(0, shown))}</div>
      {rows.length > shown && (
        <details className="mt-2">
          <summary className="cursor-pointer py-2 font-semibold">{more}</summary>
          <div className="overflow-x-auto">{table(rows.slice(shown))}</div>
        </details>
      )}
    </>
  );
}
