import { crest } from "@/components/Crest";
import type { NavEntry, NavIcon } from "@/lib/nav";

const PATHS: Record<NavIcon, string> = {
  ball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l3.8 2.8-1.4 4.4H9.6l-1.4-4.4zM12 3v5M20.6 9.6l-4.8 1.2M17.3 19.3l-2.9-4.1M6.7 19.3l2.9-4.1M3.4 9.6l4.8 1.2",
  chart: "M4 19h16M7 16v-5m5 5V6m5 10v-8",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h4",
  finance: "M4 17l5-6 4 3 7-9M15 5h5v5",
  radar: "M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l7-7",
  athlete: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
  score: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3",
  book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11",
  folder: "M4 6h6l2 2h8v11H4z",
  more: "M5 7h14M5 12h14M5 17h14",
  sports: "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8.5 20h7M10 17h4v3h-4z",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm5 11.5L20 20",
};

export function Icon({ name, size = 20 }: { name: NavIcon; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Hình đứng trước một mục menu: biểu trưng giải hoặc biểu tượng vẽ. */
export const navMark = (e: NavEntry) => (e.emblem ? crest({ crest: e.emblem }, "sm", true) : <Icon name={e.icon ?? "folder"} size={22} />);
