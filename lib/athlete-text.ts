import type { BranchRelation } from "../packages/mystic/fallback/can-chi.ts";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";

const BASE: Record<Locale, string> = { vi: "/vi/van-dong-vien", en: "/en/athletes" };
export const athletePath = (locale: Locale, slug?: string) => (slug ? `${BASE[locale]}/${slug}` : BASE[locale]);
export const athleteAlternates = (locale: Locale, slug?: string) => ({
  canonical: athletePath(locale, slug),
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, athletePath(l, slug)])), "x-default": athletePath(DEFAULT_LOCALE, slug) },
});

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_ANIMALS = ["Rat", "Buffalo", "Tiger", "Cat", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
type Day = { year: number; month: number; day: number };

type AthleteText = {
  title: string;
  intro: string;
  description: (name: string, sport: string, born: string | null) => string;
  date: (d: Day) => string;
  shortDate: (d: Day) => string;
  dataLayer: string;
  born: string;
  age: string;
  sport: string;
  source: string;
  noStats: string;
  goals: { title: string; season: string; goals: string; played: string; perMatch: string; penalties: (n: number) => string; note: (date: string | null) => string };
  unknownBirth: string;
  noMystic: string;
  minor: string;
  mysticLayer: string;
  mysticLabel: string;
  sign: string;
  number: string;
  numberNote: (n: number, words: string) => string;
  week: (branch: number, branchName: string) => string;
  weekNote: string;
  today: string;
  dayName: (stem: string, branch: string, index: number) => string;
  relation: Record<BranchRelation, string>;
  limits: string;
  compare: (name: string) => string;
  unaffiliated: string;
  keywords: Record<number, string>;
};

const TEXT: Record<Locale, AthleteText> = {
  vi: {
    title: "Vận động viên",
    intro: "Hồ sơ từng vận động viên: số liệu có nguồn ở trên, lớp huyền học để giải trí ở dưới, luôn tách riêng.",
    description: (name, sport, born) => born ? `${name}, ${sport}, sinh ${born}: tuổi, con giáp, số chủ đạo và các ngày hợp tuổi trong tuần.` : `Hồ sơ ${name}, ${sport}.`,
    date: (d) => `${d.day}/${d.month}/${d.year}`,
    shortDate: (d) => `${d.day}/${d.month}`,
    dataLayer: "Số liệu",
    born: "Ngày sinh",
    age: "Tuổi",
    sport: "Môn",
    source: "Nguồn ngày sinh",
    goals: {
      title: "Bàn thắng theo mùa", season: "Mùa", goals: "Bàn", played: "Trận", perMatch: "Bàn mỗi trận", penalties: (n) => `${n} phạt đền`,
      note: (d) => `Chỉ tính giải vô địch quốc gia, theo danh sách ghi bàn của football-data.org${d ? `, mùa này cập nhật ${d}` : ""}. Số trận tính cả lần vào sân từ ghế dự bị. Mùa không có trong bảng là mùa trang chưa có số, không phải mùa không ghi bàn.`,
    },
    noStats: "Chưa có số liệu từng trận của vận động viên: Sports Finance Radar đang chờ nguồn dữ liệu được phép dùng.",
    unknownBirth: "Chưa có nguồn",
    minor: "Cầu thủ chưa đủ 18 tuổi: trang chỉ hiện tuổi, không hiện ngày sinh và không có lớp huyền học.",
    noMystic: "Chưa có ngày sinh kèm nguồn nên trang không tính lớp huyền học.",
    mysticLayer: "Huyền học",
    mysticLabel: "Để giải trí. Không phải số liệu, không dự đoán phong độ hay kết quả.",
    sign: "Tuổi",
    number: "Số chủ đạo",
    numberNote: (n, words) => `Theo thần số, số ${n} gắn với: ${words}. Đây là tập quán chung cho mọi người có số này, không mô tả con người thật của vận động viên.`,
    week: (_, name) => `7 ngày tới với tuổi ${name}`,
    weekNote: "So chi của từng ngày với chi năm sinh, theo tập quán ngày hợp tuổi và ngày xung tuổi.",
    today: "Hôm nay",
    dayName: (stem, branch) => `Ngày ${stem} ${branch}`,
    relation: { same: "Trùng chi tuổi", tam_hop: "Tam hợp", luc_hop: "Lục hợp", xung: "Lục xung", hai: "Lục hại", none: "Không có quan hệ đặc biệt" },
    limits: "Giới hạn: không có giờ sinh nên không lập được lá số đầy đủ; mọi thứ ở đây chỉ tính từ ngày sinh.",
    compare: (name) => `Bạn và ${name} có cùng nhịp không?`,
    unaffiliated: "Vận động viên không liên kết với trang này.",
    keywords: {
      1: "khởi xướng, tự quyết", 2: "phối hợp, lắng nghe", 3: "biểu đạt, hứng khởi", 4: "kỷ luật, bền bỉ", 5: "linh hoạt, ưa thay đổi", 6: "trách nhiệm, gắn bó",
      7: "quan sát, phân tích", 8: "tham vọng, bản lĩnh", 9: "bao dung, nhìn rộng", 11: "trực giác, truyền cảm hứng", 22: "tầm nhìn dài, xây dựng lớn", 33: "nâng đỡ, dẫn dắt",
    },
  },
  en: {
    title: "Athletes",
    intro: "A profile for each athlete: sourced facts on top, a mystic layer for fun underneath, always kept apart.",
    description: (name, sport, born) => born ? `${name}, ${sport}, born ${born}: age, zodiac sign, life path number and this week's matching days.` : `Profile of ${name}, ${sport}.`,
    date: (d) => `${EN_MONTHS[d.month - 1]} ${d.day}, ${d.year}`,
    shortDate: (d) => `${EN_MONTHS[d.month - 1]} ${d.day}`,
    dataLayer: "Data",
    born: "Born",
    age: "Age",
    sport: "Sport",
    source: "Birth date source",
    goals: {
      title: "Goals by season", season: "Season", goals: "Goals", played: "Played", perMatch: "Per match", penalties: (n) => `${n} ${n === 1 ? "penalty" : "penalties"}`,
      note: (d) => `Domestic league only, from the football-data.org scoring lists${d ? `, this season updated ${d}` : ""}. Appearances include those off the bench. A season missing from the table is one the site has no figures for, not a season without goals.`,
    },
    noStats: "No per-match statistics yet: Sports Finance Radar is waiting on a data source it is allowed to use.",
    unknownBirth: "No source yet",
    minor: "This player is under 18, so the page shows only their age, with no birth date and no mystic layer.",
    noMystic: "There is no sourced birth date, so this page leaves the mystic layer out.",
    mysticLayer: "Mystic layer",
    mysticLabel: "Just for fun. This is not data and does not predict form or results.",
    sign: "Zodiac sign",
    number: "Life path number",
    numberNote: (n, words) => `In numerology, ${n} is linked with: ${words}. That is the tradition for everyone with this number, not a description of the athlete.`,
    week: (i) => `The next 7 days for a ${EN_ANIMALS[i]}`,
    weekNote: "Each day's zodiac animal set against the birth-year animal, the traditional way of telling matching days from clashing ones.",
    today: "Today",
    dayName: (_, __, i) => `${EN_ANIMALS[i]} day`,
    relation: { same: "Same animal", tam_hop: "Harmony trio", luc_hop: "Traditional pair", xung: "Opposite", hai: "At odds", none: "No special link" },
    limits: "Limits: without a birth time there is no full chart; everything here comes from the birth date alone.",
    compare: (name) => `Are you in step with ${name}?`,
    unaffiliated: "The athlete has no connection to this site.",
    keywords: {
      1: "initiative, independence", 2: "teamwork, listening", 3: "expression, enthusiasm", 4: "discipline, endurance", 5: "adaptability, love of change", 6: "responsibility, loyalty",
      7: "observation, analysis", 8: "ambition, nerve", 9: "generosity, the wider view", 11: "intuition, inspiration", 22: "long vision, building big", 33: "support, guidance",
    },
  },
};

export const athleteText = (locale: Locale) => TEXT[locale];
