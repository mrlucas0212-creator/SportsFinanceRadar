/** Kiểu dữ liệu chuẩn hoá mà mọi nhà cung cấp phải trả về. Tầng trên chỉ biết các kiểu này. */
export type MatchStatus = "scheduled" | "live" | "halftime" | "finished" | "postponed" | "cancelled";

/** Khoá luôn là mã của nhà cung cấp. Tên chỉ để người duyệt đọc, không dùng để ghép: cùng một đội có thể có nhiều cách viết. */
export type ProviderRef = { key: string; name: string };

export type NormalizedMatch = {
  provider_key: string;
  competition: ProviderRef;
  season_key: string;
  round: string | null;
  home: ProviderRef;
  away: ProviderRef;
  venue: ProviderRef | null;
  kickoff_at: string;
  /** false: nguồn mới biết ngày dự kiến, `kickoff_at` mang giờ tạm. Không hiện giờ, không khoá dự đoán. */
  kickoff_confirmed: boolean;
  status: MatchStatus;
  minute: number | null;
  /** Tỉ số cuối, tính cả hiệp phụ, không tính luân lưu. */
  score: { home: number; away: number } | null;
  /** Tỉ số sau 90 phút: đầu vào của Radar Index và mô hình. */
  score_90: { home: number; away: number; /** Tỉ số hiệp một, khi nguồn có. Đi cùng tỉ số 90 phút để không cần cột riêng. */ half?: { home: number; away: number } } | null;
};

export type NormalizedEvent = {
  minute: number;
  extra_minute: number | null;
  type: "goal" | "own_goal" | "penalty" | "yellow" | "red" | "sub";
  team_key: string;
  player: { key: string | null; name: string } | null;
};

export type NormalizedLineup = {
  team_key: string;
  formation: string | null;
  coach: ProviderRef | null;
  players: { key: string | null; name: string; number: number | null; is_starter: boolean }[];
};

/** `raw` được lưu nguyên vào `raw_payloads` trước khi dùng `data`. */
export type Fetched<T> = { endpoint: string; params: Record<string, string>; raw: unknown; data: T };

export interface FootballProvider {
  readonly name: string;
  matchesBySeason(competitionKey: string, seasonKey: string): Promise<Fetched<NormalizedMatch[]>>;
  /** `date` dạng YYYY-MM-DD theo giờ Việt Nam. */
  matchesByDate(date: string): Promise<Fetched<NormalizedMatch[]>>;
  matchDetail(matchKey: string): Promise<Fetched<{ match: NormalizedMatch; events: NormalizedEvent[]; lineups: NormalizedLineup[] }>>;
}

/** Danh sách cầu thủ một đội đăng ký trong mùa. `born` dạng YYYY-MM-DD; nguồn không có thì null, không đoán. */
/** Một dòng trong danh sách ghi bàn của giải. `penalties` là số bàn từ phạt đền, nằm trong `goals`. */
export type NormalizedScorer = { player_key: string; team_key: string; played: number; goals: number; assists: number | null; penalties: number | null };

export type NormalizedSquad = {
  /** `code`: mã ba chữ của đội (ARS), nếu nguồn có. */
  team: ProviderRef & { short_name: string | null; code?: string | null; /** Đường dẫn huy hiệu do nguồn cấp, nếu có. */ crest?: string | null };
  players: { key: string; name: string; position: "goalkeeper" | "defender" | "midfielder" | "forward" | null; born: string | null; nationality: string | null }[];
};
