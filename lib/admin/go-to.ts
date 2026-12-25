/** Ô trong biểu mẫu ứng với từng mục chấm (`lib/admin/score.ts`) và từng nhãn của bộ kiểm. Bấm vào lời nhắc là tới đúng chỗ sửa. */
const BY_CHECK: Record<string, string> = {
  focus: "focus", title: "title", seo_title: "seo_title", seo_text: "seo_description", slug: "slug", in_title: "seo_title", in_text: "seo_description", in_slug: "slug",
  in_opening: "summary", in_heading: "sections", length: "sections", sections: "sections", paragraphs: "sections", links: "competition", in_links: "sections", visual: "sections", one_topic: "title",
  answer: "answer_box", answer_alone: "answer_box", definition: "answer_box", answer_number: "answer_box", faq: "faq", faq_answers: "faq", faq_subject: "faq",
  headings: "sections", facts: "facts", numbers: "sections", cited: "sections", sources: "sources", own_facts: "facts", author: "author", plain: "sections", measured: "sections",
};
const BY_PLACE: [RegExp, string][] = [
  [/^Tiêu đề SEO/, "seo_title"], [/^Mô tả SEO/, "seo_description"], [/^(Tiêu đề|Trùng ý)/, "title"], [/^Đường dẫn/, "slug"], [/^Tóm tắt/, "summary"], [/^Ảnh bìa/, "cover"], [/^Hộp trả lời/, "answer_box"],
  [/^Tác giả/, "author"], [/^Nguồn/, "sources"], [/^Hỏi đáp/, "faq"], [/^(Bảng dữ kiện|Dữ kiện)/, "facts"], [/^(Thân bài|Phần|Toàn bài)/, "sections"],
];
export const fieldOfCheck = (id: string): string | null => BY_CHECK[id] ?? null;
export const fieldOfPlace = (where: string): string | null => BY_PLACE.find(([re]) => re.test(where))?.[1] ?? null;

/** Mở mục đang gập, cuộn tới ô rồi đặt con trỏ vào đó. Bài đang khoá thì chỉ cuộn tới. */
export function goTo(field: string): void {
  const spot = document.querySelector<HTMLElement>(`[data-o="${field}"]`);
  if (!spot) return;
  for (let box = spot.closest("details"); box; box = box.parentElement?.closest("details") ?? null) box.open = true;
  const input = spot.matches("input,textarea,select") ? spot : (spot.querySelector<HTMLElement>("input,textarea,select,[contenteditable=true]") ?? spot.querySelector<HTMLElement>("button"));
  spot.scrollIntoView({ block: input === spot ? "center" : "start" });
  input?.focus({ preventScroll: true });
}
