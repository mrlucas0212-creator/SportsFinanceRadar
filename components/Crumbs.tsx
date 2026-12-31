import type { ReactNode } from "react";
import Link from "@/components/Link";
import type { Locale } from "@/lib/i18n";
import { breadcrumbLd, type Crumb } from "@/lib/schema";
import { SEARCH_TEXT } from "@/lib/search";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { jsonLd } from "@/lib/text";

/**
 * Đường dẫn phân cấp của một trang: phần khai cho máy tìm kiếm và phần người đọc thấy lấy từ cùng một danh sách. `trail` không gồm trang chủ, mục cuối là trang này.
 * Người đọc chỉ thấy các cấp phía trên, vì tên trang đã là tiêu đề ngay bên dưới; trang nằm ngay dưới trang chủ thì không hiện gì.
 * `ld={false}`: trang đã tự khai đường dẫn trong dữ liệu có cấu trúc của mình.
 */
export function Crumbs({ locale, trail, note, ld = true }: { locale: Locale; trail: Crumb[]; note?: ReactNode; ld?: boolean }) {
  const all = [{ name: SEARCH_TEXT[locale].nav.home, path: `/${locale}` }, ...trail], above = all.slice(0, -1);
  return (
    <>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbLd({ name: SITE_NAME, url: SITE_URL }, all) }) }} />}
      {above.length > 1 && (
        <nav aria-label="Breadcrumb" className="-mt-3 text-sm text-neutral-600">
          <ol className="flex flex-wrap items-center gap-x-2">
            {above.map((c, i) => <li key={c.path} className="flex items-center gap-x-2">{i > 0 && <span aria-hidden="true">›</span>}<Link href={c.path} className="inline-flex min-h-11 items-center font-semibold hover:underline">{c.name}</Link></li>)}
            {note && <li className="flex gap-x-2"><span aria-hidden="true">·</span>{note}</li>}
          </ol>
        </nav>
      )}
    </>
  );
}
