import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Fully dynamic app: dummy caches are enough. No R2/KV/ISR needed.
export default defineCloudflareConfig();
