// Cổng vào của Worker: lớp đệm (lib/edge-cache.ts) đứng trước Next.js. `.open-next/worker.js` do `opennextjs-cloudflare build` sinh ra.
import next from "../.open-next/worker.js";
import { serve } from "../lib/edge-cache.ts";

const worker = {
  fetch(request, env, ctx) {
    return serve(request, {
      store: caches.default,
      render: (r) => next.fetch(r, env, ctx),
      version: env.VERSION?.id ?? "dev",
      home: env.SITE_HOME,
      waitUntil: (work) => ctx.waitUntil(work),
    });
  },
};

export default worker;
