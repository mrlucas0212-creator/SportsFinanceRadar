// Các chữ này không tách được bằng NFD, để nguyên thì mất hẳn chữ cái ("Ødegaard" thành "degaard").
const SPECIAL: Record<string, string> = { đ: "d", ð: "d", ø: "o", ł: "l", æ: "ae", œ: "oe", ß: "ss", þ: "th", ı: "i" };

/** Phần đường dẫn từ một tên: chữ thường không dấu, nối bằng gạch. Tên không có chữ Latin nào thì trả chuỗi rỗng. */
export const slugify = (name: string) =>
  name
    .toLowerCase()
    .replace(/[đðøłæœßþı]/g, (c) => SPECIAL[c]!)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
