"use client";

import { useSyncExternalStore } from "react";
import { SPOILER_KEY } from "@/lib/spoiler";

const CHANGED = "an-ti-so-doi";
const subscribe = (notify: () => void) => { window.addEventListener(CHANGED, notify); return () => window.removeEventListener(CHANGED, notify); };
const useHidden = () => useSyncExternalStore(subscribe, () => document.documentElement.dataset.anTiSo === "1", () => false);

function flip(hide: boolean) {
  const root = document.documentElement;
  if (hide) root.dataset.anTiSo = "1"; else delete root.dataset.anTiSo;
  try { if (hide) localStorage.setItem(SPOILER_KEY, "1"); else localStorage.removeItem(SPOILER_KEY); } catch { /* Trình duyệt chặn lưu: vẫn ẩn cho lượt xem này. */ }
  window.dispatchEvent(new Event(CHANGED));
}

/** Ẩn tỉ số trong lịch trang chủ, cho người ngủ sớm muốn xem lại trận đêm qua mà không biết trước kết quả. */
export function HideScores({ label, note, className }: { label: string; note: string; className: string }) {
  const hidden = useHidden();
  return <button type="button" aria-pressed={hidden} title={note} onClick={() => flip(!hidden)} className={className}>{label}</button>;
}
