import type { Json } from "../packages/engine/core/result.ts";
import type { LiveTag } from "./live-facts.ts";
import type { ImageFigure } from "./rich.ts";

export type Lang = "vi" | "en";
export type Layer = "data" | "model" | "mystic";

/** `articles.body`: bài có cấu trúc, không có HTML tự do. */
export type ArticleBody = {
  answer_box: string;
  sections: { layer: Layer; heading: string; paragraphs: string[] }[];
  /** `live`: số sống của bài giải thích, trang thay bằng số mới nhất lúc mở bài (`lib/live-facts.ts`). */
  key_numbers: { label: string; value: string; fact_path: string; live?: LiveTag }[];
  faq: { q: string; a: string }[];
  /** Câu tìm kiếm chính bài nhắm tới. Không hiện cho người đọc; chỉ dùng để chấm bài. */
  focus?: string;
  /** Ảnh bìa: đầu bài, thẻ tin và thẻ chia sẻ. Đọc qua `readImage()`. */
  cover?: ImageFigure;
  /** Bài do máy soạn từ số liệu rồi người duyệt (0050). Trang bài ghi rõ điều này cho người đọc. */
  origin?: "machine";
};

export type Rejection = {
  rule: "number" | "name" | "banned_word" | "too_short" | "no_lucas_fact" | "duplicate" | "mystic_layer";
  /** Ví dụ `sections[1].paragraphs[0]`. */
  where: string;
  detail: string;
};

export type CheckInput = {
  title: string;
  body: ArticleBody;
  facts: { [key: string]: Json };
  lang: Lang;
  /** Từ điển tên riêng và thuật ngữ được phép dù không có trong gói dữ kiện. */
  glossary: string[];
  /** Toàn văn các bài đã đăng cùng ngôn ngữ, để so trùng. */
  published: string[];
  min_words: number;
  /** Phần cụm 5 từ được phép trùng với một bài đã đăng, từ 0 đến 1. */
  max_overlap: number;
};

export const BANNED: Record<Lang, string[]> = {
  vi: ["chắc thắng", "chắc chắn thắng", "kèo thơm", "nên vào", "vào tiền", "bao trúng", "ăn chắc"],
  en: ["sure win", "sure bet", "guaranteed win", "can't lose", "lock of the day", "bet on", "free money"],
};

const MYSTIC_TERMS: Record<Lang, string[]> = {
  vi: ["huyền học", "thần số", "số chủ đạo", "năm cá nhân", "can chi", "con giáp", "nạp âm", "ngũ hành", "bát tự", "tứ trụ", "kinh dịch", "quẻ", "tam hợp", "lục hợp", "tử vi", "vận hạn"],
  en: ["numerology", "life path", "personal year", "zodiac", "horoscope", "five elements", "i ching", "hexagram", "four pillars", "bazi"],
};

const COMMON_NAMES: Record<Lang, string[]> = {
  vi: ["Radar Index", "Radar AI", "AI", "Sports Finance Radar", "Sports", "Finance", "Radar", "Index", "CLB", "HLV", "FC", "VAR", "Việt Nam"],
  en: ["Radar Index", "Radar AI", "AI", "Sports Finance Radar", "Sports", "Finance", "Radar", "Index", "FC", "VAR", "I", "Vietnam", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

const fold = (s: string) => s.normalize("NFC").toLowerCase().replace(/[’‘]/g, "'");
const words = (s: string) => fold(s).match(/[\p{L}\p{N}]+(?:['.-][\p{L}\p{N}]+)*/gu) ?? [];

function hasPhrase(text: string, phrase: string): boolean {
  return ` ${words(text).join(" ")} `.includes(` ${words(phrase).join(" ")} `);
}

// --- Con số ---

export const NUMBER = /(\d+(?:[.,]\d+)*)(\s*(?:%|phần trăm\b|per ?cent\b))?/giu;

/** "1.234" và "1,234" là hàng nghìn khi nhóm sau đủ ba chữ số; còn lại dấu phẩy hay chấm là phần thập phân. */
export function numberTokens(text: string): string[] {
  return [...text.normalize("NFC").matchAll(NUMBER)].map(([, raw, percent]) => {
    const grouped = /^[1-9]\d{0,2}([.,])\d{3}(\1\d{3})*$/.test(raw!);
    const value = Number(grouped ? raw!.replace(/[.,]/g, "") : raw!.replace(",", "."));
    // "19.45.10" hay "1.2.3" không phải một số: giữ nguyên để không khớp nhầm.
    return (Number.isNaN(value) ? raw! : String(value)) + (percent ? "%" : "");
  });
}

const isProbability = (path: string[]) => /^p(_|$)/.test(path.at(-1) ?? "");

function numericForms(value: number, path: string[]): string[] {
  if (isProbability(path)) return [0, 1].map((digits) => `${Number((value * 100).toFixed(digits))}%`);
  return [0, 1, 2].map((digits) => String(Math.abs(Number(value.toFixed(digits)))));
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = MONTHS.join("|");

/** Các cách viết ngày giờ; mỗi mẫu trả về dạng chuẩn "19:15", "20/3" hoặc "20/3/2027". */
const MOMENTS: [RegExp, (g: string[]) => string][] = [
  [/\b(\d{4})-(\d{2})-(\d{2})\b/g, ([y, m, d]) => `${Number(d)}/${Number(m)}/${y}`],
  [/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/g, ([d, m, y]) => dayForm(d!, Number(m), y)],
  [/(?<![\p{L}\p{N}])(\d{1,2}) tháng (\d{1,2})(?:,? năm (\d{4}))?/giu, ([d, m, y]) => dayForm(d!, Number(m), y)],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})(?:,? (\\d{4}))?\\b`, "gi"), ([d, m, y]) => dayForm(d!, MONTHS.indexOf(m!.toLowerCase()) + 1, y)],
  [new RegExp(`\\b(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?\\b`, "gi"), ([m, d, y]) => dayForm(d!, MONTHS.indexOf(m!.toLowerCase()) + 1, y)],
  [/\b(\d{1,2})[:.](\d{2}) ?([ap])\.?m\b/gi, ([h, m, half]) => `${(Number(h) % 12) + (half!.toLowerCase() === "p" ? 12 : 0)}:${m}`],
  [/(?<![\p{L}\p{N}])(\d{1,2})(?::| ?h| ?giờ )(\d{2})(?!\d)/giu, ([h, m]) => `${Number(h)}:${m}`],
];
const dayForm = (d: string, m: number, y?: string) => `${Number(d)}/${m}${y ? `/${y}` : ""}`;

/** Tách ngày giờ ra khỏi văn bản, để số 7 trong "7 giờ tối" không làm "thắng 7 trận" thành hợp lệ. */
function extractMoments(text: string): { rest: string; moments: string[] } {
  const { rest, spots } = momentSpots(text.normalize("NFC"));
  return { rest, moments: spots.map((s) => s.form) };
}
/** Các ngày có ghi đủ năm trong một chuỗi, dạng ISO. */
export const fullDates = (text: string): string[] => extractMoments(text).moments.flatMap((f) => { const m = f.match(/^(\d+)\/(\d+)\/(\d{4})$/); return m ? [`${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`] : []; });
type Spot = { from: number; to: number; form: string };
/** Ngày giờ kèm vị trí. Chỗ đã tách thay bằng khoảng trắng cùng độ dài, nên vị trí của phần còn lại không đổi. */
function momentSpots(text: string): { rest: string; spots: Spot[] } {
  const spots: Spot[] = [];
  let rest = text;
  for (const [pattern, form] of MOMENTS) {
    rest = rest.replace(pattern, (...args) => {
      const found = String(args[0]), from = args.find((x, i) => i > 0 && typeof x === "number") as number;
      spots.push({ from, to: from + found.length, form: form(args.slice(1, 4) as string[]) });
      return " ".repeat(found.length);
    });
  }
  return { rest, spots };
}

/**
 * Con số chỉ phạm vi của một dòng dữ kiện, nằm trong nhãn chứ không trong giá trị: "5 trận gần nhất", "6 lần gặp nhau gần đây", "top 4", tỉ số "2–0" của dòng "Tỉ số dễ xảy ra nhất".
 * Câu trong bài được nhắc lại đúng cụm đó. Chỉ nhận trọn cụm: nhãn có "5 trận gần nhất" không làm "thắng 5 trận" hay "5 bàn" thành hợp lệ.
 */
const SCOPES: [RegExp, (g: string[]) => string][] = [
  [/(?<![\d.,])(\d+) trận (?:gần nhất|gần đây|vừa qua)/giu, ([n]) => `matches:${Number(n)}`],
  [/(?<![\d.,])(\d+) lần(?: gặp nhau| đối đầu)? gần (?:nhất|đây)/giu, ([n]) => `meetings:${Number(n)}`],
  [/\b(?:last|past|previous|most recent) (\d+) (?:league )?(?:matches|games)\b/gi, ([n]) => `matches:${Number(n)}`],
  [/\b(?:last|past|previous|most recent) (\d+) (?:league )?meetings\b/gi, ([n]) => `meetings:${Number(n)}`],
  [/\btop[- ](\d+)(?![\d.,]\d|\d)/gi, ([n]) => `top:${Number(n)}`],
  [/(?<![\d.,–-])(\d+)\s?[–-]\s?(\d+)(?![\d–-]|[.,]\d)/g, ([a, b]) => `score:${Number(a)}-${Number(b)}`],
];
function scopesOf(labels: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const label of labels) {
    const { rest } = momentSpots(label.normalize("NFC"));
    for (const [re, form] of SCOPES) for (const m of rest.matchAll(re)) out.add(form(m.slice(1)));
  }
  return out;
}
/** Bỏ các cụm phạm vi mà nhãn đã ghi, thay bằng khoảng trắng cùng độ dài để vị trí phần còn lại không đổi. */
function dropScopes(text: string, known: ReadonlySet<string>): string {
  if (known.size === 0) return text;
  return SCOPES.reduce((t, [re, form]) => t.replace(re, (...args) => (known.has(form(args.slice(1, 3) as string[])) ? " ".repeat(String(args[0]).length) : String(args[0]))), text);
}

/** Các con số trong câu mà bảng dữ kiện không có, kèm vị trí để ô soạn gạch chân. Cùng luật với bộ kiểm chặn đăng. */
export function strayNumbers(text: string, values: readonly string[], labels: readonly string[] = []): { from: number; to: number }[] {
  if (text !== text.normalize("NFC")) return []; // vị trí sẽ lệch; bộ kiểm chính vẫn bắt được
  const allowed = new Set(values.flatMap((v) => leafForms(v, ["facts"]))), { rest, spots } = momentSpots(text);
  const numbers = [...dropScopes(rest, scopesOf(labels)).matchAll(NUMBER)].map((m): Spot => ({ from: m.index, to: m.index + m[0].length, form: numberTokens(m[0])[0]! }));
  return [...spots, ...numbers].filter((s) => !allowed.has(s.form)).map(({ from, to }) => ({ from, to })).sort((a, b) => a.from - b.from);
}

/** Thời điểm ISO được viết theo giờ Việt Nam hoặc UTC; ngày không kèm giờ thì giữ nguyên ngày. Năm đứng riêng cũng được. */
function momentForms(iso: string): string[] {
  const dateOnly = iso.length === 10;
  return (dateOnly ? [0] : [0, 7 * 3_600_000]).flatMap((offset) => {
    const d = new Date(Date.parse(iso) + offset);
    const day = `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
    const year = String(d.getUTCFullYear());
    const time = `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
    return [day, `${day}/${year}`, year, ...(dateOnly ? [] : [time])];
  });
}

function walk(value: Json, path: string[], visit: (leaf: string | number, path: string[]) => void): void {
  if (typeof value === "string" || typeof value === "number") visit(value, path);
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, String(i)], visit));
  else if (value !== null && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, [...path, k], visit);
}

/** Mã nội bộ và địa chỉ nguồn không phải dữ kiện để viết. */
const isInternal = (path: string[]) => /^(id|.*_id|schema_version|source_url|text_key)$/.test(path.at(-1) ?? "");
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}(T|$)/.test(s);

function leafForms(leaf: string | number, path: string[]): string[] {
  if (typeof leaf === "number") return numericForms(leaf, path);
  if (isIso(leaf)) return momentForms(leaf);
  // Người viết gõ tay "26/12" hay "19:30" vào bảng dữ kiện: nhận đúng ngày giờ đó, không biến thành hai con số rời.
  const { rest, moments } = extractMoments(leaf);
  return [...moments, ...numberTokens(rest)];
}

function lookup(facts: Json, path: string): string | number | undefined {
  let node: Json | undefined = facts;
  for (const key of path.split(".")) {
    if (node === null || typeof node !== "object" || !Object.hasOwn(node, key)) return undefined;
    node = (node as { [key: string]: Json })[key];
  }
  return typeof node === "string" || typeof node === "number" ? node : undefined;
}

// --- Tên riêng ---

/** Các chuỗi từ viết hoa liền nhau. `starts` = chuỗi mở đầu câu, nơi từ đầu viết hoa chỉ vì ngữ pháp. */
function capitalisedRuns(text: string): { run: string[]; starts: boolean }[] {
  const out: { run: string[]; starts: boolean }[] = [];
  for (const sentence of text.normalize("NFC").split(/[.!?:;"“”()\n]+(?:\s+|$)|["“”()\n]/u)) {
    let run: string[] = [];
    let starts = false;
    const flush = () => {
      if (run.length) out.push({ run, starts });
      run = [];
    };
    let first = true;
    for (const piece of sentence.split(/\s+/)) {
      const word = piece.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (!word) {
        flush();
        continue;
      }
      if (/^\p{Lu}/u.test(word)) {
        if (!run.length) starts = first;
        run.push(word);
      } else flush();
      first = false;
      if (/[,–—-]$/.test(piece)) flush();
    }
    flush();
  }
  return out;
}

function nameChecker(names: string[], glossary: string[]): (run: string[]) => boolean {
  const pad = (s: string) => ` ${words(s).join(" ")} `;
  const nameList = names.map(pad);
  const terms = glossary.map((g) => words(g)).filter((w) => w.length);
  const known = (run: string[]) => run.length === 0 || nameList.some((n) => n.includes(` ${run.join(" ")} `));
  // Bỏ thuật ngữ ở hai đầu ("CLB Hà Nội" → "Hà Nội"); phần còn lại phải nằm trọn trong một tên có thật.
  const covered = (run: string[]): boolean =>
    known(run) || terms.some((t) => {
      const key = t.join(" ");
      return (
        (run.slice(0, t.length).join(" ") === key && covered(run.slice(t.length))) ||
        (run.slice(-t.length).join(" ") === key && covered(run.slice(0, -t.length)))
      );
    });
  return (run) => covered(run.flatMap((w) => words(w)));
}

// --- Trùng lặp ---

const cut = (text: string): Set<string> => {
  const w = words(text);
  return new Set(w.slice(0, Math.max(w.length - 4, 0)).map((_, i) => w.slice(i, i + 5).join(" ")));
};
/** Bài đã đăng không đổi giữa hai lần gõ phím: nhớ kết quả để trang quản trị không tách lại cả kho sau mỗi chữ. */
const remembered = new Map<string, Set<string>>();
function shinglesOfPublished(text: string): Set<string> {
  const old = remembered.get(text);
  if (old) return old;
  if (remembered.size >= 400) remembered.clear();
  const fresh = cut(text);
  remembered.set(text, fresh);
  return fresh;
}

function overlap(mine: Set<string>, other: Set<string>): number {
  if (mine.size === 0) return 0;
  let shared = 0;
  for (const s of mine) if (other.has(s)) shared += 1;
  return shared / mine.size;
}

/** Dữ kiện chỉ Lucas có: Index, xác suất của mô hình, tình thế và sự kiện phái sinh. */
const LUCAS_FACT = /^(model\.|stakes\.|derived_facts\.|teams\.(home|away)\.index(_rank)?$)/;

/**
 * Bộ kiểm tự động trước khi bài tới người duyệt. Danh sách rỗng nghĩa là qua.
 * Không bắt được: số viết bằng chữ ("ba trận"), và con số có thật nhưng gán nhầm ý. Hai loại này thuộc phần người duyệt.
 */
export function checkArticle(input: CheckInput): Rejection[] {
  const { title, body, facts, lang, glossary, published, min_words, max_overlap } = input;
  const out: Rejection[] = [];
  const reject = (rule: Rejection["rule"], where: string, detail: string) => out.push({ rule, where, detail });

  const blocks: { where: string; text: string; layer: Layer | null }[] = [
    { where: "title", text: title, layer: null },
    { where: "answer_box", text: body.answer_box, layer: null },
    ...body.sections.flatMap((s, i) => [
      { where: `sections[${i}].heading`, text: s.heading, layer: s.layer },
      ...s.paragraphs.map((text, j) => ({ where: `sections[${i}].paragraphs[${j}]`, text, layer: s.layer })),
    ]),
    ...body.key_numbers.map((k, i) => ({ where: `key_numbers[${i}].label`, text: k.label, layer: null })),
    ...body.faq.flatMap((f, i) => [
      { where: `faq[${i}].q`, text: f.q, layer: null },
      { where: `faq[${i}].a`, text: f.a, layer: null },
    ]),
  ];

  // 1. Số và tên riêng phải có trong gói dữ kiện. Số của lớp huyền học chỉ dùng được trong khối huyền học.
  const allowed = new Set<string>();
  const allowedMystic = new Set<string>();
  const names: string[] = [];
  walk(facts, [], (leaf, path) => {
    if (isInternal(path)) return;
    const target = path[0] === "mystic" ? allowedMystic : allowed;
    leafForms(leaf, path).forEach((form) => target.add(form));
    if (typeof leaf === "string" && !isIso(leaf)) names.push(leaf);
  });
  const scopes = scopesOf(body.key_numbers.filter((k) => k.value.trim()).map((k) => k.label));
  const isKnownName = nameChecker(names, [...COMMON_NAMES[lang], ...glossary]);
  for (const { where, text, layer } of blocks) {
    const { rest, moments } = extractMoments(text);
    for (const n of [...moments, ...numberTokens(dropScopes(rest, scopes))]) {
      if (!allowed.has(n) && !(layer === "mystic" && allowedMystic.has(n))) reject("number", where, n);
    }
    for (const { run, starts } of capitalisedRuns(text)) {
      if (starts && (run.length === 1 || isKnownName(run.slice(1)))) continue;
      if (!isKnownName(run)) reject("name", where, run.join(" "));
    }
  }
  body.key_numbers.forEach((k, i) => {
    const leaf = lookup(facts, k.fact_path);
    const { rest, moments } = extractMoments(k.value);
    const tokens = [...moments, ...numberTokens(rest)];
    if (leaf === undefined) reject("number", `key_numbers[${i}]`, `không có ${k.fact_path}`);
    else if (!tokens.length || !tokens.every((t) => leafForms(leaf, k.fact_path.split(".")).includes(t))) {
      reject("number", `key_numbers[${i}]`, `${k.value} khác ${k.fact_path}`);
    }
  });

  // 2. Từ cấm.
  for (const { where, text } of blocks) {
    for (const phrase of BANNED[lang]) if (hasPhrase(text, phrase)) reject("banned_word", where, phrase);
  }

  // 3. Đủ dài và có dữ kiện riêng của Lucas.
  const full = blocks.map((b) => b.text).join("\n");
  const count = words(full).length;
  if (count < min_words) reject("too_short", "body", `${count}/${min_words} từ`);
  if (!body.key_numbers.some((k) => LUCAS_FACT.test(k.fact_path) && lookup(facts, k.fact_path) !== undefined)) {
    reject("no_lucas_fact", "key_numbers", "thiếu Index, xác suất hoặc sự kiện phái sinh");
  }

  // 4. Không trùng bài đã đăng.
  const mine = cut(full);
  published.forEach((other, i) => {
    const share = overlap(mine, shinglesOfPublished(other));
    if (share > max_overlap) reject("duplicate", `published[${i}]`, `trùng ${Math.round(share * 100)}%`);
  });

  // 5. Huyền học chỉ nằm trong khối của nó, và chỉ khi gói dữ kiện có lớp này.
  const hasMystic = Array.isArray(facts.mystic) && facts.mystic.length > 0;
  for (const { where, text, layer } of blocks) {
    if (layer === "mystic") {
      if (!hasMystic) reject("mystic_layer", where, "gói dữ kiện không có lớp huyền học");
      continue;
    }
    for (const term of MYSTIC_TERMS[lang]) if (hasPhrase(text, term)) reject("mystic_layer", where, term);
  }
  return out;
}
