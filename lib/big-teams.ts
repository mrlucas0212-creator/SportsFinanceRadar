/**
 * Đội có đông người theo dõi, theo lựa chọn của ban biên tập (không phải số liệu, không hiện trên trang).
 * Trận của các đội này luôn vào hàng chờ viết bài, kể cả khi kết quả không bất ngờ và chưa có bài nhận định.
 * Giá trị là `teams.slug_en`.
 */
export const BIG_TEAMS: ReadonlySet<string> = new Set([
  "arsenal", "chelsea", "liverpool", "manchester-city", "manchester-united", "tottenham-hotspur",
  "real-madrid-cf", "fc-barcelona", "club-atletico-de-madrid",
  "juventus", "fc-internazionale-milano", "ac-milan", "ssc-napoli",
  "fc-bayern-munchen", "borussia-dortmund",
  "paris-saint-germain", "olympique-de-marseille",
]);
export const hasBigTeam = (m: { home: { slug_en: string }; away: { slug_en: string } }) => BIG_TEAMS.has(m.home.slug_en) || BIG_TEAMS.has(m.away.slug_en);
