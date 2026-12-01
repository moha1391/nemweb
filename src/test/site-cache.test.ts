// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { cachedSite, forgetSites } from "@/server/site-cache";

describe("the cache of published sites", () => {
  it("keeps a site a minute, forgets it on a change, and shows the last version if the database fails", async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const load = vi.fn(async () => "v1");
    expect(await cachedSite("a", load)).toBe("v1");
    expect(await cachedSite("a", load)).toBe("v1");
    expect(load).toHaveBeenCalledTimes(1);
    // A change: read again, but what is read while it is being written is not kept.
    forgetSites();
    expect(await cachedSite("a", async () => "v2")).toBe("v2");
    vi.advanceTimersByTime(6_000);
    expect(await cachedSite("a", async () => "v3")).toBe("v3");
    expect(await cachedSite("a", async () => "never")).toBe("v3");
    // After a minute it is read again; if that fails, the last version is shown.
    vi.advanceTimersByTime(61_000);
    expect(await cachedSite("a", async () => { throw new Error("db"); })).toBe("v3");
    await expect(cachedSite("b", async () => { throw new Error("db"); })).rejects.toThrow("db");
    vi.useRealTimers();
  });
});
