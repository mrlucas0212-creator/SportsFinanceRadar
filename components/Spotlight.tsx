"use client";

import { useSyncExternalStore } from "react";
import Link from "@/components/Link";
import { crest } from "@/components/Crest";
import { useFavourite } from "@/components/Favourite";
import { LiveScore, LiveStatus } from "@/components/Live";
import { LocalTime } from "@/components/LocalTime";
import { useNow } from "@/components/useNow";
import { countdown, HOME_TEXT, pickSpot, type BoardTeam, type SpotMatch } from "@/lib/home-text";
import type { Locale } from "@/lib/i18n";
import { percents } from "@/lib/match-view";

const never = () => () => {};
const HOME_ZONE = "Asia/Ho_Chi_Minh";

/** Màu của đội lấy ngay từ huy hiệu: phóng to, làm nhoè rồi đặt mờ phía sau. Không phải lưu bảng màu áo, và đội mới lên hạng tự có màu. */
function Tint({ team, right = false }: { team: BoardTeam; right?: boolean }) {
  if (!team.crest) return null;
  // eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ của nguồn, cùng điều kiện với Crest
  return <img src={team.crest} alt="" aria-hidden="true" referrerPolicy="no-referrer" decoding="async" className={`absolute top-1/2 size-80 max-w-none -translate-y-1/2 scale-150 object-contain opacity-80 blur-3xl saturate-200 ${right ? "-right-20" : "-left-20"}`} />;
}

/** Trận tâm điểm ở đầu trang chủ. Trang dựng sẵn vài giờ một lần, nên trình duyệt tự chọn lại theo giờ thật và theo đội người đọc đã chọn. */
export function Spotlight({ candidates, builtAt, locale }: { candidates: SpotMatch[]; builtAt: number; locale: Locale }) {
  const text = HOME_TEXT[locale];
  const now = useNow();
  const mine = useFavourite();
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE, () => HOME_ZONE);
  const spot = pickSpot(candidates, now ?? builtAt, mine ?? null);
  if (!spot) return null;
  const { match: m, why } = spot;
  const [h, d, a] = percents(m.p!) as [number, number, number];
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(m.iso));
  const left = now === null ? null : countdown(Date.parse(m.iso) - now, locale);
  const side = (t: BoardTeam, p: number) => (
    <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      <span className="halo">{crest(t, "xl")}</span>
      <span className="line-clamp-2 text-[15px] leading-tight font-bold sm:text-xl">{t.name}</span>
      <span className="font-display text-3xl leading-none font-semibold tabular-nums sm:text-5xl">{p}%</span>
      <span className="text-[13px] text-neutral-700">{text.win}</span>
    </div>
  );
  return (
    <section aria-labelledby="tam-diem" className="on-dark relative mb-5 overflow-hidden rounded-2xl border border-neutral-300 bg-[#0a1522] shadow-card">
      <Tint team={m.home} /><Tint team={m.away} right />
      {/* Sân cỏ và vạch giữa sân; lớp tối phía trên giữ chữ luôn đọc rõ dù màu đội sáng cỡ nào. */}
      <svg aria-hidden="true" viewBox="0 0 900 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <defs><linearGradient id="den-san" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#eaffc0" stopOpacity=".3" /><stop offset="1" stopColor="#eaffc0" stopOpacity="0" /></linearGradient></defs>
        <path d="M0 190h900v110H0z" fill="#0f5a34" fillOpacity=".6" />
        <path d="M250 0 90 300h300L300 0zM600 0l-90 300h300L650 0z" fill="url(#den-san)" />
        <g fill="none" stroke="#dff5e4" strokeOpacity=".16" strokeWidth="2"><path d="M0 190h900M450 190v110" /><ellipse cx="450" cy="300" rx="150" ry="62" /></g>
      </svg>
      <div aria-hidden="true" className="absolute inset-0 bg-[#05080c]/40" />
      <div className="relative p-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
          <h2 id="tam-diem" className="rounded-lg bg-accent px-2.5 py-1 font-sans text-xs font-bold tracking-normal text-white">{why === "mine" ? text.spotMine : text.spot}</h2>
          <span className="text-neutral-700">{m.league}{why === "closest" && <span className="hidden sm:inline"> · {text.closest}</span>}</span>
        </div>
        <div className="my-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:my-4">
          {side(m.home, h)}
          <div className="text-center text-[13px] text-neutral-700">
            <span className="block font-display text-3xl leading-tight font-semibold text-neutral-900 tabular-nums sm:text-5xl"><LiveScore id={m.id} iso={m.iso} confirmed={m.confirmed} done={m.done}>{time}</LiveScore></span>
            <LocalTime iso={m.iso} locale={locale} time={false} />
            <span className="mt-1 block min-h-5 font-semibold text-accent">
              <LiveStatus id={m.id} iso={m.iso} confirmed={m.confirmed} done={m.done} locale={locale} tail="">{now !== null && (left ?? <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="pulse-dot size-2 rounded-full bg-accent" />{text.started}</span>)}</LiveStatus>
            </span>
            <span className="mt-1 block">{text.draw} {d}%</span>
          </div>
          {side(m.away, a)}
        </div>
        <div role="img" aria-label={text.locked(h, d, a)} className="grow flex h-2.5 gap-1">
          <span className="rounded-l-full bg-accent shadow-[0_0_18px_rgb(197_242_68/0.6)]" style={{ width: `${h}%` }} />
          <span className="bg-neutral-500" style={{ width: `${d}%` }} />
          <span className="rounded-r-full bg-neutral-900" style={{ width: `${a}%` }} />
        </div>
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] text-neutral-700">{text.lockedNote}</span>
          <Link href={m.article ?? m.href!} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 font-bold text-white hover:brightness-110">
            {m.article ? text.preview : text.open}<span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
