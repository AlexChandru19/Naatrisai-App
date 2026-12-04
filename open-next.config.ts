import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// Free-plan friendly: ISR/data cache in KV (binding NEXT_INC_CACHE_KV) fronted by the Workers Cache API,
// in-isolate queue for time-based revalidation, no tag cache (app never calls revalidateTag/revalidatePath).
// Cache interception serves cached ISR/SSG pages without booting the Next server (saves CPU).
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(kvIncrementalCache, { mode: "long-lived" }),
  queue: memoryQueue,
  enableCacheInterception: true,
});
