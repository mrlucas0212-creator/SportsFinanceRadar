import type { Bin } from "@/lib/scoreboard-view";

/**
 * Biểu đồ hiệu chuẩn: trục ngang là xác suất mô hình nói, trục dọc là tần suất thật. Điểm nằm trên đường chéo là nói đúng.
 * Một chuỗi duy nhất nên không cần chú giải; bảng ngay bên dưới là bản đọc bằng chữ của cùng số liệu.
 */
export function CalibrationChart({ bins, labels }: { bins: Bin[]; labels: { said: string; happened: string; perfect: string; point: (said: number, happened: number, count: number) => string } }) {
  const size = 280, pad = { left: 58, right: 22, top: 12, bottom: 40 };
  const w = size - pad.left - pad.right, h = size - pad.top - pad.bottom;
  const x = (p: number) => pad.left + p * w, y = (p: number) => pad.top + (1 - p) * h;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${labels.said} / ${labels.happened}`} className="mt-3 w-full max-w-xs text-neutral-600">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(0)} x2={x(1)} y1={y(t)} y2={y(t)} stroke="var(--c-200)" strokeWidth="1" />
          <text x={x(0) - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="currentColor">{Math.round(t * 100)}%</text>
          <text x={x(t)} y={y(0) + 15} textAnchor="middle" fontSize="11" fill="currentColor">{Math.round(t * 100)}%</text>
        </g>
      ))}
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--c-500)" strokeWidth="1.5" strokeDasharray="4 4" />
      <text x={x(0.98)} y={y(0.98) + 16} textAnchor="end" fontSize="11" fill="currentColor">{labels.perfect}</text>
      <polyline fill="none" stroke="var(--c-accent)" strokeWidth="2" strokeLinejoin="round" points={bins.map((b) => `${x(b.predicted)},${y(b.happened)}`).join(" ")} />
      {bins.map((b) => (
        <circle key={b.from} cx={x(b.predicted)} cy={y(b.happened)} r="5" fill="var(--c-accent)" stroke="var(--c-surface)" strokeWidth="2">
          <title>{labels.point(Math.round(b.predicted * 100), Math.round(b.happened * 100), b.count)}</title>
        </circle>
      ))}
      <text x={x(0.5)} y={size - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--c-ink)">{labels.said}</text>
      <text transform={`translate(12 ${y(0.5)}) rotate(-90)`} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--c-ink)">{labels.happened}</text>
    </svg>
  );
}
