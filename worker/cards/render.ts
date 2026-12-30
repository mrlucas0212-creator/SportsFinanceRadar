// Vẽ một thẻ thành ảnh PNG. Chỉ chạy lúc dựng trang (Node), không nằm trong máy chủ.
import { readFileSync } from "node:fs";
import { ImageResponse } from "next/dist/compiled/@vercel/og/index.node.js";
import { CARD_SIZE, type Card, type LeagueCard, type MatchCard, type GridCard, type FinanceCard, type SiteCard, type TeamCard } from "../../lib/cards.ts";

type Style = Record<string, string | number>;
type Node = { type: string; key: null; props: { style: Style; children?: unknown } } | string;
/** Mọi khối đều là flex: bộ vẽ yêu cầu khối có nhiều con phải khai báo cách xếp. */
const box = (style: Style, ...children: Node[]): Node => ({ type: "div", key: null, props: { style: { display: "flex", ...style }, children: children.length === 1 ? children[0] : children } });

const font = (file: string) => readFileSync(new URL(`./fonts/BeVietnamPro-${file}.ttf`, import.meta.url));
const FONTS = [
  { name: "Be Vietnam Pro", data: font("Regular"), weight: 400 as const, style: "normal" as const },
  { name: "Be Vietnam Pro", data: font("SemiBold"), weight: 600 as const, style: "normal" as const },
  { name: "Be Vietnam Pro", data: font("Bold"), weight: 700 as const, style: "normal" as const },
];
// Cùng màu với thanh xác suất lớp Mô hình trên trang: chủ nhà đen, hoà xám, khách đỏ.
const INK = "#171717", MUTED = "#525252", LINE = "#e5e5e5", BAR = ["#171717", "#d4d4d4", "#b91c1c"] as const;
const BRAND = "Sports Finance Radar";

const frame = (right: string, tagline: string, ...body: Node[]) =>
  box({ width: "100%", height: "100%", flexDirection: "column", justifyContent: "space-between", background: "#ffffff", color: INK, fontFamily: "Be Vietnam Pro", padding: "52px 64px" },
    box({ justifyContent: "space-between", alignItems: "center", borderBottom: `2px solid ${LINE}`, paddingBottom: 22 },
      box({ fontSize: 34, fontWeight: 700 }, BRAND),
      box({ fontSize: 28, fontWeight: 600, color: MUTED }, right)),
    ...body,
    box({ fontSize: 24, color: MUTED }, tagline));

/** Tên dài thì thu chữ để vẫn nằm trong nửa thẻ. */
const nameSize = (name: string) => (name.length > 22 ? 40 : name.length > 15 ? 48 : 60);

function matchNode(c: MatchCard): Node {
  const size = Math.min(nameSize(c.home), nameSize(c.away));
  const side = (name: string, align: "flex-start" | "flex-end") => box({ width: 430, justifyContent: align, textAlign: align === "flex-end" ? "right" : "left", fontSize: size, fontWeight: 700, lineHeight: 1.1 }, name);
  const labels = [c.home, c.draw, c.away];
  return frame(c.league, c.tagline,
    box({ flexDirection: "column", alignItems: "center" },
      box({ width: "100%", justifyContent: "space-between", alignItems: "center" },
        side(c.home, "flex-start"),
        box({ fontSize: c.score ? 92 : 56, fontWeight: 700, color: c.score ? INK : MUTED }, c.score ? `${c.score.home}–${c.score.away}` : "vs"),
        side(c.away, "flex-end")),
      box({ marginTop: 14, fontSize: 28, color: MUTED }, c.when)),
    c.shares
      ? box({ flexDirection: "column" },
          box({ justifyContent: "space-between", alignItems: "flex-end" },
            ...c.shares.map((share, i) => box({ flexDirection: "column", alignItems: i === 0 ? "flex-start" : i === 1 ? "center" : "flex-end" },
              box({ fontSize: 44, fontWeight: 700 }, `${share}%`)))),
          box({ marginTop: 8, height: 26, width: "100%" },
            ...c.shares.map((share, i) => box({ width: `${share}%`, height: "100%", background: BAR[i]!, borderRadius: 6, marginLeft: i === 0 ? 0 : 6 }, ""))),
          box({ marginTop: 8, justifyContent: "space-between", fontSize: 22, color: MUTED }, ...labels.map((l) => box({}, l))),
          box({ marginTop: 14, fontSize: 26, fontWeight: 600 }, c.caption))
      : box({ fontSize: 30, fontWeight: 600, borderLeft: `8px solid ${INK}`, paddingLeft: 20 }, c.caption));
}

function leagueNode(c: LeagueCard): Node {
  const top = Math.max(...c.rows.map((r) => r.percent), 1);
  return frame(c.subtitle, c.tagline,
    box({ fontSize: c.title.length > 34 ? 40 : c.title.length > 28 ? 50 : 60, fontWeight: 700, lineHeight: 1.15 }, c.title),
    box({ flexDirection: "column" },
      ...c.rows.map((r) => box({ alignItems: "center", marginTop: 14 },
        box({ width: 440, fontSize: r.name.length > 20 ? 28 : 34, fontWeight: 600 }, r.name),
        box({ width: 500, height: 30 }, box({ width: `${Math.max((r.percent / top) * 100, 1)}%`, height: "100%", background: INK, borderRadius: 6 }, "")),
        box({ width: 132, justifyContent: "flex-end", fontSize: 38, fontWeight: 700 }, r.label))),
      box({ marginTop: 20, fontSize: 24, color: MUTED }, c.caption)));
}

// Cùng màu với ô thắng–hoà–thua trên trang; chữ trong ô nói rõ kết quả nên không chỉ dựa vào màu.
const RESULT = { win: { background: "#15803d", color: "#ffffff" }, draw: { background: "#e5e5e5", color: INK }, loss: { background: "#b91c1c", color: "#ffffff" } } as const;

function teamNode(c: TeamCard): Node {
  return frame(c.league, c.tagline,
    box({ fontSize: c.name.length > 24 ? 60 : 76, fontWeight: 700, lineHeight: 1.1 }, c.name),
    box({ justifyContent: "space-between", alignItems: "flex-end" },
      box({},
        ...c.stats.map((s, i) => box({ flexDirection: "column", marginLeft: i === 0 ? 0 : 56 },
          box({ fontSize: 76, fontWeight: 700, lineHeight: 1 }, s.value),
          box({ marginTop: 8, fontSize: 26, color: MUTED }, s.label)))),
      box({ flexDirection: "column", alignItems: "flex-end" },
        box({}, ...c.form.map((f, i) => box({ width: 60, height: 60, marginLeft: i === 0 ? 0 : 10, borderRadius: 8, alignItems: "center", justifyContent: "center", fontSize: 32, fontWeight: 700, ...RESULT[f.result] }, f.letter))),
        box({ marginTop: 8, fontSize: 26, color: MUTED }, c.formLabel))),
    box({ fontSize: 24, color: MUTED }, c.caption));
}

const CHART = { width: 1072, height: 120 };

function financeNode(c: FinanceCard): Node {
  const y = (v: number) => Number((6 + (1 - v) * (CHART.height - 12)).toFixed(1));
  const d = c.line.filter((part) => part.length > 1).map((part) => part.map((p, k) => `${k === 0 ? "M" : "L"}${(p.x * CHART.width).toFixed(1)} ${y(p.y)}`).join("")).join("");
  const chart: Node = { type: "svg", key: null, props: { style: {}, ...({ width: CHART.width, height: CHART.height, viewBox: `0 0 ${CHART.width} ${CHART.height}` } as object),
    children: [
      { type: "path", key: null, props: { style: {}, ...({ d, stroke: INK, strokeWidth: 4, fill: "none", strokeLinejoin: "round", strokeLinecap: "round" } as object) } },
      // Kỳ đứng lẻ giữa hai chỗ thiếu số: vẽ chấm, như biểu đồ trên trang.
      ...c.line.filter((part) => part.length === 1).map((part) => ({ type: "circle", key: null, props: { style: {}, ...({ cx: Math.min(Math.max(part[0]!.x * CHART.width, 5), CHART.width - 5), cy: y(part[0]!.y), r: 5, fill: INK } as object) } })),
    ] } };
  return frame(c.section, c.tagline,
    box({ flexDirection: "column" },
      box({ fontSize: c.name.length > 30 ? 36 : 44, fontWeight: 700, lineHeight: 1.15 }, c.name),
      box({ marginTop: 10, alignItems: "baseline" },
        box({ fontSize: 72, fontWeight: 700, lineHeight: 1 }, c.value),
        box({ marginLeft: 24, fontSize: 30, color: MUTED }, c.period)),
      ...(c.yearAgo ? [box({ marginTop: 8, fontSize: 26 }, c.yearAgo)] : [])),
    box({ flexDirection: "column" },
      chart,
      box({ marginTop: 6, fontSize: 22, color: MUTED }, `${c.range} · ${c.source}`)));
}

const siteNode = (c: SiteCard): Node =>
  frame(c.locale === "vi" ? "Thể thao · Tài chính" : "Sport · Finance", c.tagline,
    box({ fontSize: 60, fontWeight: 700, lineHeight: 1.15 }, c.title),
    box({ flexDirection: "column" }, ...c.lines.map((l) => box({ marginTop: 12, fontSize: 32, borderLeft: `8px solid ${INK}`, paddingLeft: 20 }, l))));

// Ô càng đậm tỉ số càng dễ xảy ra: pha mực vào nền trắng, chữ đổi sang trắng khi ô đủ tối.
const shade = (t: number) => `rgb(${[29, 78, 216].map((c) => Math.round(255 + (c - 255) * t)).join(",")})`;

function gridNode(c: GridCard): Node {
  const top = Math.max(...c.cells.flat());
  const cell = 76;
  const head = (label: string) => box({ width: cell, height: 42, alignItems: "center", justifyContent: "center", fontSize: 28, fontWeight: 700, color: MUTED }, label);
  const percent = (p: number) => (p < 0.005 ? "<1" : String(Math.round(p * 100)));
  return frame(c.league, c.tagline,
    box({ justifyContent: "space-between", alignItems: "center" },
      box({ flexDirection: "column", width: 570 },
        box({ fontSize: nameSize(c.title) - 6, fontWeight: 700, lineHeight: 1.15 }, c.title),
        box({ marginTop: 12, fontSize: 28, color: MUTED }, c.when),
        box({ marginTop: 36, fontSize: 28, color: MUTED }, c.bestLabel),
        box({ fontSize: 76, fontWeight: 700 }, c.best),
        box({ marginTop: 26, fontSize: 24, color: MUTED }, c.rows),
        box({ fontSize: 24, color: MUTED }, c.columns)),
      box({ flexDirection: "column" },
        box({}, head(""), ...c.cells[0]!.map((_, a) => head(String(a)))),
        ...c.cells.map((row, h) => box({},
          box({ width: cell, height: cell, alignItems: "center", justifyContent: "center", fontSize: 28, fontWeight: 700, color: MUTED }, String(h)),
          ...row.map((p) => box({ width: cell - 4, height: cell - 4, margin: 2, borderRadius: 8, alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 600, background: shade(p / top), color: p / top > 0.55 ? "#ffffff" : INK }, `${percent(p)}%`)))))));
}

export async function renderCard(card: Card): Promise<Buffer> {
  const node = card.kind === "grid" ? gridNode(card) : card.kind === "match" ? matchNode(card) : card.kind === "league" ? leagueNode(card) : card.kind === "team" ? teamNode(card) : card.kind === "finance" ? financeNode(card) : siteNode(card);
  const image = new ImageResponse(node as never, { ...CARD_SIZE, fonts: FONTS });
  return Buffer.from(await image.arrayBuffer());
}
