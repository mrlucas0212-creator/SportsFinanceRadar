import type { Locale } from "./i18n.ts";

/**
 * Tên gọi khác của đội và giải: tên tắt, tên quen miệng, biệt danh. Soạn tay, mỗi tên phải là cách gọi phổ biến thật; không chắc thì không ghi.
 * Khoá là `teams.slug_en` hoặc `competitions.slug_en`. `any`: dùng ở cả hai ngôn ngữ; `vi`, `en`: chỉ hiện ở ngôn ngữ đó.
 * Tìm kiếm nhận mọi tên bất kể ngôn ngữ. Cổng của bài máy soạn không đọc bảng này: bài vẫn phải gọi đội bằng tên trên trang.
 * Một tên có thể thuộc nhiều đội (The Blues): ô tìm hiện cả các đội.
 */
type Names = { any?: string[]; vi?: string[]; en?: string[] };

export const TEAM_ALIASES: Record<string, Names> = {
  // Ngoại hạng Anh
  arsenal: { vi: ["Pháo thủ"], en: ["The Gunners"] },
  "aston-villa": { any: ["Villa"], en: ["The Villans"] },
  chelsea: { any: ["The Blues"] },
  everton: { any: ["The Toffees"] },
  fulham: { any: ["The Cottagers"] },
  liverpool: { any: ["The Kop"], vi: ["Lữ đoàn đỏ"], en: ["The Reds"] },
  "manchester-city": { any: ["Man City", "The Citizens"], vi: ["Man xanh"] },
  "manchester-united": { any: ["Man Utd"], vi: ["MU", "Quỷ đỏ"], en: ["Man U", "The Red Devils"] },
  "newcastle-united": { vi: ["Chích chòe"], en: ["The Magpies"] },
  sunderland: { vi: ["Mèo đen"], en: ["The Black Cats"] },
  "tottenham-hotspur": { any: ["Spurs"], vi: ["Gà trống"] },
  "hull-city": { en: ["The Tigers"] },
  "leeds-united": { any: ["Leeds"] },
  "ipswich-town": { any: ["Ipswich"], en: ["The Tractor Boys"] },
  "nottingham-forest": { any: ["Forest"], en: ["Nottm Forest"] },
  "crystal-palace": { any: ["Palace"], vi: ["Đại bàng"], en: ["The Eagles"] },
  "brighton-hove-albion": { any: ["Brighton"], en: ["The Seagulls"] },
  brentford: { vi: ["Bầy ong"], en: ["The Bees"] },
  bournemouth: { any: ["AFC Bournemouth"], en: ["The Cherries"] },
  "coventry-city": { any: ["Coventry"], en: ["The Sky Blues"] },
  // La Liga
  "athletic-club": { any: ["Athletic Bilbao"], vi: ["Bilbao"] },
  "club-atletico-de-madrid": { any: ["Atletico Madrid", "Atleti"] },
  "rcd-espanyol-de-barcelona": { any: ["Espanyol"] },
  "fc-barcelona": { any: ["Barca", "Blaugrana"] },
  "real-madrid-cf": { any: ["Real Madrid", "Los Blancos"], vi: ["Kền kền trắng"] },
  "real-betis-balompie": { any: ["Betis"] },
  "real-sociedad-de-futbol": { any: ["La Real"] },
  "villarreal-cf": { vi: ["Tàu ngầm vàng"], en: ["The Yellow Submarine"] },
  "valencia-cf": { any: ["Los Che"], vi: ["Bầy dơi"] },
  "rc-celta-de-vigo": { any: ["Celta Vigo"] },
  "rc-deportivo-la-coruna": { any: ["Depor"] },
  "real-racing-club-de-santander": { any: ["Racing Santander"] },
  // Serie A
  "ac-milan": { any: ["Rossoneri"] },
  "acf-fiorentina": { any: ["La Viola"] },
  "as-roma": { any: ["Giallorossi"] },
  "atalanta-bc": { any: ["La Dea"] },
  "fc-internazionale-milano": { any: ["Inter Milan", "Nerazzurri"] },
  juventus: { any: ["Juve"], vi: ["Bà đầm già"], en: ["The Old Lady"] },
  "ss-lazio": { any: ["Biancocelesti"] },
  "ssc-napoli": { any: ["Partenopei"] },
  // Bundesliga
  "1-fc-koln": { any: ["Cologne", "FC Koln"] },
  "borussia-dortmund": { any: ["BVB"] },
  "fc-bayern-munchen": { any: ["Bayern Munich"], vi: ["Hùm xám"] },
  "hamburger-sv": { any: ["Hamburg"] },
  "sv-werder-bremen": { any: ["Werder"] },
  "borussia-monchengladbach": { any: ["Gladbach"] },
  // Ligue 1
  "olympique-de-marseille": { any: ["OM"] },
  "olympique-lyonnais": { any: ["Lyon", "OL"] },
  "paris-saint-germain": { any: ["PSG", "Paris SG"] },
  "stade-rennais-fc-1901": { any: ["Rennes"] },
  // Cúp C1 và các giải khác
  "sporting-clube-de-portugal": { any: ["Sporting Lisbon"] },
  "galatasaray-sk": { any: ["Gala"] },
  psv: { any: ["PSV Eindhoven"] },
  "sk-slavia-praha": { any: ["Slavia Prague"] },
  "fk-shakhtar-donetsk": { any: ["Shakhtar"] },
  "pae-aek": { any: ["AEK Athens"] },
  "fk-bodo-glimt": { any: ["Bodo Glimt"] }, // chữ ø không bỏ dấu được nên phải ghi
  "wolverhampton-wanderers": { any: ["Wolves"], vi: ["Bầy sói"] },
  "west-ham-united": { vi: ["Búa tạ"], en: ["The Hammers"] },
  "west-bromwich-albion": { en: ["The Baggies"] },
  southampton: { any: ["The Saints"] },
  middlesbrough: { any: ["Boro"] },
  portsmouth: { any: ["Pompey"] },
  "norwich-city": { en: ["The Canaries"] },
  "swansea-city": { en: ["The Swans"] },
  "sheffield-united": { en: ["The Blades"] },
  "birmingham-city": { any: ["The Blues"] },
  az: { any: ["AZ Alkmaar"] },
  nec: { any: ["NEC Nijmegen"] },
  "sport-lisboa-e-benfica": { any: ["Benfica"] },
  "vitoria-sc": { any: ["Vitória Guimarães"] },
  "ca-mineiro": { any: ["Atlético Mineiro"] },
  "ca-paranaense": { any: ["Athletico Paranaense"] },
  "rb-bragantino": { any: ["Red Bull Bragantino"] },
};

export const LEAGUE_ALIASES: Record<string, Names> = {
  "premier-league": { any: ["Premier League", "EPL"], vi: ["Ngoại hạng Anh", "NHA"] },
  "la-liga": { vi: ["Giải vô địch Tây Ban Nha", "VĐQG Tây Ban Nha"] },
  "serie-a": { vi: ["VĐQG Ý", "VĐQG Italia"] },
  bundesliga: { vi: ["VĐQG Đức"] },
  "ligue-1": { vi: ["VĐQG Pháp"] },
  championship: { vi: ["Hạng nhất Anh"], en: ["EFL Championship"] },
  eredivisie: { vi: ["VĐQG Hà Lan"] },
  "primeira-liga": { any: ["Liga Portugal"], vi: ["VĐQG Bồ Đào Nha"] },
  brasileirao: { any: ["Brazil Serie A"], vi: ["VĐQG Brazil"] },
  "champions-league": { any: ["UCL", "UEFA Champions League"], vi: ["Cúp C1", "C1"] },
};

const all = (n: Names | undefined) => [...(n?.any ?? []), ...(n?.vi ?? []), ...(n?.en ?? [])];
/** Mọi tên gọi, dùng để tìm: người đọc trang tiếng Việt vẫn có thể gõ "gunners". */
export const teamAliases = (slug: string) => all(TEAM_ALIASES[slug]);
export const leagueAliases = (key: string) => all(LEAGUE_ALIASES[key]);

const same = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Tên hiện trên trang đội: đúng ngôn ngữ, bỏ tên đã có sẵn trong tên chính ("Leeds" của Leeds United). */
export function shownAliases(slug: string, locale: Locale, name: string): string[] {
  const n = TEAM_ALIASES[slug];
  return [...(n?.any ?? []), ...(n?.[locale] ?? [])].filter((a) => !same(name).includes(same(a)));
}
