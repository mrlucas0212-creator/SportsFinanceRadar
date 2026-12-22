import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Trang dựng sẵn nằm trong tệp tĩnh của Worker và chỉ đọc: không dùng KV, R2 hay dịch vụ nào có thể tính tiền.
// Trang không tự làm mới; thay vào đó workflow dat-trang dựng và triển khai lại sau mỗi lần nạp dữ liệu.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  // Kho đệm chỉ đọc nên yêu cầu làm mới là vô ích: bỏ qua thay vì dựng lại trang rồi vứt kết quả.
  queue: () => ({ name: "khong-lam-moi", send: async () => {} }),
});
