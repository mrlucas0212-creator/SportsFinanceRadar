/** Vận động viên dùng trong Lá số fan. `wikidata` là mã mục, xem ở https://www.wikidata.org/wiki/<mã>. */
export type Athlete = { name: string; sport: "football" | "basketball" | "tennis" | "running"; born: string; wikidata: string };

/** Phần cuối đường dẫn trang của vận động viên: chữ thường không dấu, nối bằng gạch. */
export const athleteSlug = (a: Pick<Athlete, "name">) =>
  a.name.replace(/[đĐ]/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const parseDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  return { year: year!, month: month!, day: day! };
};

/**
 * Ngày sinh lấy từ Wikidata (CC0) ngày 22/12/2026. Chỉ nhận mục có đúng một ngày sinh, chính xác tới ngày và có nguồn dẫn;
 * ai có hai ngày sinh mâu thuẫn thì không đưa vào (ví dụ Aryna Sabalenka). Coi chừng người trùng tên khi thêm.
 */
export const ATHLETES: readonly Athlete[] = [
  { name: "Aitana Bonmatí", sport: "football", born: "1998-01-18", wikidata: "Q27995553" },
  { name: "Alexia Putellas", sport: "football", born: "1994-02-04", wikidata: "Q4721366" },
  { name: "Bukayo Saka", sport: "football", born: "2001-09-05", wikidata: "Q59306386" },
  { name: "Cristiano Ronaldo", sport: "football", born: "1985-02-05", wikidata: "Q11571" },
  { name: "Erling Haaland", sport: "football", born: "2000-07-21", wikidata: "Q28967995" },
  { name: "Harry Kane", sport: "football", born: "1993-07-28", wikidata: "Q969725" },
  { name: "Huỳnh Như", sport: "football", born: "1991-11-28", wikidata: "Q24958295" },
  { name: "Jude Bellingham", sport: "football", born: "2003-06-29", wikidata: "Q66241169" },
  { name: "Kevin De Bruyne", sport: "football", born: "1991-06-28", wikidata: "Q357984" },
  { name: "Kylian Mbappé", sport: "football", born: "1998-12-20", wikidata: "Q21621995" },
  { name: "Lamine Yamal", sport: "football", born: "2007-07-13", wikidata: "Q113704154" },
  { name: "Lionel Messi", sport: "football", born: "1987-06-24", wikidata: "Q615" },
  { name: "Mohamed Salah", sport: "football", born: "1992-06-15", wikidata: "Q1354960" },
  { name: "Nguyễn Quang Hải", sport: "football", born: "1997-04-12", wikidata: "Q24689101" },
  { name: "Sam Kerr", sport: "football", born: "1993-09-10", wikidata: "Q919634" },
  { name: "Son Heung-min", sport: "football", born: "1992-07-08", wikidata: "Q439722" },
  { name: "Vinícius Júnior", sport: "football", born: "2000-07-12", wikidata: "Q28973866" },
  { name: "Virgil van Dijk", sport: "football", born: "1991-07-08", wikidata: "Q133903" },
  { name: "Caitlin Clark", sport: "basketball", born: "2002-01-22", wikidata: "Q106298476" },
  { name: "Giannis Antetokounmpo", sport: "basketball", born: "1994-12-06", wikidata: "Q8991894" },
  { name: "LeBron James", sport: "basketball", born: "1984-12-30", wikidata: "Q36159" },
  { name: "Nikola Jokić", sport: "basketball", born: "1995-02-19", wikidata: "Q17281073" },
  { name: "Stephen Curry", sport: "basketball", born: "1988-03-14", wikidata: "Q352159" },
  { name: "Victor Wembanyama", sport: "basketball", born: "2004-01-04", wikidata: "Q72941595" },
  { name: "Carlos Alcaraz", sport: "tennis", born: "2003-05-05", wikidata: "Q85518537" },
  { name: "Coco Gauff", sport: "tennis", born: "2004-03-13", wikidata: "Q39263365" },
  { name: "Iga Świątek", sport: "tennis", born: "2001-05-31", wikidata: "Q26840238" },
  { name: "Jannik Sinner", sport: "tennis", born: "2001-08-16", wikidata: "Q54812588" },
  { name: "Novak Djokovic", sport: "tennis", born: "1987-05-22", wikidata: "Q5812" },
  { name: "Eliud Kipchoge", sport: "running", born: "1984-11-05", wikidata: "Q9124" },
  { name: "Faith Kipyegon", sport: "running", born: "1994-01-10", wikidata: "Q3064656" },
  { name: "Usain Bolt", sport: "running", born: "1986-08-21", wikidata: "Q1189" },
];
