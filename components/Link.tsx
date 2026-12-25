"use client";
import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * Liên kết trong trang. Mặc định của Next là tải trước MỌI liên kết hiện trên màn hình: một lượt xem trang chủ gọi máy chủ 40 đến 70 lần,
 * trong khi gói miễn phí của Workers chỉ có 100.000 lượt mỗi ngày. Ở đây chỉ tải trước khi người đọc chạm, rê chuột hoặc chuyển tiêu điểm tới,
 * nên bấm vẫn nhanh mà mỗi lượt xem chỉ tốn một hai lượt gọi. Đừng dùng thẳng `next/link` (ESLint chặn).
 */
export default function Link({ onPointerEnter, onFocus, ...props }: ComponentProps<typeof NextLink>) {
  const [wanted, setWanted] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={wanted ? null : false}
      onPointerEnter={(e) => { setWanted(true); onPointerEnter?.(e); }}
      onFocus={(e) => { setWanted(true); onFocus?.(e); }}
    />
  );
}
