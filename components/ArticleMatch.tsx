import Link from "next/link";
import { crest } from "@/components/Crest";
import { IndexTrend } from "@/components/IndexTrend";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { ScenarioBars } from "@/components/ScenarioBars";
import manifest from "@/lib/cards-manifest.json";
import { CARD_SIZE, cardImage, type CardManifest } from "@/lib/cards";
import { getLeagues, getPredictions, getRatings } from "@/lib/football";
import type { Locale } from "@/lib/i18n";
import { afterLine, aroundMatch, trendSeries, TREND_TEXT, verdict } from "@/lib/index-trend";
import { brier, matchPath, outcomeOf, percents } from "@/lib/match-view";
import { matchText } from "@/lib/match-text";
import { scenarioRows, scenarios, SCENARIO_TITLE, scoreGrid } from "@/lib/score-grid";

const TEXT = {
  vi: { title: "Số liệu trận từ mô hình", note: "Lấy trực tiếp từ bản dự đoán đã khoá trước giờ bóng lăn; không phải lời khuyên đặt cược.", scores: "Tỉ số dễ xảy ra nhất", full: "Mở trang trận đầy đủ", after: "Mô hình đúng hay sai", brier: (v: string) => `Điểm Brier của con số đã khoá: ${v} (càng thấp càng tốt).` },
  en: { title: "Match numbers from the model", note: "Taken directly from the forecast locked before kick-off; not betting advice.", scores: "Most likely scores", full: "Open the full match page", after: "Did the model get it right?", brier: (v: string) => `Brier score of the locked forecast: ${v} (lower is better).` },
} as const;

const findMatch = async (matchId: number) => {
  for (const league of await getLeagues()) {
    const match = league.matches.find((m) => m.id === matchId);
    const home = match && league.teams.find((t) => t.id === match.home_team_id);
    const away = match && league.teams.find((t) => t.id === match.away_team_id);
    if (match && home && away) return { league, match, home, away };
  }
  return null;
};

/** Ảnh bìa của bài gắn trận: đúng thẻ chia sẻ của trận, vẽ từ số liệu của trang nên không vướng bản quyền ảnh. Chưa có thẻ riêng của trận thì không hiện. */
export function ArticleCover({ matchId, locale, alt }: { matchId: number; locale: Locale; alt: string }) {
  // Ưu tiên bản đồ tỉ số: hình chưa có chỗ nào khác trong bài. Chưa vẽ được thì dùng thẻ của trận.
  const grid = cardImage(manifest as CardManifest, locale, { grid: matchId });
  const url = grid ?? cardImage(manifest as CardManifest, locale, { match: matchId });
  // Ảnh do chính trang vẽ sẵn lúc dựng, không qua bộ tối ưu ảnh.
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={grid ? `${alt}. ${locale === "vi" ? "Bản đồ xác suất từng tỉ số" : "Probability map of each scoreline"}` : alt} width={CARD_SIZE.width} height={CARD_SIZE.height} className="mt-6 h-auto w-full rounded-xl border border-neutral-200" /> : null;
}

/** Khối số liệu của trận trong bài viết: cùng con số, cùng biểu đồ với trang trận. Chưa khoá dự đoán thì chỉ còn đường dẫn tới trang trận. */
export async function ArticleMatch({ matchId, locale }: { matchId: number; locale: Locale }) {
  const found = await findMatch(matchId);
  if (!found) return null;
  const { league, match, home, away } = found;
  const text = TEXT[locale];
  const seasonStart = league.matches.map((m) => m.kickoff_at).sort()[0];
  const [predictions, ratings] = await Promise.all([
    getPredictions([matchId]),
    getRatings([home.id, away.id], seasonStart && new Date(Date.parse(seasonStart) - 14 * 86_400_000).toISOString()),
  ]);
  const forecast = predictions.get(matchId)?.model;
  const names = { home: home.short_name, away: away.short_name };
  const grid = forecast && scoreGrid({ p_draw: forecast.p_draw, expected: forecast.reasons.expected_goals, scoreline: forecast.scoreline }, 8);
  const trend = { home: trendSeries(ratings, home.id), away: trendSeries(ratings, away.id) };
  const outcome = outcomeOf(match);
  const shares = forecast && percents([forecast.p_home, forecast.p_draw, forecast.p_away]);
  // Sau trận: bài nhận định tự thêm phần đối chiếu với con số đã khoá, không cần ai sửa bài.
  const moved = outcome ? ([[names.home, aroundMatch(trend.home, match.kickoff_at)], [names.away, aroundMatch(trend.away, match.kickoff_at)]] as const).flatMap(([name, move]) => (move ? [afterLine(locale, name, move)] : [])) : [];
  return (
    <section aria-labelledby="so-lieu-tran" className="mt-8 rounded-xl border border-neutral-200 p-4">
      <h2 id="so-lieu-tran" className="font-display text-xl font-semibold">{text.title}</h2>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center font-bold">
        <span className="flex flex-col items-center gap-1">{crest(home, "lg")}{names.home}</span>
        <span className="text-xl tabular-nums">{match.home_score !== null ? `${match.home_score}–${match.away_score}` : "–"}</span>
        <span className="flex flex-col items-center gap-1">{crest(away, "lg")}{names.away}</span>
      </div>
      {outcome && forecast && (
        <div className="mt-4 rounded-lg border-2 border-accent p-3">
          <h3 className="text-sm font-bold uppercase">{text.after}</h3>
          <p className="mt-2">{verdict(locale, forecast, outcome)}</p>
          <p className="mt-1 text-sm text-neutral-600">{text.brier(brier(forecast, outcome).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</p>
          {moved.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm tabular-nums">{moved.map((line) => <li key={line}>{TREND_TEXT[locale].after}: {line}</li>)}</ul>}
        </div>
      )}
      {forecast && shares && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-accent">{matchText(locale).layers.model}</p>
          <ProbabilityBar p={forecast} names={names} locale={locale} />
          <h3 className="mt-5 text-sm font-bold uppercase">{text.scores}</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {forecast.scoreline.map((s) => (
              <li key={`${s.home}-${s.away}`} className="rounded-lg border border-neutral-200 px-3 py-1.5 tabular-nums"><span className="font-bold">{s.home}–{s.away}</span> <span className="text-neutral-600">{Math.round(s.p * 100)}%</span></li>
            ))}
          </ul>
        </div>
      )}
      {grid && !outcome && (
        <>
          <h3 className="mt-5 text-sm font-bold uppercase">{SCENARIO_TITLE[locale]}</h3>
          <ScenarioBars rows={scenarioRows(locale, scenarios(grid), names)} />
        </>
      )}
      {trend.home.length >= 2 && trend.away.length >= 2 && (
        <>
          <h3 className="mt-5 text-sm font-bold uppercase">{TREND_TEXT[locale].title}</h3>
          <IndexTrend home={{ name: names.home, points: trend.home }} away={{ name: names.away, points: trend.away }} kickoff={outcome ? Date.parse(match.kickoff_at) : null} labels={TREND_TEXT[locale]} locale={locale} />
        </>
      )}
      <p className="mt-4 text-sm text-neutral-600">{text.note}</p>
      <p className="mt-3"><Link href={matchPath(locale, match)} className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 px-4 font-semibold hover:bg-neutral-50">{text.full}</Link></p>
    </section>
  );
}
