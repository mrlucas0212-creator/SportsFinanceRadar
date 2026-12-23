const SIZE = { sm: "h-6 w-[1.4rem] text-[7px] leading-none", md: "h-7 w-[1.6rem] text-[0.56rem]", lg: "h-14 w-[3.2rem] text-sm" } as const;

/**
 * Huy hiệu đội tự vẽ: mã ba chữ trong hình khiên. Dùng khi chưa có huy hiệu chính thức của đội.
 * Chỉ để nhận diện bằng mắt: tên đội luôn đứng cạnh, nên trình đọc màn hình bỏ qua.
 */
export function crest(code: string | null | undefined, size: keyof typeof SIZE = "md") {
  if (!code) return null;
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center rounded-t-md rounded-b-[45%] bg-neutral-900 pb-0.5 font-bold tracking-wide text-white ${SIZE[size]}`}>
      {code}
    </span>
  );
}
