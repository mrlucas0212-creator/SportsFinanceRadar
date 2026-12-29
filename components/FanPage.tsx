import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { FanChartTool } from "@/components/FanChart";
import { fanLeagues } from "@/lib/fan-day";
import { getChampionsLeague, getLeagues } from "@/lib/football";
import { fanAlternates, fanText } from "@/lib/fan-text";
import type { Locale } from "@/lib/i18n";

export function fanMetadata(locale: Locale): Metadata {
  const { title, intro } = fanText(locale);
  return pageMeta(locale, title, intro, fanAlternates(locale));
}

export async function FanPage({ locale }: { locale: Locale }) {
  const text = fanText(locale);
  const now = new Date();
  // Chỉ lịch đá đi xuống trình duyệt; ngày sinh thì không đi lên.
  const [domestic, cup] = await Promise.all([getLeagues(), getChampionsLeague()]);
  const leagues = fanLeagues(domestic, locale, now.getTime(), cup);
  return (
    <>
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 mb-8 max-w-2xl text-lg">{text.intro}</p>
      <FanChartTool locale={locale} lastYear={now.getFullYear()} leagues={leagues} />
      <p className="mt-12 text-sm text-neutral-600">
        {text.disclaimer} {text.source}
      </p>
    </>
  );
}
