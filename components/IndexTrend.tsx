import type { TrendPoint } from "@/lib/index-trend";

type Series = { name: string; points: TrendPoint[] };

/**
 * Radar Index của hai đội theo thời gian. Hai chuỗi: chủ nhà nét liền màu nhấn, khách nét đứt màu đỏ (cùng quy ước với thanh xác suất),
 * tên đội ghi ngay cuối đường nên không cần chú giải và không phụ thuộc vào màu. Các câu chữ bên dưới biểu đồ là bản đọc bằng chữ.
 */
export function IndexTrend({ home, away, kickoff, labels, locale }: { home: Series; away: Series; kickoff: number | null; labels: { title: string; kickoff: string; point: (name: string, day: string, value: string) => string }; locale: "vi" | "en" }) {
  const all = [...home.points, ...away.points];
  if (home.points.length < 2 || away.points.length < 2) return null;
  const W = 640, H = 260, pad = { left: 46, right: 124, top: 22, bottom: 26 };
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  const lo = Math.min(...all.map((p) => p.rating)), hi = Math.max(...all.map((p) => p.rating));
  const step = hi - lo > 240 ? 100 : hi - lo > 100 ? 50 : 25;
  const y0 = Math.floor((lo - 5) / step) * step, y1 = Math.ceil((hi + 5) / step) * step;
  const x = (t: number) => pad.left + ((t - t0) / Math.max(1, t1 - t0)) * (W - pad.left - pad.right);
  const y = (r: number) => pad.top + (1 - (r - y0) / (y1 - y0)) * (H - pad.top - pad.bottom);
  const ticks = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step);
  const tag = locale === "vi" ? "vi-VN" : "en-GB";
  const day = (t: number) => new Date(t).toLocaleDateString(tag, { day: "numeric", month: "numeric", timeZone: "UTC" });
  const num = (r: number) => Math.round(r).toLocaleString(tag);
  const ends = [home, away].map((s) => y(s.points.at(-1)!.rating));
  // Hai nhãn cuối đường quá sát nhau thì đẩy ra cho đủ một dòng chữ.
  if (Math.abs(ends[0]! - ends[1]!) < 30) { const mid = (ends[0]! + ends[1]!) / 2, up = ends[0]! <= ends[1]! ? 0 : 1; ends[up] = mid - 15; ends[1 - up] = mid + 15; }
  const styles = [{ stroke: "var(--c-accent)", dash: undefined }, { stroke: "var(--c-alert)", dash: "6 4" }] as const;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={labels.title} className="mt-3 w-full max-w-2xl text-neutral-600">
      {ticks.map((r) => (
        <g key={r}>
          <line x1={pad.left} x2={W - pad.right} y1={y(r)} y2={y(r)} stroke="var(--c-200)" strokeWidth="1" />
          <text x={pad.left - 6} y={y(r) + 4} textAnchor="end" fontSize="12" fill="currentColor">{num(r)}</text>
        </g>
      ))}
      <text x={pad.left} y={H - 6} fontSize="12" fill="currentColor">{day(t0)}</text>
      <text x={W - pad.right} y={H - 6} textAnchor="end" fontSize="12" fill="currentColor">{day(t1)}</text>
      {kickoff !== null && kickoff > t0 && kickoff < t1 && (
        <g>
          <line x1={x(kickoff)} x2={x(kickoff)} y1={pad.top} y2={H - pad.bottom} stroke="var(--c-500)" strokeWidth="1" strokeDasharray="2 3" />
          <text x={x(kickoff) - 5} y={pad.top - 8} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--c-ink)">{labels.kickoff}</text>
        </g>
      )}
      {[home, away].map((s, i) => (
        <g key={s.name}>
          <polyline fill="none" stroke={styles[i]!.stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={styles[i]!.dash} points={s.points.map((p) => `${x(p.t)},${y(p.rating)}`).join(" ")} />
          {s.points.map((p) => (
            <circle key={p.t} cx={x(p.t)} cy={y(p.rating)} r="7" fill="transparent">
              <title>{labels.point(s.name, day(p.t), num(p.rating))}</title>
            </circle>
          ))}
          <circle cx={x(s.points.at(-1)!.t)} cy={y(s.points.at(-1)!.rating)} r="4.5" fill={styles[i]!.stroke} stroke="var(--c-surface)" strokeWidth="2" />
          <text x={W - pad.right + 10} y={ends[i]! - 2} fontSize="13" fontWeight="600" fill="var(--c-ink)">{s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name}</text>
          <text x={W - pad.right + 10} y={ends[i]! + 13} fontSize="12" fill="currentColor">{num(s.points.at(-1)!.rating)}</text>
        </g>
      ))}
    </svg>
  );
}
