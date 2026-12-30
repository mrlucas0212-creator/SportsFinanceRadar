import type { ComponentProps } from "react";

/**
 * Liên kết trong trang: thẻ `<a>` thường. Trang dựng sẵn được phát như tệp tĩnh (`worker/jobs/static-pages.ts`), miễn phí và không giới hạn;
 * `next/link` thì gọi thêm dữ liệu riêng của Next qua Worker cho mỗi lần chuyển trang, tính vào hạn 100.000 lượt mỗi ngày (ESLint chặn).
 * Trình duyệt tự tải trước trang sắp mở theo `PREFETCH_RULES` trong lib/static-pages.ts.
 */
export default function Link({ href, ...props }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  return <a href={href} {...props} />;
}
