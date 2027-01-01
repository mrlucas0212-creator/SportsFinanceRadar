/** Khoá lưu lựa chọn "Ẩn tỉ số" trên máy người đọc; trang Quyền riêng tư có nêu. Đoạn mã đầu trang đọc trước khi vẽ, nên tỉ số không loé lên rồi mới ẩn. */
export const SPOILER_KEY = "an-ti-so";
/** Thuộc tính trên thẻ html; kiểu dáng `score-real` và `score-mask` trong globals.css dựa vào đây. */
export const SPOILER_SCRIPT = `if(localStorage.getItem(${JSON.stringify(SPOILER_KEY)})==="1")document.documentElement.dataset.anTiSo="1";`;
