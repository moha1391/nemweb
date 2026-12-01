// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { postgresUrl } from "@/server/db";
import { clientIp } from "@/server/request";

describe("deployment helpers", () => {
  it("strips libpq-only parameters from hosted Postgres URLs", () => {
    const url = postgresUrl("postgresql://u:p%40ss@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require");
    expect(url).toBe("postgresql://u:p%40ss@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require");
  });

  it("takes the client IP from the proxy, not from what the client sent", () => {
    // The client forged 1.1.1.1; the proxy appended the real address last.
    expect(clientIp(undefined, "1.1.1.1, 203.0.113.9", "10.0.0.2")).toBe("203.0.113.9");
    expect(clientIp(undefined, undefined, "10.0.0.2")).toBe("10.0.0.2");
    expect(clientIp("198.51.100.4", "1.1.1.1", "10.0.0.2")).toBe("198.51.100.4");
    // Two proxies in a row: the client is the second entry from the end.
    expect(clientIp(undefined, "6.6.6.6, 203.0.113.9, 172.68.1.1", "10.0.0.2", 2)).toBe("203.0.113.9");
  });
});

describe("security headers and errors", () => {
  it("adds the security headers, HSTS only over https, and keeps the admin out of frames", async () => {
    const { withSecurityHeaders } = await import("@/server");
    const page = withSecurityHeaders(new Request("https://nemweb.dk/site/salon"), new Response("ok"));
    expect(page.headers.get("x-content-type-options")).toBe("nosniff");
    expect(page.headers.get("strict-transport-security")).toContain("max-age");
    expect(page.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    const admin = withSecurityHeaders(new Request("http://admin.nemweb.dk/"), new Response("ok"));
    expect(admin.headers.get("x-frame-options")).toBe("DENY");
    expect(admin.headers.get("strict-transport-security")).toBeNull();
  });

  it("hides database errors from the browser but keeps our own messages", async () => {
    const { publicError } = await import("@/start");
    const { HttpError } = await import("@/server/request");
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((publicError(new Error('relation "users" does not exist')) as Error).message).not.toContain("users");
    const own = new HttpError(403, "Ingen adgang.");
    expect(publicError(own)).toBe(own);
    expect((publicError(new Error(JSON.stringify([{ message: "Skriv dit navn." }]))) as Error).message).toBe("Skriv dit navn.");
    quiet.mockRestore();
  });
});
