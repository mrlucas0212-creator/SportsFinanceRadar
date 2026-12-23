"use client";

import { THEME_KEY } from "@/lib/theme";

/** Nút đổi chế độ sáng/tối. Chưa bấm lần nào thì trang theo cài đặt của máy. */
export function ThemeToggle({ label }: { label: string }) {
  const flip = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    const next = dark ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Trình duyệt chặn lưu: vẫn đổi cho lượt xem này.
    }
  };
  return (
    <button type="button" onClick={flip} aria-label={label} title={label} className="grid size-11 place-items-center rounded-full hover:bg-neutral-100">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" />
      </svg>
    </button>
  );
}
