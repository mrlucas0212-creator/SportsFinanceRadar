"use client";

import { useEffect, useRef, useState } from "react";
import { CARD, drawFanCard } from "@/components/FanCard";
import { FanDaySection } from "@/components/FanDay";
import type { FanLeague } from "@/lib/fan-day";
import { fanText } from "@/lib/fan-text";
import type { Locale } from "@/lib/i18n";
import { assertSolarDate, type SolarDate } from "@/packages/mystic/fallback/numerology";
import Link from "@/components/Link";
import { athletePath } from "@/lib/athlete-text";
import { ATHLETES, athleteSlug } from "@/packages/mystic/sports/athletes";
import { chartYear, fanChart, type FanChart, type FanMatch } from "@/packages/mystic/sports/fan-chart";

const FIRST_YEAR = 1920;

/** Không dùng <form>: ngày sinh không được lọt vào địa chỉ trang hay rời khỏi máy người xem. */
export function FanChartTool({ locale, lastYear, leagues }: { locale: Locale; lastYear: number; leagues: FanLeague[] }) {
  const text = fanText(locale);
  const [date, setDate] = useState({ day: "", month: "", year: "" });
  const [result, setResult] = useState<{ chart: FanChart; birth: SolarDate; now: number } | null>(null);
  const [invalid, setInvalid] = useState(false);

  const submit = () => {
    const birth = { day: Number(date.day), month: Number(date.month), year: Number(date.year) };
    try {
      assertSolarDate(birth);
      const today = new Date();
      if (new Date(birth.year, birth.month - 1, birth.day) > today) throw new Error("Ngày chưa tới");
      // ?vs= chỉ mang tên vận động viên đang so, không mang gì của người xem.
      const vs = new URLSearchParams(window.location.search).get("vs");
      setResult({ chart: fanChart(birth, chartYear(today), ATHLETES, ATHLETES.find((a) => athleteSlug(a) === vs)?.wikidata), birth, now: today.getTime() });
      setInvalid(false);
    } catch {
      setResult(null);
      setInvalid(true);
    }
  };

  const options = {
    day: Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)] as const),
    month: text.months.map((name, i) => [i + 1, name] as const),
    year: Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => [lastYear - i, String(lastYear - i)] as const),
  };
  const order = locale === "vi" ? (["day", "month", "year"] as const) : (["month", "day", "year"] as const);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        {order.map((part) => (
          <div key={part}>
            <label htmlFor={`sinh-${part}`} className="text-sm font-semibold">
              {text[part]}
            </label>
            <select
              id={`sinh-${part}`}
              value={date[part]}
              onChange={(e) => setDate({ ...date, [part]: e.target.value })}
              autoComplete="off"
              className="mt-1 block h-12 min-w-20 rounded border border-neutral-400 bg-white px-3 text-base font-normal"
            >
              <option value="" />
              {options[part].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        ))}
        <button
          type="button"
          onClick={submit}
          disabled={!date.day || !date.month || !date.year}
          className="h-12 rounded bg-neutral-900 px-6 font-semibold text-white hover:bg-accent disabled:bg-neutral-200 disabled:text-neutral-600"
        >
          {text.submit}
        </button>
      </div>
      <p className="mt-3 text-sm text-neutral-600">{text.privacy}</p>
      {invalid && (
        <p role="alert" className="mt-4 font-semibold text-red-700">
          {text.invalid}
        </p>
      )}
      {result && <Result {...result} leagues={leagues} locale={locale} />}
    </>
  );
}

function Result({ chart, birth, now, leagues, locale }: { chart: FanChart; birth: SolarDate; now: number; leagues: FanLeague[]; locale: Locale }) {
  const text = fanText(locale);
  const trait = text.numbers[chart.number]!;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [chart]);
  return (
    <section aria-labelledby="la-so" className="mt-12 grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-10">
        <div>
          <h2 id="la-so" ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
            {text.yours}
          </h2>
          <p className="mt-6 text-neutral-700">{text.number}</p>
          <p className="flex items-baseline gap-4">
            <span className="text-6xl font-bold">{chart.number}</span>
            <span className="text-2xl font-bold">{trait.name}</span>
          </p>
          <dl className="mt-4 grid gap-6 sm:grid-cols-2">
            {([["fit", trait.fit], ["trip", trait.trip]] as const).map(([key, value]) => (
              <div key={key} className="border-t-2 border-neutral-900 pt-3">
                <dt className="font-bold">{text[key]}</dt>
                <dd className="mt-1">{value}</dd>
              </div>
            ))}
          </dl>
          {chart.other_number !== null && <p className="mt-4 text-sm text-neutral-600">{text.otherNumber(chart.other_number)}</p>}
        </div>
        <div>
          <p className="text-neutral-700">{text.sign}</p>
          <p className="text-2xl font-bold">{text.signName(chart.sign.branch_index, chart.sign.stem, chart.sign.branch)}</p>
          <p className="mt-1 font-semibold">{text.napAm(chart.sign.nap_am, chart.sign.element)}</p>
          <p className="mt-1">{text.elements[chart.sign.element]}</p>
          <p className="mt-2 text-sm text-neutral-600">{text.tetNote}</p>
        </div>
        <div>
          <p className="text-neutral-700">{text.personalYear(chart.year)}</p>
          <p className="mt-1 text-lg font-semibold">{text.years[chart.personal_year]}</p>
        </div>
        <FanDaySection birth={birth} now={now} leagues={leagues} locale={locale} />
        {chart.focus && (
          <div>
            <h3 className="text-xl font-bold">{text.withAthlete(chart.focus.athlete.name)}</h3>
            <ul className="mt-2">
              <Match match={chart.focus} chart={chart} locale={locale} />
            </ul>
          </div>
        )}
        <div>
          <h3 className="text-xl font-bold">{text.inStep}</h3>
          {chart.in_step.length === 0 && <p className="mt-2">{text.inStepNone}</p>}
          <ul className="mt-2 divide-y divide-neutral-200">
            {chart.in_step.map((m) => (
              <Match key={m.athlete.wikidata} match={m} chart={chart} locale={locale} />
            ))}
          </ul>
        </div>
        {chart.off_beat && (
          <div>
            <h3 className="text-xl font-bold">{text.offBeat}</h3>
            <ul className="mt-2">
              <Match match={chart.off_beat} chart={chart} locale={locale} />
            </ul>
            <p>{text.offBeatNote}</p>
          </div>
        )}
      </div>
      <Card chart={chart} locale={locale} />
    </section>
  );
}

function Match({ match, chart, locale }: { match: FanMatch; chart: FanChart; locale: Locale }) {
  const text = fanText(locale);
  const reasons = [
    match.same_number !== null && text.sameNumber(match.same_number),
    text.relation(match.relation, chart.sign.branch_index, match.sign.branch_index),
  ].filter(Boolean);
  return (
    <li className="py-3">
      <p>
        <Link href={athletePath(locale, athleteSlug(match.athlete))} className="font-bold hover:underline">
          {match.athlete.name}
        </Link>
        , {text.sports[match.athlete.sport]}
      </p>
      <p className="text-neutral-700 first-letter:uppercase">{reasons.join("; ") || text.noLink}</p>
      <p className="text-sm text-neutral-600">
        <a href={`https://www.wikidata.org/wiki/${match.athlete.wikidata}`} rel="noreferrer" className="underline">
          {text.born(match.athlete.born)}
        </a>
      </p>
    </li>
  );
}

function Card({ chart, locale }: { chart: FanChart; locale: Locale }) {
  const text = fanText(locale);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    if (!canvas.current) return;
    void drawFanCard(canvas.current, chart, locale).then(() => {
      const probe = new File([], "the.png", { type: "image/png" });
      setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    });
  }, [chart, locale]);

  const withFile = (use: (file: File) => void) =>
    canvas.current?.toBlob((blob) => blob && use(new File([blob], locale === "vi" ? "la-so-fan.png" : "fan-chart.png", { type: "image/png" })), "image/png");
  const download = () =>
    withFile((file) => {
      const url = URL.createObjectURL(file);
      const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });
  // Người xem đóng bảng chia sẻ thì trình duyệt báo lỗi; không cần làm gì.
  const share = () => withFile((file) => void navigator.share({ files: [file] }).catch(() => {}));

  const button = "h-12 flex-1 rounded border border-neutral-900 px-4 font-semibold hover:bg-neutral-900 hover:text-white";
  return (
    <div>
      <h3 className="text-xl font-bold">{text.card}</h3>
      <canvas ref={canvas} width={CARD.width} height={CARD.height} role="img" aria-label={text.cardAlt} className="mt-3 w-full max-w-80 rounded" />
      <div className="mt-3 flex max-w-80 gap-3">
        {canShare && (
          <button type="button" onClick={share} className={button}>
            {text.share}
          </button>
        )}
        <button type="button" onClick={download} className={button}>
          {text.download}
        </button>
      </div>
      <p className="mt-3 max-w-80 text-sm text-neutral-600">{text.cardNote}</p>
    </div>
  );
}
