/** Menu của riêng trang đang xem: nhảy tới từng phần, dính dưới thanh trên khi cuộn, cuộn ngang được trên điện thoại. Chỉ liệt kê phần thật sự có trên trang. */
export function PageJump({ label, items }: { label: string; items: readonly (readonly [shown: boolean, id: string, label: string])[] }) {
  const open = items.filter(([shown]) => shown);
  if (open.length < 2) return null;
  return (
    <nav aria-label={label} className="league-strip sticky top-(--bar) z-10 -mx-4 mt-6 overflow-x-auto border-y border-neutral-200 bg-page/95 px-4 backdrop-blur xl:-mx-6 xl:px-6">
      <ul className="-ml-3 flex gap-1 whitespace-nowrap text-sm font-semibold">
        {open.map(([, id, name]) => (
          <li key={id}>
            <a href={`#${id}`} className="flex min-h-11 items-center rounded-lg px-3 hover:text-accent">{name}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
