import Link from "@/components/Link";
import { crest } from "@/components/Crest";
import { LocalTime } from "@/components/LocalTime";
import { ARTICLE_TEXT, articlePath, formatDay, type ArticleSummary, type NewsItem } from "@/lib/article-view";
import type { Locale } from "@/lib/i18n";
import { LEAGUES } from "@/lib/leagues";
import { percents } from "@/lib/match-view";
import { imageUrl, type ImageFigure } from "@/lib/rich";
import { modelHit, NEWS_TEXT, type Faces, type MatchFace } from "@/lib/news-view";

const leagueName = (key: string | null, locale: Locale) => LEAGUES.find((l) => l.key === key)?.name[locale] ?? null;

/** Hình của thẻ tin: hai huy hiệu, giờ đá hoặc tỉ số, thanh xác suất đã khoá. Vẽ bằng HTML nên theo đúng nền sáng, tối và không phải tải ảnh lớn. */
function Face({ face, locale, big = false }: { face: MatchFace; locale: Locale; big?: boolean }) {
  const text = NEWS_TEXT[locale];
  const { match, home, away, p } = face;
  const pct = p && percents([p.p_home, p.p_draw, p.p_away]);
  const side = (t: MatchFace["home"]) => <span className={`flex min-w-0 flex-col items-center gap-2 text-center leading-tight font-semibold ${big ? "text-base" : "text-[13px]"}`}><span className="halo">{crest(t, "lg")}</span><span className="line-clamp-2 max-w-full break-words">{t.short_name}</span></span>;
  return (
    <div className={`relative isolate flex flex-col justify-center overflow-hidden bg-neutral-50 ${big ? "gap-5 p-6 sm:p-8" : "gap-3 p-4"}`}>
      {/* Màu nền của thẻ lấy từ chính hai huy hiệu, làm nhoè: mỗi trận một màu, không cần ảnh chụp. */}
      {[home, away].map((t, i) => t.crest && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ của nguồn, cùng điều kiện với Crest
        <img key={t.id} src={t.crest} alt="" aria-hidden="true" loading="lazy" decoding="async" referrerPolicy="no-referrer" className={`absolute top-1/2 -z-10 size-48 max-w-none -translate-y-1/2 object-contain opacity-35 blur-2xl saturate-150 ${i ? "-right-10" : "-left-10"}`} />
      ))}
      {match.home_score === null && <p className="text-center text-[13px] font-semibold text-neutral-700 tabular-nums"><LocalTime iso={match.kickoff_at} locale={locale} confirmed={match.kickoff_confirmed} /></p>}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        {side(home)}
        <span className={`text-center font-display font-semibold tabular-nums ${match.home_score !== null ? (big ? "text-4xl" : "text-2xl") : "text-sm font-normal text-neutral-600"}`}>
          {match.home_score !== null ? `${match.home_score}–${match.away_score}` : "–"}
        </span>
        {side(away)}
      </div>
      {pct && (
        <div className="flex items-center justify-center gap-2 text-xs text-neutral-700">
          <span className="font-bold whitespace-nowrap text-accent">{text.model}</span>
          <span role="img" aria-label={text.share(pct)} className="flex h-1.5 w-full max-w-40 gap-0.5 overflow-hidden rounded-full">
            <span className="bg-accent" style={{ width: `${pct[0]}%` }} /><span className="bg-neutral-400" style={{ width: `${pct[1]}%` }} /><span className="bg-neutral-900" style={{ width: `${pct[2]}%` }} />
          </span>
          <span aria-hidden="true" className="tabular-nums whitespace-nowrap">{pct.join(" · ")}</span>
        </div>
      )}
    </div>
  );
}

/** Ảnh bìa của bài không gắn trận. Chữ của thẻ đã nói đủ nên ảnh không cần đọc thành lời. */
function Cover({ cover, big = false }: { cover: ImageFigure; big?: boolean }) {
  const base = process.env.SUPABASE_URL;
  if (!base) return null;
  // eslint-disable-next-line @next/next/no-img-element -- ảnh đã nén sẵn hai cỡ lúc tải lên
  return <img src={imageUrl(base, cover.file, 800)} srcSet={cover.file.includes("-1600.") ? `${imageUrl(base, cover.file, 800)} 800w, ${imageUrl(base, cover.file)} ${cover.w}w` : undefined} sizes={big ? "(min-width: 48rem) 32rem, 100vw" : "(min-width: 40rem) 22rem, 100vw"} alt="" width={cover.w} height={cover.h} loading={big ? "eager" : "lazy"} decoding="async" className={`aspect-video w-full object-cover ${big ? "md:h-full" : ""}`} />;
}

function Words({ item, face, locale, label, level: H = "h3", big = false }: { item: ArticleSummary & Partial<NewsItem>; face?: MatchFace; locale: Locale; label?: string; level?: "h2" | "h3"; big?: boolean }) {
  const text = NEWS_TEXT[locale];
  const league = leagueName(item.league ?? null, locale), hit = face ? modelHit(face) : null;
  return (
    <div className={`flex min-w-0 flex-1 flex-col ${big ? "justify-center p-5 sm:p-8" : "p-4"}`}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
        {label && <span className="rounded-full bg-accent px-2.5 py-0.5 text-white">{label}</span>}
        <span className="text-neutral-600">{ARTICLE_TEXT[locale].kind[item.kind]}</span>
        {league && <span className="text-neutral-600">{league}</span>}
      </p>
      <H className={`mt-2 font-display font-semibold leading-snug text-balance ${big ? "text-2xl sm:text-3xl" : "text-lg"}`}>
        {/* Cả thẻ bấm được nhờ lớp phủ của liên kết; vẫn chỉ có một liên kết cho trình đọc màn hình. */}
        <Link href={articlePath(locale, item.slug)} className="after:absolute after:inset-0 after:rounded-2xl group-hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent">{item.title}</Link>
      </H>
      <p className={`mt-2 text-neutral-700 ${big ? "line-clamp-4" : "line-clamp-3 text-sm"}`}>{item.summary}</p>
      <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-neutral-600 ${big ? "" : "mt-auto"}`}>
        <time dateTime={item.published_at}>{formatDay(item.published_at, locale)}</time>
        {hit !== null && <span className={`font-semibold ${hit ? "text-accent" : "text-neutral-600"}`}>{hit ? `✓ ${text.hit}` : `✕ ${text.miss}`}</span>}
      </p>
    </div>
  );
}

const CARD = "group relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-card lift";

/** Bài nổi bật: máy tính đặt hình cạnh chữ, điện thoại đặt hình trên chữ. */
export function LeadCard({ item, faces, locale, label }: { item: NewsItem; faces: Faces; locale: Locale; label: string }) {
  const face = item.match_id === null ? undefined : faces.get(item.match_id);
  return (
    <article className={`${CARD} ${face || item.cover ? "md:grid md:grid-cols-2" : ""}`}>
      {face ? <Face face={face} locale={locale} big /> : item.cover && <Cover cover={item.cover} big />}
      <Words item={item} face={face} locale={locale} label={label} level="h2" big />
    </article>
  );
}

/** Lưới thẻ tin. `faces` rỗng (trang tác giả, trang trận) thì thẻ chỉ có chữ. */
export function NewsGrid({ items, faces, locale, columns = "sm:grid-cols-2 lg:grid-cols-3" }: { items: readonly (ArticleSummary & Partial<NewsItem>)[]; faces?: Faces; locale: Locale; columns?: string }) {
  return (
    <ul className={`grid gap-4 ${columns}`}>
      {items.map((item) => {
        const face = item.match_id ? faces?.get(item.match_id) : undefined;
        return (
          <li key={item.slug} className={`${CARD} flex flex-col`}>
            {face ? <Face face={face} locale={locale} /> : item.cover && <Cover cover={item.cover} />}
            <Words item={item} face={face} locale={locale} />
          </li>
        );
      })}
    </ul>
  );
}
