import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Free-plan build: no ISR cache writes at all. Pages are pre-rendered by cron into D1 (see cf/worker.ts) and data
// comes from D1 snapshots (src/lib/store.ts), so the Next incremental cache is a no-op.
export default defineCloudflareConfig({
  incrementalCache: "dummy",
  tagCache: "dummy",
  queue: "dummy",
  enableCacheInterception: false,
});
