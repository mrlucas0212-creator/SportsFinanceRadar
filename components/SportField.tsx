import type { ReactNode } from "react";
import type { SportKey } from "@/lib/sports";

/** Mặt sân tự vẽ của từng môn, bóng chạy theo một đường bóng quen thuộc. Chỉ để trang trí: trình đọc màn hình bỏ qua, máy tắt chuyển động thì bóng đứng yên. */
const FIELD: Record<SportKey, { lines: ReactNode; path: string; secs: number }> = {
  football: { path: "M70 150 C130 60 190 170 250 90 S330 100 372 118", secs: 5, lines: <><rect x="20" y="20" width="360" height="200" rx="4" /><path d="M200 20v200M20 70h52v100H20M380 70h-52v100h52M20 98h20v44H20M380 98h-20v44h20" /><circle cx="200" cy="120" r="34" /></> },
  basketball: { path: "M110 190 C150 20 300 -10 352 116", secs: 3.4, lines: <><rect x="20" y="20" width="360" height="200" rx="4" /><path d="M200 20v200M20 86h84v68H20M380 86h-84v68h84M20 36h34a92 92 0 0 1 0 168H20M380 36h-34a92 92 0 0 0 0 168h34" /><circle cx="200" cy="120" r="28" /><circle cx="104" cy="120" r="24" /><circle cx="296" cy="120" r="24" /><circle cx="352" cy="120" r="7" /><circle cx="48" cy="120" r="7" /></> },
  volleyball: { path: "M60 180 C120 40 160 60 190 70 S250 20 330 190", secs: 3, lines: <><rect x="20" y="30" width="360" height="180" /><path d="M140 30v180M260 30v180" strokeDasharray="7 6" /><path d="M200 12v216M194 12h12M194 228h12" strokeWidth="4" /><path d="M192 30h16M192 50h16M192 70h16M192 90h16M192 110h16M192 130h16M192 150h16M192 170h16M192 190h16M192 210h16" /></> },
  "ice-hockey": { path: "M70 60 L190 214 L352 128", secs: 2.4, lines: <><rect x="20" y="20" width="360" height="200" rx="62" /><path d="M200 20v200M145 20v200M255 20v200M58 34v172M342 34v172" /><circle cx="200" cy="120" r="30" /><circle cx="98" cy="70" r="24" /><circle cx="98" cy="170" r="24" /><circle cx="302" cy="70" r="24" /><circle cx="302" cy="170" r="24" /></> },
  "american-football": { path: "M90 160 C160 -10 260 0 338 120", secs: 3.6, lines: <><rect x="20" y="30" width="360" height="180" /><path d="M56 30v180M87 30v180M118 30v180M149 30v180M180 30v180M211 30v180M242 30v180M273 30v180M304 30v180M344 30v180" /><path d="M56 92h288M56 148h288" strokeDasharray="3 7.33" /><path d="M392 90v60M380 120h12" strokeWidth="4" /></> },
  baseball: { path: "M200 196 C190 120 120 40 66 34", secs: 3, lines: <><path d="M200 208 60 82a196 196 0 0 1 280 0z" /><path d="M200 208l-52-47 52-47 52 47z" /><path d="M122 138a108 108 0 0 1 156 0" strokeDasharray="6 6" /><circle cx="200" cy="162" r="9" /><path d="M193 203h14v8l-7 6-7-6zM143 156l5-5 5 5-5 5zM247 156l5-5 5 5-5 5zM195 114l5-5 5 5-5 5z" /></> },
  handball: { path: "M120 60 C190 170 250 30 372 112", secs: 2.8, lines: <><rect x="20" y="20" width="360" height="200" rx="4" /><path d="M200 20v200M20 52a80 80 0 0 1 76 54v28a80 80 0 0 1-76 54M380 52a80 80 0 0 0-76 54v28a80 80 0 0 0 76 54M20 98h10v44H20M380 98h-10v44h10" /><path d="M20 26a112 112 0 0 1 112 74v40a112 112 0 0 1-112 74M380 26a112 112 0 0 0-112 74v40a112 112 0 0 0 112 74" strokeDasharray="8 7" /></> },
  rugby: { path: "M110 200 C170 30 280 -20 360 86", secs: 3.6, lines: <><rect x="20" y="30" width="360" height="180" /><path d="M56 30v180M344 30v180M200 30v180M128 30v180M272 30v180" /><path d="M164 30v180M236 30v180M56 60h288M56 180h288" strokeDasharray="9 8" /><path d="M344 84v72M56 84v72" strokeWidth="5" /></> },
  cricket: { path: "M200 70 L204 158 C230 90 300 40 368 74", secs: 3.2, lines: <><ellipse cx="200" cy="120" rx="180" ry="102" /><ellipse cx="200" cy="120" rx="104" ry="70" strokeDasharray="8 7" /><path d="M188 62h24v116h-24zM184 74h32M184 166h32" /><path d="M195 66v6M200 66v6M205 66v6M195 168v6M200 168v6M205 168v6" strokeWidth="3" /></> },
};

export function SportField({ sport, className = "" }: { sport: SportKey; className?: string }) {
  const f = FIELD[sport];
  return (
    <svg aria-hidden="true" viewBox="0 0 400 240" className={`sp-field ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <g className="sp-lines">{f.lines}</g>
      <path className="sp-trail" d={f.path} pathLength={100} style={{ animationDuration: `${f.secs}s` }} />
      <circle className="sp-ball" r="7" style={{ offsetPath: `path("${f.path}")`, animationDuration: `${f.secs}s` }} />
    </svg>
  );
}

/** Biểu tượng nhỏ của môn. */
const ICON: Record<SportKey, string> = {
  football: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l3.8 2.8-1.4 4.4H9.6l-1.4-4.4zM12 3v5M20.6 9.6l-4.8 1.2M17.3 19.3l-2.9-4.1M6.7 19.3l2.9-4.1M3.4 9.6l4.8 1.2",
  basketball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.6 5.6c3.6 3.4 3.6 9.4 0 12.8M18.4 5.6c-3.6 3.4-3.6 9.4 0 12.8",
  volleyball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 12V3M12 12l-7.8 4.5M12 12l7.8 4.5M8.5 3.7c-.8 4.3.6 7.3 3.5 8.3M20.9 10.6c-4.1-1.5-7.3-.9-8.9 1.4M7.5 19.8c3.4-2.7 4.5-5.2 4.5-7.8",
  "ice-hockey": "M6 3l5 13a3 3 0 0 0 3 2h6v3h-7a5 5 0 0 1-4.7-3.3L3.5 4M3 19h4v2H3z",
  "american-football": "M4 20C2 12 8 4 20 4c1 11-6 18-16 16zM9 15l6-6M10.5 11.5l2 2M12.5 9.5l2 2",
  baseball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 5.3c3 3.8 3 9.6 0 13.4M18 5.3c-3 3.8-3 9.6 0 13.4M8 9.5l2-.5M8 14.5l2 .5M16 9.5l-2-.5M16 14.5l-2 .5",
  handball: "M3 20V6h18v14M3 10h18M7 6v14M17 6v14M12 11.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  rugby: "M7 3v18M17 3v18M7 12h10M12 5.5a2 3 0 1 0 0 .01",
  cricket: "M14 3l4 4-9.5 9.5-4-4zM5 17l-2.5 2.5M19 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
};
export function SportIcon({ sport, size = 22 }: { sport: SportKey; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={ICON[sport]} /></svg>;
}
