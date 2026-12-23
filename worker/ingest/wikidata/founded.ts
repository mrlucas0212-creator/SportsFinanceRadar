import { TEAM_QIDS } from "./teams.ts";

/** Một dòng kết quả SPARQL: một câu lạc bộ, một phát biểu "ngày thành lập" (P571). `precision` 9 là chính xác tới năm, 11 là tới ngày. */
export type FoundedRow = { club: string; year: number; precision: number };
export type TeamFounded = { team_slug: string; team_key: string; year: number };

const ENDPOINT = "https://query.wikidata.org/sparql";

export function foundedQuery(qids: string[]): string {
  return `SELECT ?club ?date ?prec WHERE {
  VALUES ?club { ${qids.map((q) => `wd:${q}`).join(" ")} }
  ?club p:P571 ?st . ?st psv:P571 ?v ; wikibase:rank ?rank .
  ?v wikibase:timeValue ?date ; wikibase:timePrecision ?prec .
  FILTER(?rank != wikibase:DeprecatedRank)
}`;
}

type Cell = { value: string } | undefined;

export function parseFounded(body: unknown): FoundedRow[] {
  const bindings = (body as { results?: { bindings?: Record<string, Cell>[] } }).results?.bindings;
  if (!Array.isArray(bindings)) throw new Error("Wikidata trả kết quả không đúng dạng");
  return bindings.flatMap((b) => {
    const year = Number(b.date?.value.slice(0, 4));
    const precision = Number(b.prec?.value);
    const club = b.club?.value.slice(b.club.value.lastIndexOf("/") + 1) ?? "";
    // Chỉ nhận mốc chính xác tới năm trở lên, và năm hợp lý với một câu lạc bộ bóng đá.
    return club && Number.isInteger(year) && precision >= 9 && year >= 1850 && year <= 2100 ? [{ club, year, precision }] : [];
  });
}

/**
 * Năm thành lập của một câu lạc bộ. Wikidata thường ghi nhiều mốc cho đội từng giải thể rồi lập lại (Fiorentina 1926 và 2002,
 * Parma 1913 và 2015): lấy mốc sớm nhất, là năm câu lạc bộ và người hâm mộ vẫn tính. Chỉ lấy năm; ngày tháng trên Wikidata không đều.
 */
export const pickYear = (rows: FoundedRow[]): number | null => (rows.length === 0 ? null : Math.min(...rows.map((r) => r.year)));

export function teamFounded(rows: FoundedRow[], teams = TEAM_QIDS): { founded: TeamFounded[]; missing: string[] } {
  const founded: TeamFounded[] = [];
  const missing: string[] = [];
  for (const [team_slug, team_key] of Object.entries(teams)) {
    const year = pickYear(rows.filter((r) => r.club === team_key));
    if (year === null) missing.push(team_slug);
    else founded.push({ team_slug, team_key, year });
  }
  return { founded, missing };
}

/** Một lần gọi cho tất cả các đội. */
export async function fetchFoundedRows(fetcher: typeof fetch = fetch, teams = TEAM_QIDS): Promise<{ rows: FoundedRow[]; raw: unknown; query: string }> {
  const query = foundedQuery([...new Set(Object.values(teams))]);
  const res = await fetcher(ENDPOINT, {
    method: "POST",
    headers: { accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded", "user-agent": "sports-data-bot/1.0" },
    body: new URLSearchParams({ query }).toString(),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Wikidata trả ${res.status}`);
  const raw: unknown = await res.json();
  return { rows: parseFounded(raw), raw, query };
}
