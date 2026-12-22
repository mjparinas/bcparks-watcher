export type HostingTarget = "local" | "vercel" | "cloudflare";

export function isVercelRuntime(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
}

export function isCloudflareRuntime(): boolean {
  return (
    process.env.HOSTING === "cloudflare" ||
    Boolean(process.env.CF_WORKER) ||
    Boolean(process.env.CF_PAGES)
  );
}

export function hostingTarget(): HostingTarget {
  if (isCloudflareRuntime()) return "cloudflare";
  if (isVercelRuntime()) return "vercel";
  return "local";
}

export function bcParksRelayConfigured(): boolean {
  return Boolean(process.env.BCPARKS_RELAY_URL);
}

/**
 * Hosted datacenter egress is blocked by BC Parks Azure WAF unless a
 * residential relay (`BCPARKS_RELAY_URL`) is configured.
 */
export function bcParksEgressLikelyBlocked(): boolean {
  if (bcParksRelayConfigured()) return false;
  // `wrangler` / OpenNext preview runs on this machine, so residential egress still works.
  if (process.env.NEXTJS_ENV === "development") return false;
  return isVercelRuntime() || isCloudflareRuntime();
}
