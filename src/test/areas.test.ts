import { describe, expect, it } from "vitest";
import { areaFromHost, areaHref, rewriteIn, rewriteOut } from "@/lib/areas";

const u = (s: string) => new URL(s);

describe("area routing", () => {
  it("recognises the admin and portal subdomains only", () => {
    expect(areaFromHost("admin.nemweb.dk")).toBe("admin");
    expect(areaFromHost("portal.nemweb.dk")).toBe("portal");
    expect(areaFromHost("nemweb.dk")).toBeNull();
    expect(areaFromHost("localhost")).toBeNull();
  });

  it("maps subdomain paths onto the route groups and back", () => {
    expect(rewriteIn(u("https://admin.nemweb.dk/kunder"))?.pathname).toBe("/admin/kunder");
    expect(rewriteIn(u("https://portal.nemweb.dk/"))?.pathname).toBe("/portal");
    expect(rewriteOut(u("https://admin.nemweb.dk/admin/kunder"))?.pathname).toBe("/kunder");
    expect(rewriteOut(u("https://portal.nemweb.dk/portal"))?.pathname).toBe("/");
  });

  it("leaves the marketing site and local paths alone", () => {
    expect(rewriteIn(u("https://nemweb.dk/priser"))).toBeUndefined();
    expect(rewriteIn(u("http://localhost:5173/admin/kunder"))).toBeUndefined();
    expect(rewriteOut(u("http://localhost:5173/admin/kunder"))).toBeUndefined();
  });

  it("links to the subdomain in production and to the path locally", () => {
    expect(areaHref("portal", "/login", "nemweb.dk")).toBe("https://portal.nemweb.dk/login");
    expect(areaHref("portal", "/login", undefined)).toBe("/portal/login");
  });
});
