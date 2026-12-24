/**
 * Dấu hiệu Arena của Sports Finance Radar: đường chạy kiêm ăng-ten, tia quét chỉ vào một tín hiệu.
 * Hình vẽ lấy nguyên từ bộ nhận diện (brand/arena), không đổi góc nghiêng, khe hở hay vị trí chấm tín hiệu.
 * Màu theo giao diện: nền sáng dùng Day và Night, nền tối dùng Signal và Chalk (biến màu --c-accent và --c-ink của trang, vốn đã trùng bảng màu Arena).
 */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 100 100" className="shrink-0 overflow-visible">
      <g transform="rotate(-35 50 50)">
        <path d="M63 17H35A33 33 0 0 0 35 83H65A33 33 0 0 0 98 50" stroke="var(--c-accent)" strokeWidth="10" fill="none" />
        <path d="M53 34H35A16 16 0 0 0 35 66H65A16 16 0 0 0 81 50" stroke="var(--c-accent)" strokeWidth="8" fill="none" />
        <path d="M47.873 43.331L75.665 34.466L54.922 54.977A7 7 0 1 1 47.873 43.331Z" fill="var(--c-accent)" />
        <circle cx="88" cy="27" r="8.5" fill="var(--c-ink)" />
      </g>
    </svg>
  );
}
