export type Block = { type: "heading" | "paragraph"; text: string };

/** Thân bài là chữ thuần: đoạn cách nhau một dòng trống, dòng "## " là tiêu đề mục. */
export function parseBody(body: string): Block[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((s): Block[] => {
      if (!s.startsWith("## ")) return [{ type: "paragraph", text: s }];
      const [first = "", ...rest] = s.split("\n");
      const heading: Block = { type: "heading", text: first.slice(3).trim() };
      const text = rest.join("\n").trim();
      return text ? [heading, { type: "paragraph", text }] : [heading];
    });
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** JSON-LD nằm trong <script>: chặn chuỗi "</script>" trong nội dung bài. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "long", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
}
