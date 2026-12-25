const SIZE = { sm: "h-6 w-[1.4rem] text-[7px] leading-none", md: "h-7 w-[1.6rem] text-[0.56rem]", lg: "h-14 w-[3.2rem] text-sm", xl: "h-[4.5rem] w-[4.1rem] text-lg" } as const;
const PX = { sm: 24, md: 28, lg: 56, xl: 72 } as const;

/**
 * Huy hiệu đội. Có ảnh chính thức (football-data.org cấp, chủ trang đã xin phép) thì trỏ thẳng tới ảnh của nguồn;
 * chưa có thì vẽ mã ba chữ trong hình khiên. Chỉ để nhận diện bằng mắt: tên đội luôn đứng cạnh, nên trình đọc màn hình bỏ qua.
 */
/** `plate`: đặt ảnh trên nền sáng bo góc, cho biểu trưng giải màu tối không chìm vào nền tối. */
export function crest(team: { code?: string | null; crest?: string | null }, size: keyof typeof SIZE = "md", plate = false) {
  if (team.crest) {
    // Ảnh nhỏ của bên thứ ba: dùng thẻ img thường, không qua bộ tối ưu ảnh của máy chủ; không gửi địa chỉ trang đang xem.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={team.crest} alt="" aria-hidden="true" width={PX[size]} height={PX[size]} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={`crest shrink-0 object-contain ${plate ? "crest-plate" : ""}`} style={{ width: PX[size], height: PX[size] }} />;
  }
  if (!team.code) return null;
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 place-items-center rounded-t-md rounded-b-[45%] bg-neutral-900 pb-0.5 font-bold tracking-wide text-white ${SIZE[size]}`}>
      {team.code}
    </span>
  );
}
