import Link from "@/components/Link";
import type { Locale } from "@/lib/i18n";
import { financePath } from "@/lib/indicator-view";
import { getIndicators } from "@/lib/indicators";
import { GAP_INDICATOR, GAP_TEXT, gapStory } from "@/lib/rate-gap";

/** Khối trên trang EUR/USD và trang chênh lệch lãi suất: số học và một phép đo đã làm, không phải dự báo nên không mang nhãn Radar AI. */
export async function RateGap({ locale, here }: { locale: Locale; here: string }) {
  const all = await getIndicators();
  const [us, euro, pair] = ["fed-funds-rate", "ecb-deposit-rate", "eur-usd"].map((slug) => all.find((x) => x.indicator.slug_en === slug));
  const story = us && euro && pair ? gapStory(us.points, euro.points, pair.points) : null;
  if (!us || !story) return null;
  const text = GAP_TEXT[locale], change = text.change(story);
  return (
    <section aria-labelledby="lai-suat-hai-ben" className="mt-8">
      <h2 id="lai-suat-hai-ben" className="text-xl font-bold">{text.title}</h2>
      <p className="mt-2">{text.now(story)}</p>
      {change && <p className="mt-2">{change}</p>}
      <p className="mt-2">{text.measured}</p>
      {here !== GAP_INDICATOR.slug_en && (
        <>
          <p className="mt-2"><Link href={financePath(locale, GAP_INDICATOR)} className="underline">{text.link}</Link></p>
          {/* Trang này không có câu ghi nguồn của Fed New York như trang chỉ số của họ, mà câu đó bắt buộc ở mọi nơi hiện số. */}
          {us.indicator.source.attribution && <p lang="en" className="mt-2 text-xs text-neutral-600">{us.indicator.source.attribution}</p>}
        </>
      )}
    </section>
  );
}
