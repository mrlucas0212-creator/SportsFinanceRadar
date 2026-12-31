import { pageMeta, social } from "@/lib/social";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Crumbs } from "@/components/Crumbs";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { FedCard, FedSection } from "@/components/FedMeeting";
import { NewsGrid } from "@/components/News";
import { getArticlePage } from "@/lib/articles";
import { RateGap } from "@/components/RateGap";
import { InflationCard, InflationSection } from "@/components/InflationQuestion";
import { ThresholdCard, ThresholdSection } from "@/components/Threshold";
import { FED_INDICATOR } from "@/lib/fed-view";
import { GAPS } from "@/lib/rate-gap";
import { INFLATION_INDICATOR } from "@/lib/inflation-question";
import { THRESHOLD_INDICATORS } from "@/lib/threshold-view";
import { LineChart } from "@/components/LineChart";
import { datasetLd } from "@/lib/schema";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { jsonLd } from "@/lib/text";
import { t, type Locale } from "@/lib/i18n";
import {
  financeAlternates, financePath, formatPeriod, formatValue, linePath, MAX_GAP_DAYS, pointYearAgo, withUnit, type Indicator,
} from "@/lib/indicator-view";
import { LocalTime, ZoneNote } from "@/components/LocalTime";
import { NextInflation } from "@/components/NextInflation";
import { earlierPoints, indicatorContext } from "@/lib/indicator-stats";
import { isFollower, releaseText, upcomingReleases } from "@/lib/release-calendar";
import { getIndicators, type IndicatorData } from "@/lib/indicators";

const nameOf = (i: Indicator, locale: Locale) => (locale === "vi" ? i.name_vi : i.name_en);
const describe = (i: Indicator, locale: Locale) => (locale === "vi" ? i.description_vi : i.description_en);

function change(from: number, to: number, i: Indicator, locale: Locale) {
  const text = t(locale).finance;
  // Trừ hai số đã làm tròn để khớp với những gì người đọc thấy trên trang.
  const delta = Number(to.toFixed(i.decimals)) - Number(from.toFixed(i.decimals));
  const shown = formatValue(Math.abs(delta), i.decimals, locale);
  if (Number(Math.abs(delta).toFixed(i.decimals)) === 0) return text.unchanged;
  return `${delta > 0 ? "▲ +" : "▼ −"}${shown} ${i.unit === "%" ? text.points : i.unit}`;
}

function Notice({ mode, locale }: { mode: IndicatorData["mode"]; locale: Locale }) {
  if (mode === "live") return null;
  return <p className="mb-6 bg-amber-100 px-3 py-2 text-sm">{t(locale).finance[mode]}</p>;
}

/** Hình dáng biến động, không có trục: số chính xác nằm ở chữ bên trên và ở trang chỉ số. */
function Sparkline({ points, indicator }: Pick<IndicatorData, "points" | "indicator">) {
  const values = points.map((p) => p.value);
  const { x, y, d } = linePath(points, indicator.frequency, Math.min(...values), Math.max(...values));
  const last = points.length - 1;
  return (
    <div aria-hidden className="relative my-4 mr-1.5 h-14">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <path d={d} fill="none" stroke="var(--c-data)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute size-2 -translate-1/2 rounded-full bg-data" style={{ left: `${x(last)}%`, top: `${y(values[last]!)}%` }} />
    </div>
  );
}

function IndicatorCards({ items, locale, extra }: { items: IndicatorData[]; locale: Locale; extra?: ReactNode }) {
  const text = t(locale).finance;
  const notices = new Set(items.flatMap(({ indicator: i, derived }) => (derived?.sources ?? [i.source]).flatMap((s) => s.attribution ?? [])));
  return (
    <>
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ indicator: i, points }) => {
        const last = points.at(-1)!;
        return (
          <li key={i.slug_vi} className="lift relative rounded-2xl border border-neutral-200 bg-white p-4 shadow-card">
            <h2 className="font-sans font-semibold">
              <Link href={financePath(locale, i)} className="after:absolute after:inset-0 after:rounded-2xl">
                {nameOf(i, locale)}
              </Link>
            </h2>
            <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{withUnit(last.value, i, locale)}</p>
            <p className="mt-1 text-sm text-neutral-700">
              {change(points.at(-2)!.value, last.value, i, locale)} {text.since} {formatPeriod(points.at(-2)!.period, i.frequency, locale)}
            </p>
            <Sparkline points={points} indicator={i} />
            <p className="mt-2 text-sm text-neutral-600">
              {formatPeriod(points[0]!.period, i.frequency, locale)} – {formatPeriod(last.period, i.frequency, locale)} · {i.source.name}
            </p>
          </li>
        );
      })}
      {extra}
    </ul>
    {/* Fed New York bắt buộc có câu này ở mọi nơi hiện số của họ, nên nó đi liền với thẻ. */}
    <div className="mt-8 space-y-1 text-sm text-neutral-600">
      {items.length > 0 && <p>{text.disclaimer}</p>}
      {[...notices].map((n) => (
        <p key={n} lang="en">
          {n}
        </p>
      ))}
    </div>
    </>
  );
}

/** Khối trên trang chủ; chưa có chỉ số nào thì không chiếm chỗ. */
export async function HomeIndicators({ locale }: { locale: Locale }) {
  const items = await getIndicators();
  if (!items[0]) return null;
  return (
    <section aria-labelledby="chi-so" className="mt-10 mb-6">
      <h2 id="chi-so" className="mb-4 text-xl font-bold">
        <Link href={financePath(locale)} className="hover:underline">
          {t(locale).finance.title}
        </Link>
      </h2>
      <Notice mode={items[0].mode} locale={locale} />
      <IndicatorCards items={items.slice(0, 3)} locale={locale} />
    </section>
  );
}

export async function indicatorSlugs(locale: Locale) {
  return (await getIndicators()).map(({ indicator: i }) => ({ locale, slug: locale === "vi" ? i.slug_vi : i.slug_en }));
}

async function find(locale: Locale, slug: string) {
  return (await getIndicators()).find(({ indicator: i }) => slug === (locale === "vi" ? i.slug_vi : i.slug_en)) ?? notFound();
}

export function financeMetadata(locale: Locale): Metadata {
  const text = t(locale).finance;
  return pageMeta(locale, text.metaTitle, text.intro, financeAlternates(locale));
}

export async function indicatorMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { indicator: i } = await find(locale, slug);
  const text = t(locale).finance;
  const page = { title: text.seriesTitle(nameOf(i, locale)), description: describe(i, locale), path: financePath(locale, i) };
  return { title: page.title, description: page.description, alternates: financeAlternates(locale, i), ...social(locale, page, { indicator: i.slug_en }) };
}

/** Bài nhận định tài chính mới nhất; chưa có bài thì không hiện gì. */
async function FinanceNews({ locale }: { locale: Locale }) {
  const articles = await getArticlePage(locale, 1, { filter: "finance" }, 3);
  if (articles.length === 0) return null;
  return (
    <section aria-labelledby="nhan-dinh" className="mt-10">
      <h2 id="nhan-dinh" className="mb-4 text-xl font-bold">{t(locale).finance.articles}</h2>
      <NewsGrid items={articles} locale={locale} />
    </section>
  );
}

export async function FinanceList({ locale }: { locale: Locale }) {
  const text = t(locale).finance;
  const items = await getIndicators();
  return (
    <>
      <Crumbs locale={locale} trail={[{ name: text.title, path: financePath(locale) }]} />
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-2 mb-8 text-neutral-700">{text.intro}</p>
      {items.length === 0 && <p className="py-12 text-neutral-600">{text.empty}</p>}
      {items[0] && <Notice mode={items[0].mode} locale={locale} />}
      <IndicatorCards items={items} locale={locale} extra={items.length > 0 && <>{THRESHOLD_INDICATORS.map((i) => <li key={i.slug_en} className="empty:hidden sm:col-span-2"><ThresholdCard indicator={i} locale={locale} /></li>)}<li className="empty:hidden sm:col-span-2 lg:col-span-3"><FedCard locale={locale} /></li><li className="empty:hidden sm:col-span-2 lg:col-span-3"><InflationCard locale={locale} /></li></>} />
      <FinanceNews locale={locale} />
    </>
  );
}

export async function IndicatorView({ locale, slug }: { locale: Locale; slug: string }) {
  const { indicator: i, points, fetched_at, mode, derived, level } = await find(locale, slug);
  const text = t(locale).finance;
  const last = points.at(-1)!;
  const before = points.at(-2)!;
  const yearAgo = pointYearAgo(points, MAX_GAP_DAYS[i.frequency]);
  const hasGap = points.some((p, k) => k > 0 && Date.parse(p.period) - Date.parse(points[k - 1]!.period) > MAX_GAP_DAYS[i.frequency] * 86_400_000);
  const context = indicatorContext(points, i, locale);
  const releases = upcomingReleases(i.slug_en, new Date());
  const release = releaseText(locale);
  const compare = [before, ...earlierPoints(points, i, MAX_GAP_DAYS[i.frequency]), ...(yearAgo ? [yearAgo] : [])].filter((p, k, all) => all.findIndex((x) => x.period === p.period) === k);
  const facts: [string, string][] = compare.map((p) => [
    `${text.since} ${formatPeriod(p.period, i.frequency, locale)}`,
    change(p.value, last.value, i, locale),
  ]);
  // Số mẫu và số chụp sẵn không được khai là bộ dữ liệu: chỉ khai khi số đến từ cơ sở dữ liệu.
  const ld = mode === "live" ? datasetLd({ name: SITE_NAME, url: SITE_URL }, {
    name: nameOf(i, locale), description: describe(i, locale), path: financePath(locale, i), sources: (derived?.sources ?? [i.source]).map((s) => ({ name: s.name, url: s.terms_url })),
    first: points[0]!.period, last: last.period, updated: fetched_at, unit: i.unit,
  }) : null;
  return (
    <article className="mx-auto max-w-3xl">
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />}
      <Crumbs locale={locale} trail={[{ name: text.title, path: financePath(locale) }, { name: nameOf(i, locale), path: financePath(locale, i) }]} />
      <Notice mode={mode} locale={locale} />
      <h1 className="mt-2 text-3xl leading-tight font-bold sm:text-4xl">{nameOf(i, locale)}</h1>
      <p className="mt-3 text-lg text-neutral-700">{describe(i, locale)}</p>
      <div className="mt-8 flex flex-wrap items-end gap-x-10 gap-y-4">
        <p>
          <span className="block text-5xl font-bold">{withUnit(last.value, i, locale)}</span>
          <span className="mt-1 block text-neutral-600">{formatPeriod(last.period, i.frequency, locale)}</span>
        </p>
        {facts.map(([name, value]) => (
          <p key={name}>
            <span className="block text-xl font-semibold">{value}</span>
            <span className="mt-1 block text-neutral-600">{name}</span>
          </p>
        ))}
      </div>
      <div className="mt-8">
        <LineChart points={points} indicator={{ unit: i.unit, decimals: i.decimals, frequency: i.frequency }} locale={locale} label={nameOf(i, locale)} help={text.chartHelp} />
        {hasGap && <p className="mt-2 text-sm text-neutral-600">{text.gap}</p>}
      </div>
      <ThresholdSection data={{ indicator: i, points }} locale={locale} />
      {(i.slug_en === "eur-usd" || GAPS.some((g) => g.indicator.slug_en === i.slug_en)) && <RateGap locale={locale} here={i.slug_en} />}
      {i.slug_en === FED_INDICATOR.slug_en && <FedSection locale={locale} />}
      {i.slug_en === INFLATION_INDICATOR.slug_en && <InflationSection locale={locale} />}
      {level && <NextInflation level={level} locale={locale} />}
      {releases.length > 0 && (
        <section aria-labelledby="lich-cong-bo" className="mt-8">
          <h2 id="lich-cong-bo" className="text-xl font-bold">
            {release.title}
          </h2>
          <ul className="mt-2">
            {releases.map((r) => (
              <li key={r.at} className="flex flex-wrap justify-between gap-x-6 border-b border-neutral-200 py-2">
                <span>{release.line(formatPeriod(`${r.reference}-01`, "monthly", locale))}</span>
                <span className="font-semibold">
                  <LocalTime iso={r.at} locale={locale} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-neutral-600">
            {isFollower(i.slug_en) && `${release.derived} `}
            {release.note(releases[0]!.source.name)}{" "}
            <a href={releases[0]!.source.url} rel="noreferrer" className="underline">{release.schedule}</a>. <ZoneNote locale={locale} />
          </p>
        </section>
      )}
      {context && (
        <section aria-labelledby="boi-canh" className="mt-8">
          <h2 id="boi-canh" className="text-xl font-bold">
            {context.title}
          </h2>
          {context.sentences.map((s) => (
            <p key={s} className="mt-2">
              {s}
            </p>
          ))}
          <p className="mt-2 text-sm text-neutral-600">{context.note}</p>
        </section>
      )}
      <details className="mt-6">
        <summary className="cursor-pointer py-2 font-semibold">{text.table}</summary>
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-page">
              <tr>
                <th scope="col" className="py-2">{text.period}</th>
                <th scope="col" className="py-2 text-right">{text.value}</th>
              </tr>
            </thead>
            <tbody>
              {points.toReversed().map((p) => (
                <tr key={p.period} className="border-t border-neutral-200">
                  <td className="py-1.5">{formatPeriod(p.period, i.frequency, locale)}</td>
                  <td className="py-1.5 text-right">{withUnit(p.value, i, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <footer className="mt-8 space-y-2 border-t border-neutral-200 pt-4 text-sm text-neutral-600">
        <p>
          {text.source}:{" "}
          {(derived?.sources ?? [i.source]).map((s, k) => (
            <span key={s.name}>
              {k > 0 && "; "}
              {s.name} (<a href={s.terms_url} className="underline">{text.terms}</a>)
            </span>
          ))}
          . {text.fetched}{" "}
          <time dateTime={fetched_at}>
            {new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(new Date(fetched_at))} UTC
          </time>
          .
        </p>
        {i.transform === "yoy" && <p>{text.computed}</p>}
        {derived && <p>{text.derived}</p>}
        {(derived?.sources ?? [i.source]).flatMap((s) => s.attribution ?? []).map((a) => (
          <p key={a} lang="en">{a}</p>
        ))}
        <p>{text.disclaimer}</p>
      </footer>
    </article>
  );
}
