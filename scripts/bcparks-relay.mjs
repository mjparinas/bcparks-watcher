#!/usr/bin/env node
/**
 * Residential-IP relay for BC Parks fetches.
 *
 * Cloudflare / Vercel egress is often 403'd by Azure WAF. This process runs on
 * a trusted machine and forwards GET requests to camping.bcparks.ca only.
 *
 *   BCPARKS_RELAY_SECRET=... npm run relay
 *
 * The Worker calls GET /fetch?url=<camping.bcparks.ca url>
 * with Authorization: Bearer <secret>.
 */
import http from "node:http";

const PORT = Number(process.env.BCPARKS_RELAY_PORT || 8788);
const HOST = process.env.BCPARKS_RELAY_HOST || "127.0.0.1";
const SECRET = process.env.BCPARKS_RELAY_SECRET || "";
const ALLOWED_HOST = "camping.bcparks.ca";

const UPSTREAM_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-CA,en;q=0.9",
  Origin: "https://camping.bcparks.ca",
  Referer: "https://camping.bcparks.ca/create-booking/results",
};

function unauthorized(res) {
  res.writeHead(401, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Unauthorized" }));
}

function badRequest(res, message) {
  res.writeHead(400, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: message }));
}

function isAllowedTarget(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname === ALLOWED_HOST;
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" });
      res.end();
      return;
    }

    const incoming = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    if (incoming.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (incoming.pathname !== "/fetch") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
      return;
    }

    if (SECRET) {
      const auth = req.headers.authorization || "";
      if (auth !== `Bearer ${SECRET}`) {
        unauthorized(res);
        return;
      }
    }

    const target = incoming.searchParams.get("url") || "";
    if (!isAllowedTarget(target)) {
      badRequest(res, "url must be an https://camping.bcparks.ca/ URL");
      return;
    }

    const upstream = await fetch(target, {
      headers: UPSTREAM_HEADERS,
      redirect: "manual",
    });
    const body = Buffer.from(await upstream.arrayBuffer());
    const headers = {
      "Content-Type":
        upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    };
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) headers["Retry-After"] = retryAfter;

    res.writeHead(upstream.status, headers);
    res.end(body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Relay failed";
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: message }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    `BC Parks relay listening on http://${HOST}:${PORT} (allowlist: ${ALLOWED_HOST})`,
  );
});
