import type { BranchRelation, Element } from "../packages/mystic/fallback/can-chi.ts";
import type { Athlete } from "../packages/mystic/sports/athletes.ts";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "./i18n.ts";

const PATHS: Record<Locale, string> = { vi: "/vi/la-so-fan", en: "/en/fan-chart" };
export const fanPath = (locale: Locale) => PATHS[locale];
export const fanAlternates = (locale: Locale) => ({
  canonical: PATHS[locale],
  languages: { ...Object.fromEntries(LOCALES.map((l) => [l, PATHS[l]])), "x-default": PATHS[DEFAULT_LOCALE] },
});

/** Mỗi số có hai vế: hợp ở đâu, vấp ở đâu. Không khen chê, không đoán tương lai. */
export type Trait = { name: string; fit: string; trip: string };

type FanText = {
  title: string;
  intro: string;
  privacy: string;
  day: string;
  month: string;
  year: string;
  months: string[];
  submit: string;
  invalid: string;
  yours: string;
  number: string;
  otherNumber: (n: number) => string;
  fit: string;
  trip: string;
  sign: string;
  signName: (branch: number, stem: string, branchName: string) => string;
  napAm: (name: string, element: Element) => string;
  tetNote: string;
  personalYear: (year: number) => string;
  withAthlete: (name: string) => string;
  noLink: string;
  inStep: string;
  inStepNone: string;
  offBeat: string;
  offBeatNote: string;
  born: (iso: string) => string;
  sameNumber: (n: number) => string;
  relation: (r: BranchRelation, mine: number, theirs: number) => string | null;
  sports: Record<Athlete["sport"], string>;
  card: string;
  cardAlt: string;
  cardNote: string;
  download: string;
  share: string;
  source: string;
  disclaimer: string;
  numbers: Record<number, Trait>;
  elements: Record<Element, string>;
  years: Record<number, string>;
};

const VI_ANIMALS = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
const EN_ANIMALS = ["Rat", "Buffalo", "Tiger", "Cat", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const TEXT: Record<Locale, FanText> = {
  vi: {
    title: "Lá số fan",
    intro: "Nhập ngày sinh để xem bạn là kiểu cổ động viên nào, và vận động viên nào cùng nhịp với bạn.",
    privacy: "Ngày sinh được tính ngay trên máy bạn, không gửi đi và không lưu lại.",
    day: "Ngày",
    month: "Tháng",
    year: "Năm",
    months: Array.from({ length: 12 }, (_, i) => String(i + 1)),
    submit: "Xem lá số",
    invalid: "Ngày này không có trong lịch hoặc chưa tới. Bạn kiểm tra lại nhé.",
    yours: "Lá số của bạn",
    number: "Số chủ đạo",
    otherNumber: (n) => `Cộng một lượt mọi chữ số thì ra ${n}. Hai cách đều phổ biến; ở đây dùng cách rút gọn ngày, tháng, năm rồi mới cộng.`,
    fit: "Hợp ở đâu",
    trip: "Vấp ở đâu",
    sign: "Tuổi",
    signName: (_, stem, branch) => `${stem} ${branch}`,
    napAm: (name) => `Nạp âm ${name}`,
    tetNote: "Tuổi tính theo mùng 1 Tết Việt Nam.",
    personalYear: (y) => `Chủ đề năm ${y}`,
    withAthlete: (name) => `Bạn và ${name}`,
    noLink: "Theo tập quán, hai tuổi này không hợp cũng không xung, và hai số chủ đạo khác nhau.",
    inStep: "Cùng nhịp với bạn",
    inStepNone: "Trong danh sách hiện có chưa ai trùng số hay hợp tuổi với bạn.",
    offBeat: "Khác nhịp",
    offBeatNote: "Khác nhịp không có nghĩa là không hợp để hâm mộ: nhiều người mê đúng kiểu chơi trái với mình.",
    born: (iso) => `Sinh ${iso.split("-").reverse().map(Number).join("/")}`,
    sameNumber: (n) => `cùng số chủ đạo ${n}`,
    relation: (r, a, b) =>
      ({
        same: `cùng tuổi ${VI_ANIMALS[a]}`,
        tam_hop: `${VI_ANIMALS[a]} và ${VI_ANIMALS[b]} thuộc bộ tam hợp`,
        luc_hop: `${VI_ANIMALS[a]} và ${VI_ANIMALS[b]} là cặp lục hợp`,
        xung: `${VI_ANIMALS[a]} và ${VI_ANIMALS[b]} là cặp lục xung`,
        hai: `${VI_ANIMALS[a]} và ${VI_ANIMALS[b]} là cặp lục hại`,
        none: null,
      })[r],
    sports: { football: "bóng đá", basketball: "bóng rổ", tennis: "quần vợt", running: "điền kinh" },
    card: "Thẻ ảnh của bạn",
    cardAlt: "Thẻ ảnh tóm tắt lá số fan",
    cardNote: "Thẻ không ghi ngày sinh, nhưng người xem có thể đoán năm sinh từ tuổi can chi.",
    download: "Tải thẻ ảnh",
    share: "Chia sẻ",
    source: "Ngày sinh vận động viên: Wikidata. Các vận động viên không liên kết với trang này.",
    disclaimer: "Để giải trí. Thần số và can chi là tập quán, không phải khoa học và không dự đoán kết quả thi đấu.",
    numbers: {
      1: { name: "Người mở lối", fit: "Bạn chọn đội theo ý mình, không chờ đám đông, và thích người dám tự kết thúc pha bóng.", trip: "Khi đội chơi thận trọng, bạn dễ sốt ruột và muốn thay cả đội hình sau một hiệp." },
      2: { name: "Người giữ nhịp", fit: "Bạn để ý đường chuyền trước bàn thắng và người lùi về bọc lót cho đồng đội.", trip: "Khi nhóm bạn cãi nhau vì tỉ số, bạn dễ giấu ý kiến thật của mình." },
      3: { name: "Người khuấy động", fit: "Bạn biến buổi xem trận thành cuộc vui, nhớ biệt danh, bài hát và chuyện bên lề.", trip: "Trận nhạt là bạn cầm điện thoại, và hay lỡ đúng bàn duy nhất." },
      4: { name: "Người xây nền", fit: "Bạn quý hàng thủ chắc, giáo án rõ và đội tiến bộ từng mùa.", trip: "Đội đổi sơ đồ liên tục làm bạn khó chịu, kể cả khi cách mới có kết quả." },
      5: { name: "Người săn bất ngờ", fit: "Bạn xem được nhiều môn, thích phản công nhanh và những trận đảo chiều.", trip: "Theo một đội suốt mùa dài là thử thách; giữa mùa bạn dễ rẽ sang giải khác." },
      6: { name: "Người của gia đình", fit: "Bạn gắn với đội như người nhà, nhớ cả cầu thủ dự bị và người đã giải nghệ.", trip: "Bạn dễ ôm nỗi buồn thua trận quá lâu và bênh đội cả lúc đội chơi dở." },
      7: { name: "Người đọc trận", fit: "Bạn xem lại băng hình, soi khoảng trống và thích hiểu vì sao hơn là chỉ biết tỉ số.", trip: "Mải phân tích, đôi khi bạn quên mất phần vui đơn giản của trận đấu." },
      8: { name: "Người ham cúp", fit: "Bạn thích trận lớn, áp lực lớn và những đội biết thắng khi cần.", trip: "Mùa giải trắng tay dễ làm bạn quên những bước tiến nhỏ của đội." },
      9: { name: "Người rộng lòng", fit: "Bạn vỗ tay được cho cả đối thủ chơi đẹp và yêu câu chuyện phía sau vận động viên.", trip: "Bạn dễ thất vọng khi thần tượng cư xử không như mình nghĩ." },
      11: { name: "Người bắt sóng", fit: "Bạn cảm được lúc trận đấu đổi chiều và truyền cảm hứng cho người xem cùng.", trip: "Bạn dễ căng thẳng theo từng pha bóng, xem xong mệt như vừa ra sân." },
      22: { name: "Người vẽ đường dài", fit: "Bạn nhìn đội theo chu kỳ nhiều năm: lò đào tạo, cách mua người, triết lý chơi.", trip: "Kế hoạch dài làm bạn khó tận hưởng một trận thắng bình thường cuối tuần." },
      33: { name: "Người nâng đỡ", fit: "Bạn luôn ở lại với đội lúc khó và kéo người mới vào cùng yêu môn này.", trip: "Lo cho không khí chung quá nhiều, bạn dễ quên trận nào mình thật sự muốn xem." },
    },
    elements: {
      Kim: "Kim gợi sự gọn và dứt khoát: một cú dứt điểm, một điểm giao bóng ăn ngay.",
      Mộc: "Mộc gợi sự lớn dần: tài năng trẻ, đội bóng trưởng thành qua từng mùa.",
      Thủy: "Thủy gợi sự linh hoạt: đổi hướng, luồn lách và tìm khe hở.",
      Hỏa: "Hỏa gợi nhiệt: khán đài nóng, pha tăng tốc và cảm xúc dâng cao.",
      Thổ: "Thổ gợi sự vững: hàng thủ kiên nhẫn và những buổi tập đều đặn.",
    },
    years: {
      1: "Bắt đầu: thử theo một môn hoặc một giải bạn chưa từng xem.",
      2: "Đồng hành: tìm một người xem cùng, trận nào cũng hay hơn.",
      3: "Thể hiện: viết, vẽ hay kể về đội của bạn cho người khác nghe.",
      4: "Nếp quen: tập đều một môn, đi theo trọn một mùa giải.",
      5: "Đổi gió: đi xem một trận trực tiếp ở nơi mới.",
      6: "Chăm sóc: rủ người nhà cùng chơi hoặc cùng xem.",
      7: "Tìm hiểu: học chiến thuật, đọc lại lịch sử đội bóng.",
      8: "Mục tiêu: đặt một mốc tập luyện rõ ràng và theo tới cùng.",
      9: "Khép lại: nhìn lại một chặng hâm mộ và cất giữ điều đáng nhớ.",
    },
  },
  en: {
    title: "Fan chart",
    intro: "Enter your birth date to see what kind of fan you are and which athletes move to your beat.",
    privacy: "Your birth date is worked out on this device. It is never sent or saved.",
    day: "Day",
    month: "Month",
    year: "Year",
    months: EN_MONTHS,
    submit: "Show my chart",
    invalid: "That date doesn't exist or hasn't happened yet. Please check it.",
    yours: "Your chart",
    number: "Life path number",
    otherNumber: (n) => `Adding every digit in one go gives ${n}. Both methods are common; this chart reduces day, month and year first, then adds them.`,
    fit: "Where it clicks",
    trip: "Where it trips",
    sign: "Zodiac sign",
    signName: (i) => `Year of the ${EN_ANIMALS[i]}`,
    napAm: (_, e) => `Element: ${{ Kim: "Metal", Mộc: "Wood", Thủy: "Water", Hỏa: "Fire", Thổ: "Earth" }[e]}`,
    tetNote: "This is the Vietnamese zodiac, counted from Tết. It has a Cat and a Buffalo where the Chinese one has a Rabbit and an Ox.",
    personalYear: (y) => `Your theme for ${y}`,
    withAthlete: (name) => `You and ${name}`,
    noLink: "By tradition these two signs neither pair nor clash, and your life path numbers differ.",
    inStep: "In step with you",
    inStepNone: "Nobody on our current list shares your number or pairs with your sign.",
    offBeat: "Off your beat",
    offBeatNote: "That's no reason not to be a fan. Plenty of people love a style that is nothing like their own.",
    born: (iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      return `Born ${EN_MONTHS[m! - 1]!.slice(0, 3)} ${d}, ${y}`;
    },
    sameNumber: (n) => `same life path number, ${n}`,
    relation: (r, a, b) =>
      ({
        same: `both born in a ${EN_ANIMALS[a]} year`,
        tam_hop: `${EN_ANIMALS[a]} and ${EN_ANIMALS[b]} belong to the same harmony trio`,
        luc_hop: `${EN_ANIMALS[a]} and ${EN_ANIMALS[b]} are a traditional pair`,
        xung: `${EN_ANIMALS[a]} and ${EN_ANIMALS[b]} sit opposite each other`,
        hai: `${EN_ANIMALS[a]} and ${EN_ANIMALS[b]} are traditionally at odds`,
        none: null,
      })[r],
    sports: { football: "football", basketball: "basketball", tennis: "tennis", running: "athletics" },
    card: "Your card",
    cardAlt: "Image card summarising your fan chart",
    cardNote: "The card leaves out your birth date, though your sign hints at the year.",
    download: "Download card",
    share: "Share",
    source: "Athletes' birth dates: Wikidata. The athletes have no connection to this site.",
    disclaimer: "Just for fun. Numerology and the zodiac are traditions, not science, and they don't predict results.",
    numbers: {
      1: { name: "The Trailblazer", fit: "You pick your team without asking the crowd, and you love a player who takes the shot.", trip: "Cautious football tests you. One flat half and you'd change the whole line-up." },
      2: { name: "The Rhythm Keeper", fit: "You notice the pass before the pass, and the teammate who tracks back to cover.", trip: "When friends argue over a result, you tend to keep your real opinion to yourself." },
      3: { name: "The Spark", fit: "Match day is a party with you around: the nicknames, the songs, the stories.", trip: "A dull game sends you to your phone, usually just before the only goal." },
      4: { name: "The Builder", fit: "You admire a solid back line, a clear plan and a side that improves each season.", trip: "Constant changes of system bother you, even when they work." },
      5: { name: "The Upset Hunter", fit: "You'll watch any sport, and you live for fast breaks and late turnarounds.", trip: "One team for one long season is hard work. By midwinter you're watching another league." },
      6: { name: "The Family Fan", fit: "Your team is family, right down to the bench players and the retired ones.", trip: "You carry a defeat for days, and defend the team even when it played badly." },
      7: { name: "The Match Reader", fit: "You rewatch the tape, look for the space and care more about why than about the score.", trip: "Deep in the analysis, you can miss the plain fun of the game." },
      8: { name: "The Trophy Chaser", fit: "Big games and big pressure suit you, and so do teams that win when it counts.", trip: "A season without silverware can hide the progress your team did make." },
      9: { name: "The Big Heart", fit: "You applaud a good opponent and love the story behind the athlete.", trip: "It stings when a hero turns out to be less than you imagined." },
      11: { name: "The Antenna", fit: "You feel a match turning before it does, and everyone around you catches it.", trip: "You live every play so hard that you finish as tired as the players." },
      22: { name: "The Long Planner", fit: "You see a club in cycles: the academy, the recruitment, the way it wants to play.", trip: "With your eye on five years from now, an ordinary weekend win can pass you by." },
      33: { name: "The Supporter", fit: "You stay when times are hard, and you bring new people into the sport.", trip: "Busy looking after everyone's mood, you forget which game you wanted to watch." },
    },
    elements: {
      Kim: "Metal suggests something clean and decisive: one finish, one ace.",
      Mộc: "Wood suggests growth: young talent, a team maturing season by season.",
      Thủy: "Water suggests flexibility: changing direction and finding the gap.",
      Hỏa: "Fire suggests heat: a loud stand, a burst of pace, feelings running high.",
      Thổ: "Earth suggests steadiness: a patient defence and training that never skips a day.",
    },
    years: {
      1: "Beginnings: follow a sport or league you've never watched.",
      2: "Company: find someone to watch with. Every game gets better.",
      3: "Expression: write, draw or talk about your team.",
      4: "Routine: train regularly, and follow one season from start to finish.",
      5: "Change of scene: see a live game somewhere new.",
      6: "Care: get the family playing or watching together.",
      7: "Study: learn some tactics and read up on your club's history.",
      8: "Targets: set one clear training goal and see it through.",
      9: "Closing a chapter: look back on your years as a fan and keep the best of them.",
    },
  },
};

export const fanText = (locale: Locale) => TEXT[locale];
