import { pageMeta } from "@/lib/social";
import type { Metadata } from "next";
import { FanChartTool } from "@/components/FanChart";
import { fanAlternates, fanText } from "@/lib/fan-text";
import type { Locale } from "@/lib/i18n";

export function fanMetadata(locale: Locale): Metadata {
  const { title, intro } = fanText(locale);
  return pageMeta(locale, title, intro, fanAlternates(locale));
}

export function FanPage({ locale }: { locale: Locale }) {
  const text = fanText(locale);
  return (
    <>
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3 mb-8 max-w-2xl text-lg">{text.intro}</p>
      <FanChartTool locale={locale} lastYear={new Date().getFullYear()} />
      <p className="mt-12 text-sm text-neutral-600">
        {text.disclaimer} {text.source}
      </p>
    </>
  );
}
