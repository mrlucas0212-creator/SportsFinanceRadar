/**
 * Kiểm kho Kiến thức song ngữ từ sitemap của trang thật: mỗi mục nên có bản ở ngôn ngữ kia, khai bằng hreflang.
 * Trả về các điều đáng báo (rỗng là ổn). Đây là cảnh báo cho người biên tập, không phải trang hỏng.
 */
export function kbParity(sitemapXml: string): string[] {
  const blocks = sitemapXml.split("<url>").slice(1);
  const entries = blocks.flatMap((b) => {
    const loc = /<loc>([^<]+)<\/loc>/.exec(b)?.[1] ?? "";
    const m = /\/(vi\/kien-thuc|en\/knowledge)\/([^/<]+)$/.exec(loc);
    return m ? [{ lang: m[1]!.startsWith("vi") ? "vi" : "en", slug: m[2]!, paired: /hreflang="(vi|en)"/.test(b) }] : [];
  });
  const count = (lang: string) => entries.filter((e) => e.lang === lang).length;
  const out: string[] = [];
  if (count("vi") !== count("en")) out.push(`Kho Kiến thức lệch ngôn ngữ: ${count("vi")} mục tiếng Việt, ${count("en")} mục tiếng Anh.`);
  const lone = entries.filter((e) => !e.paired);
  if (lone.length > 0) out.push(`${lone.length} mục Kiến thức chưa có bản ngôn ngữ kia: ${lone.slice(0, 5).map((e) => `${e.lang}/${e.slug}`).join(", ")}${lone.length > 5 ? "…" : ""}`);
  return out;
}
