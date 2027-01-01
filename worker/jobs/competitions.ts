/** Mùa đang theo dõi. `key` là khoá mùa trong provider_ids; mùa mới cần khai báo bằng migration trước. */
/** `history`: các mùa trước dùng để khởi động Radar Index. `zone`: múi giờ nơi đá, để biết trận rơi vào ngày nào. */
/** `key` = "<mã giải của nguồn>:<năm bắt đầu mùa>". Giải chưa được khai báo trong cơ sở dữ liệu thì cả lượt chạy bỏ qua nó (xem `declared`). */
/** `shared_with`: giải cúp liên giải; Radar Index tính chung một bảng với các giải này (xem `rateTogether`). Chỉ khoá dự đoán của mô hình, và chỉ khi mô hình bản chính có kết quả kiểm lại cho cúp. */
/** `ingest_only`: chỉ nạp lịch, kết quả, đội hình. Không khoá dự đoán, không mô phỏng: dùng cho giải mô hình chưa được kiểm. Trang chỉ hiện giải nào có trong `LEAGUES` (web), và chỉ lớp Số liệu. */
export type Competition = { code: string; season: string; key: string; history: readonly string[]; zone: string; ingest_only?: boolean; shared_with?: readonly string[] };
const HISTORY = ["2023", "2024", "2025"] as const;
export const COMPETITIONS: readonly Competition[] = [
  { code: "PL", season: "2026", key: "2021:2026", history: HISTORY, zone: "Europe/London" },
  { code: "PD", season: "2026", key: "2014:2026", history: HISTORY, zone: "Europe/Madrid" },
  { code: "SA", season: "2026", key: "2019:2026", history: HISTORY, zone: "Europe/Rome" },
  { code: "BL1", season: "2026", key: "2002:2026", history: HISTORY, zone: "Europe/Berlin" },
  { code: "FL1", season: "2026", key: "2015:2026", history: HISTORY, zone: "Europe/Paris" },
  { code: "CL", season: "2026", key: "2001:2026", history: HISTORY, zone: "Europe/Paris", ingest_only: true, shared_with: ["PL", "PD", "SA", "BL1", "FL1"] },
  // Championship (0035): mô hình đã kiểm riêng trên mùa 2025/26 (`lib/league-backtest.ts`) nên khoá dự đoán. Chưa khai báo điều lệ nên chưa mô phỏng cả mùa.
  { code: "ELC", season: "2026", key: "2016:2026", history: HISTORY, zone: "Europe/London" },
  // Ba giải chỉ số liệu (migration 0035): trang hiện bảng, lịch, kết quả; mô hình chưa được kiểm cho các giải này nên không khoá dự đoán, không mô phỏng.
  { code: "DED", season: "2026", key: "2003:2026", history: [], zone: "Europe/Amsterdam", ingest_only: true },
  { code: "PPL", season: "2026", key: "2017:2026", history: [], zone: "Europe/Lisbon", ingest_only: true },
  { code: "BSA", season: "2026", key: "2013:2026", history: [], zone: "America/Sao_Paulo", ingest_only: true },
];

/** Các giải đi qua mô hình: mặc định của việc khoá dự đoán, mô phỏng mùa và tính lại xác suất. */
export const MODELLED: readonly Competition[] = COMPETITIONS.filter((c) => !c.ingest_only);

/** Các giải cúp liên giải: chỉ đi qua việc khoá dự đoán của mô hình. */
export const CUPS: readonly Competition[] = COMPETITIONS.filter((c) => c.shared_with);
