import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

// Trang dùng `revalidate` theo thời gian: bản dựng sẵn nằm trong KV, hàng đợi Durable Object làm mới khi hết hạn.
// Cả hai đều có trong gói miễn phí của Cloudflare và không cần thẻ thanh toán (R2 thì cần).
export default defineCloudflareConfig({ incrementalCache: kvIncrementalCache, queue: doQueue });
