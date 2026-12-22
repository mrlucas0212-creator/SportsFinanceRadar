import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-3xl font-bold">Không tìm thấy trang</h1>
      <Link href="/" className="mt-4 inline-block font-semibold text-red-700 hover:underline">
        Về trang chủ
      </Link>
    </div>
  );
}
