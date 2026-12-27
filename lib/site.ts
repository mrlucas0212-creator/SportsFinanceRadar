export const SITE_NAME = "Sports Finance Radar";
/** Tên ngắn dưới logo và dưới biểu tượng màn hình chính, theo bộ nhận diện Arena. "SFR" chỉ là cách gọi nội bộ, không đưa lên giao diện. */
export const SITE_SHORT = "Sports Finance";
/** Sổ cái dự đoán công khai: nhánh chỉ-thêm trên GitHub, do workflow nạp bóng đá ghi. */
export const FINANCE_LEDGER_URL = "https://github.com/mrlucas0212-creator/SportsFinanceRadar/blob/so-cai/cau-hoi-tai-chinh.csv";
export const INFLATION_LEDGER_URL = "https://github.com/mrlucas0212-creator/SportsFinanceRadar/blob/so-cai/cau-hoi-lam-phat.csv";
export const FED_LEDGER_URL = "https://github.com/mrlucas0212-creator/SportsFinanceRadar/blob/so-cai/cau-hoi-fed.csv";
export const LEDGER_URL = "https://github.com/mrlucas0212-creator/SportsFinanceRadar/blob/so-cai/du-doan.csv";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
