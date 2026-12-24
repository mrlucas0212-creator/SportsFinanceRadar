export const SITE_NAME = "Sports Finance Radar";
/** Tên viết tắt: dùng ở chỗ hẹp (đầu trang trên điện thoại, biểu tượng màn hình chính). Chỗ nào dùng cũng phải kèm tên đầy đủ cho trình đọc màn hình. */
export const SITE_SHORT = "SFR";
/** Sổ cái dự đoán công khai: nhánh chỉ-thêm trên GitHub, do workflow nạp bóng đá ghi. */
export const LEDGER_URL = "https://github.com/mrlucas0212-creator/SportsFinanceRadar/blob/so-cai/du-doan.csv";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
