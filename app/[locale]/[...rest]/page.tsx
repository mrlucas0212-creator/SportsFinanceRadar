import { notFound } from "next/navigation";

// Bắt mọi đường dẫn lạ để trang 404 dùng chung khung giao diện.
export default function CatchAll() {
  notFound();
}
