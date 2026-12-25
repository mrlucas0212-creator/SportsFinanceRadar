import type { Locale } from "@/lib/i18n";
import { matchText } from "@/lib/match-text";
import { percents, type Shares } from "@/lib/match-view";

const TONES = {
  model: ["bg-accent", "bg-neutral-400", "bg-neutral-900"],
  mystic: ["bg-amber-700", "bg-amber-200", "bg-amber-950"],
} as const;

/** Thanh ba phần: chủ nhà, hoà, khách. Số nằm ngoài thanh để phần hẹp vẫn đọc được. */
export function ProbabilityBar({ p, names, locale, tone = "model" }: { p: Shares; names: { home: string; away: string }; locale: Locale; tone?: keyof typeof TONES }) {
  const text = matchText(locale);
  const shares = percents([p.p_home, p.p_draw, p.p_away]);
  const labels = [names.home, text.draw, names.away];
  return (
    <div role="img" aria-label={text.barLabel(names, shares)}>
      <div className="flex justify-between gap-2 text-sm" aria-hidden>
        {labels.map((label, i) => (
          <span key={i} className={i === 1 ? "text-center" : i === 2 ? "text-right" : ""}>
            <span className="block text-neutral-600">{label}</span>
            <span className="text-lg font-bold tabular-nums">{shares[i]}%</span>
          </span>
        ))}
      </div>
      <div className="grow mt-1 flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden>
        {shares.map((share, i) => (
          <span key={i} className={TONES[tone][i]} style={{ width: `${share}%` }} />
        ))}
      </div>
    </div>
  );
}
