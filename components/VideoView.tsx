"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import type { VideoFigure } from "@/lib/rich";

const TEXT = { vi: { play: "Phát video", note: "Bấm phát mới tải từ YouTube.", open: "Mở trên YouTube" }, en: { play: "Play video", note: "Nothing loads from YouTube until you press play.", open: "Open on YouTube" } } as const;

/** Video YouTube: trước khi bấm phát, trang không tải gì và không gửi gì tới YouTube. */
export function VideoView({ figure: f, locale }: { figure: VideoFigure; locale: Locale }) {
  const [on, setOn] = useState(false), text = TEXT[locale];
  return (
    <figure className="mt-6">
      <div className="aspect-video overflow-hidden rounded-xl bg-neutral-100">
        {on ? <iframe className="h-full w-full border-0" src={`https://www.youtube-nocookie.com/embed/${f.id}?autoplay=1`} title={f.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          : (
            <button type="button" onClick={() => setOn(true)} className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center hover:bg-neutral-200">
              <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-900 pl-1 text-xl text-white">▶</span>
              <span className="font-semibold">{text.play}: {f.title}</span>
            </button>
          )}
      </div>
      <figcaption className="mt-2 text-sm text-neutral-600">{f.title}. {!on && text.note} <a href={`https://www.youtube.com/watch?v=${f.id}`} rel="noopener" className="underline">{text.open}</a></figcaption>
    </figure>
  );
}
