import type { ReactNode } from "react";
import Link from "@/components/Link";
import type { Locale } from "@/lib/i18n";
import { financePath } from "@/lib/indicator-view";
import { getIndicators } from "@/lib/indicators";
import { GAP_TEXT, gapStory, GAPS } from "@/lib/rate-gap";

/** Khối trên trang EUR/USD (cả hai chênh lệch) và trên trang của từng chênh lệch: số học và phép đo đã làm, không phải dự báo nên không mang nhãn Radar AI. */
export async function RateGap({ locale, here }: { locale: Locale; here: string }) {
  const all = await getIndicators(), find = (slug: string) => all.find((x) => x.indicator.slug_en === slug), pair = find("eur-usd");
  const text = GAP_TEXT[locale], home = here === "eur-usd", notices = new Set<string>(), parts: ReactNode[] = [];
  for (const g of GAPS) {
    if (!home && here !== g.indicator.slug_en) continue;
    const us = find(g.us), euro = find(g.euro), story = us && euro && pair ? gapStory(us.points, euro.points, pair.points) : null, own = text[g.key];
    if (!us || !story) continue;
    const change = text.change(story);
    if (us.indicator.source.attribution) notices.add(us.indicator.source.attribution);
    parts.push(
      <div key={g.key} className="mt-4">
        {home && <h3 className="font-semibold">{own.title}</h3>}
        <p className="mt-2">{own.now(story)}</p>
        {change && <p className="mt-2">{change}</p>}
        <p className="mt-2">{own.measured}</p>
        {home && <p className="mt-2"><Link href={financePath(locale, g.indicator)} className="underline">{own.link}</Link></p>}
      </div>,
    );
  }
  if (parts.length === 0) return null;
  return (
    <section aria-labelledby="lai-suat-hai-ben" className="mt-8">
      <h2 id="lai-suat-hai-ben" className="text-xl font-bold">{text.title}</h2>
      {parts}
      {/* Trang EUR/USD không có câu ghi nguồn của phía Mỹ như trang chỉ số của họ, mà câu của Fed New York bắt buộc ở mọi nơi hiện số. */}
      {home && [...notices].map((n) => <p key={n} lang="en" className="mt-2 text-xs text-neutral-600">{n}</p>)}
    </section>
  );
}
