import { BANNED, strayNumbers, type Lang } from "../article-check.ts";
import { CLICHES } from "./article.ts";
import { canTie, type TableFigure } from "../rich.ts";

/**
 * Lỗi chỉ ra ngay trong câu đang viết. Cùng luật với bộ kiểm trước khi đăng, chỉ thêm vị trí để gạch chân. Hàm thuần.
 * `text`: chữ của một đoạn; con số đã gắn với bảng dữ kiện thay bằng một ký tự giữ chỗ nên không bao giờ bị bắt.
 */
export type Flag = { from: number; to: number; kind: "number" | "banned" | "cliche" | "name"; message: string };
export function flagsOf(text: string, facts: readonly { label?: string; value: string; live?: unknown }[], lang: Lang): Flag[] {
  const labels = facts.flatMap((f) => (f.label && f.value.trim() ? [f.label] : [])), stray = (rows: typeof facts) => strayNumbers(text, rows.map((f) => f.value), labels);
  const unknown = new Set(stray(facts).map((s) => s.from));
  // Số chỉ có ở dòng tự cập nhật mà gõ tay thì mai kia sẽ cũ.
  const out: Flag[] = stray(facts.filter((f) => !f.live)).map((s) => ({ ...s, kind: "number", message: unknown.has(s.from) ? "Số này chưa có trong bảng dữ kiện." : "Số này tự cập nhật ở bảng dữ kiện, gõ tay thì sẽ cũ. Gắn nó với bảng." }));
  const find = (phrases: readonly string[], kind: Flag["kind"], message: string) => {
    for (const p of phrases) for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${p}(?![\\p{L}\\p{N}])`, "giu"))) out.push({ from: m.index, to: m.index + m[0].length, kind, message });
  };
  find(BANNED[lang], "banned", "Cụm từ cấm: bài không được hứa kết quả hay mời đặt tiền.");
  find(CLICHES[lang], "cliche", "Cụm văn mẫu. Thay bằng một điều cụ thể.");
  if (lang === "vi") find(["mô hình"], "name", "Trên trang, hệ thống dự báo gọi là Radar AI.");
  return out.sort((a, b) => a.from - b.from);
}

const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Bảng so sánh hai đội dựng từ bảng dữ kiện: mỗi hàng là một cặp nhãn chỉ khác tên đội; mọi ô số đều gắn với bảng. */
export function compareTable(facts: readonly { label: string; value: string }[], pair: readonly [string, string] | null, lang: Lang): TableFigure | null {
  if (!pair) return null;
  const [home, away] = pair, by = new Map(facts.map((f) => [f.label.trim(), f.value.trim()]));
  const rows = [...by].flatMap(([label, value]): string[][] => {
    if (!label.includes(home) || label.includes(away) || !canTie(label) || !value) return [];
    const other = label.replace(home, away);
    if (!by.get(other)) return [];
    const at = label.search(new RegExp(`(của |for )?${quote(home)}`)), bare = `${label.slice(0, at)} ${label.slice(at).replace(/^(của |for )/, "").slice(home.length)}`.replace(/\s+/g, " ").trim();
    return [[bare.charAt(0).toUpperCase() + bare.slice(1), `{{${label}}}`, `{{${other}}}`]];
  }).slice(0, 12);
  return rows.length < 2 ? null : { kind: "table", title: lang === "vi" ? `${home} và ${away} qua các con số` : `${home} and ${away} by the numbers`, head: [lang === "vi" ? "Chỉ số" : "Figure", home, away], rows };
}
