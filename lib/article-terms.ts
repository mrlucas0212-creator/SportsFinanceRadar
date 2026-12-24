import { TERMS, type Term } from "./glossary.ts";
import type { Locale } from "./i18n.ts";

/** Thuật ngữ của thư viện có xuất hiện trong bài, theo thứ tự gặp trước. Chỉ khớp nguyên từ, không phân biệt hoa thường. */
export function termsIn(locale: Locale, texts: readonly string[], limit = 6): Term[] {
  const flat = ` ${texts.join(" ").normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}]+/u).join(" ")} `;
  return TERMS.map((term) => ({ term, at: flat.indexOf(` ${term[locale].term.normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}]+/u).join(" ")} `) }))
    .filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).slice(0, limit).map((x) => x.term);
}
