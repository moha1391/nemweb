// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { diagnoseStock, isDownloadLocation, searchStock, trackDownload } from "@/server/stock";
import { imagesInUse, type Site } from "@/lib/site";

const apiPhoto = (id: string) => ({
  id,
  width: 4000,
  height: 3000,
  color: "#aabbcc",
  alt_description: "en frisørsalon",
  description: null,
  urls: { raw: `https://images.unsplash.com/photo-${id}?ixid=abc`, small: `https://images.unsplash.com/photo-${id}?w=400` },
  links: { download_location: `https://api.unsplash.com/photos/${id}/download?ixid=abc` },
  user: { name: "Anna Berg", username: "annaberg" },
});

afterEach(() => {
  delete process.env["UNSPLASH_ACCESS_KEY"];
});

describe("Unsplash photo bank", () => {
  it("keeps the key on the server, hotlinks Unsplash's URLs and credits the photographer", async () => {
    process.env["UNSPLASH_ACCESS_KEY"] = "test-key";
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(`${url} ${(init?.headers as Record<string, string>)["Authorization"]}`);
      return new Response(JSON.stringify({ results: [apiPhoto("a1"), apiPhoto("b2")] }));
    }) as typeof fetch;
    const photos = await searchStock("Hair Salon", 1, fake);
    expect(calls[0]).toContain("query=hair%20salon");
    expect(calls[0]).toContain("Client-ID test-key");
    expect(photos[0]).toMatchObject({
      url: "https://images.unsplash.com/photo-a1?ixid=abc&w=1600&q=80&fm=jpg&fit=max",
      credit: { name: "Anna Berg", url: "https://unsplash.com/@annaberg?utm_source=nemweb&utm_medium=referral" },
    });
    // Cached: the demo limit is 50 requests an hour.
    await searchStock("hair salon", 1, fake);
    expect(calls).toHaveLength(1);
  });

  it("only ever calls Unsplash's own download endpoint", async () => {
    expect(isDownloadLocation("https://api.unsplash.com/photos/a1/download?ixid=abc")).toBe(true);
    expect(isDownloadLocation("https://evil.example/photos/a1/download")).toBe(false);
    expect(isDownloadLocation("http://api.unsplash.com/photos/a1/download")).toBe(false);
    expect(isDownloadLocation("https://api.unsplash.com/me")).toBe(false);
    process.env["UNSPLASH_ACCESS_KEY"] = "test-key";
    let called = 0;
    const fake = (async () => { called++; return new Response("{}"); }) as typeof fetch;
    expect(await trackDownload("http://169.254.169.254/latest/meta-data", fake)).toBe(false);
    expect(await trackDownload("https://api.unsplash.com/photos/a1/download?ixid=abc", fake)).toBe(true);
    expect(called).toBe(1);
  });

  it("is off without a key", async () => {
    await expect(searchStock("x")).rejects.toThrow(/ikke slået til/);
  });

  it("credits only photos the site still shows", () => {
    const site = { sections: [{ id: "1", type: "hero", heading: "", body: "", image: "u1" }, { id: "2", type: "gallery", heading: "", body: "", images: ["u2"] }] } as unknown as Site;
    expect([...imagesInUse(site)]).toEqual(["u1", "u2"]);
  });
});

describe("photo bank check in admin", () => {
  it("says when the key is missing", async () => {
    expect(await diagnoseStock()).toMatchObject({ configured: false });
  });

  it("trims a pasted key, never returns it, and passes on Unsplash's own error", async () => {
    process.env["UNSPLASH_ACCESS_KEY"] = "abcdefghijklmnop\n";
    let auth = "";
    const res = await diagnoseStock(async (_u, init) => {
      auth = String((init?.headers as Record<string, string>)["Authorization"]);
      return new Response(JSON.stringify({ errors: ["OAuth error: The access token is invalid"] }), { status: 401 });
    });
    expect(auth).toBe("Client-ID abcdefghijklmnop");
    expect(res).toMatchObject({ configured: true, ok: false, status: 401 });
    expect(res.keyHint).toBe("abcd… (16 tegn, mellemrum eller linjeskift fjernet)");
    expect(res.message).toContain("Access Key");
    expect(res.message).toContain("The access token is invalid");
    expect(JSON.stringify(res)).not.toContain("efghijklmnop");
  });

  it("reports the remaining requests when it works", async () => {
    process.env["UNSPLASH_ACCESS_KEY"] = "test-key";
    const res = await diagnoseStock(async () => new Response("{}", { status: 200, headers: { "X-Ratelimit-Remaining": "48", "X-Ratelimit-Limit": "50" } }));
    expect(res).toMatchObject({ ok: true, remaining: "48", limit: "50", message: "Fotobanken virker." });
  });
});
