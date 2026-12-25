/** Một kết quả tra kho tri thức (hàm `search_kb`) và cách trình bày nó trong biểu mẫu soạn bài. Hàm thuần. */
export type KbHit = {
  id: number; slug: string; lang: string; kind: "rule" | "glossary" | "method" | "insight" | "history";
  title: string; body: string; tags: string[]; confidence: "high" | "medium" | "low"; status: "draft" | "reviewed" | "published" | "deprecated";
  source_title: string | null; source_authors: string | null; source_year: number | null; locator: string | null;
};

export const KB_KIND: Record<KbHit["kind"], string> = { rule: "Điều lệ", glossary: "Thuật ngữ", method: "Phương pháp", insight: "Nhận định", history: "Lịch sử" };
export const KB_CONFIDENCE: Record<KbHit["confidence"], string> = { high: "Độ tin cao", medium: "Độ tin trung bình", low: "Độ tin thấp" };

/** Dòng dẫn nguồn để người viết ghi vào bài: "Tên nguồn (tác giả, năm), nơi dẫn". Mục không có nguồn thì rỗng. */
export function citation(h: Pick<KbHit, "source_title" | "source_authors" | "source_year" | "locator">): string {
  if (!h.source_title) return "";
  const who = [h.source_authors, h.source_year].filter((x) => x !== null && x !== "").join(", ");
  return `${h.source_title}${who ? ` (${who})` : ""}${h.locator ? `, ${h.locator}` : ""}`;
}

/** Lời nhắc khi mục chưa qua duyệt: người viết vẫn tra được nhưng phải biết nó chưa được ai kiểm. */
export const kbCaution = (h: Pick<KbHit, "status" | "confidence">): string | null =>
  h.status === "draft" ? "Mục nháp, chưa ai duyệt: đối chiếu nguồn trước khi dùng." : h.confidence === "low" ? "Độ tin thấp: chỉ dùng khi có nguồn thứ hai." : null;
