// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/crypto";
import { createOwnedSite, getPublishedSite } from "@/server/sites";
import { deleteImage, loadImage, saveImage, sniffImage } from "@/server/media";
import { deleteReview, importGoogleReviews, listSiteReviews, moveReview, saveReview } from "@/server/reviews";
import { anonymizeIp } from "@/server/consent";
import { siteJsonLd } from "@/lib/structured-data";
import { buildSite, type Review, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";
import { normalizeDesign, sampleDesign } from "@/lib/design/dna";

const wizard: WizardData = {
  business: { name: "Bager Hansen", industry: "restaurant", description: "Brød", location: "Aarhus", phone: "12345678", email: "b@eksempel.dk" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Udtalelser"],
};

async function customer(email: string) {
  const db = await getDb();
  const [u] = await db.insert(schema.users).values({ email, passwordHash: await hashPassword("kundens-kodeord-123"), role: "customer" }).returning();
  return u!;
}

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);

beforeEach(async () => {
  await resetDbForTests();
});

describe("image uploads", () => {
  it("accepts only real raster images, judged by their bytes", () => {
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(JPG)).toBe("image/jpeg");
    expect(sniffImage(Buffer.from("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from("<html>"))).toBeNull();
  });

  it("stores, serves and deletes only the owner's images", async () => {
    const a = await customer("a@eksempel.dk");
    const b = await customer("b@eksempel.dk");
    const res = await saveImage(a.id, PNG.toString("base64"), { width: 1, height: 1 });
    expect(res.ok).toBe(true);
    const id = res.ok ? res.id : "";
    expect((await loadImage(id))?.mime).toBe("image/png");
    await deleteImage(b.id, id);
    expect(await loadImage(id)).not.toBeNull();
    await deleteImage(a.id, id);
    expect(await loadImage(id)).toBeNull();
    expect(await loadImage("../../etc/passwd")).toBeNull();
    expect((await saveImage(a.id, Buffer.from("<svg/>").toString("base64"))).ok).toBe(false);
  });
});

describe("reviews", () => {
  it("moves draft testimonials into the reviews table on save to an account", async () => {
    const a = await customer("a@eksempel.dk");
    const site = buildSite(wizard);
    const t = site.sections.find((s) => s.type === "testimonials")!;
    t.items = [{ title: "Sofie", text: "Bedste brød i byen" }];
    const row = await createOwnedSite(a.id, site);
    expect(await listSiteReviews(row.id, { includeHidden: true })).toMatchObject([{ author: "Sofie", rating: 5, source: "manual" }]);
    const doc = row.data as typeof site;
    expect(doc.sections.find((s) => s.type === "testimonials")!.items).toEqual([]);
  });

  it("lets only the owner add, hide, reorder and delete", async () => {
    const a = await customer("a@eksempel.dk");
    const b = await customer("b@eksempel.dk");
    const row = await createOwnedSite(a.id, buildSite(wizard));
    const one = (await saveReview(a.id, row.id, { author: "Ole", text: "Fin", rating: 4, hidden: false }))!;
    const two = (await saveReview(a.id, row.id, { author: "Mia", text: "Super", rating: 5, date: "2026-05-01", hidden: false }))!;
    expect(await saveReview(b.id, row.id, { author: "Spam", text: "x", rating: 1, hidden: false })).toBeNull();
    expect(await saveReview(b.id, row.id, { id: one.id, author: "Hacked", text: "x", rating: 1, hidden: false })).toBeNull();
    expect(await deleteReview(b.id, row.id, one.id)).toBe(false);
    expect(await moveReview(a.id, row.id, two.id, -1)).toBe(true);
    expect((await listSiteReviews(row.id, { includeHidden: true })).map((r) => r.author)).toEqual(["Mia", "Ole"]);
    await saveReview(a.id, row.id, { id: one.id, author: "Ole", text: "Fin", rating: 4, hidden: true });
    expect((await listSiteReviews(row.id, { includeHidden: false })).map((r) => r.author)).toEqual(["Mia"]);
    expect(await deleteReview(a.id, row.id, one.id)).toBe(true);
  });

  it("imports Google reviews through the Places API and replaces them on re-import", async () => {
    process.env["GOOGLE_PLACES_API_KEY"] = "test-key";
    const a = await customer("a@eksempel.dk");
    const row = await createOwnedSite(a.id, buildSite(wizard));
    let asked = "";
    const fake = (async (url: string, init?: RequestInit) => {
      asked = `${url} ${(init?.headers as Record<string, string>)["X-Goog-FieldMask"]}`;
      return new Response(JSON.stringify({ reviews: [{ name: "places/x/reviews/1", rating: 5, text: { text: "Top" }, authorAttribution: { displayName: "Lars" }, publishTime: "2026-03-02T10:00:00Z" }] }));
    }) as typeof fetch;
    expect(await importGoogleReviews(a.id, row.id, "ChIJabcdefghij", fake)).toBe(1);
    expect(await importGoogleReviews(a.id, row.id, "ChIJabcdefghij", fake)).toBe(1);
    expect(asked).toContain("places/ChIJabcdefghij");
    expect(asked).toContain("reviews");
    expect(await listSiteReviews(row.id, { includeHidden: true })).toMatchObject([{ author: "Lars", source: "google", date: "2026-03-02" }]);
    delete process.env["GOOGLE_PLACES_API_KEY"];
  });
});

describe("public site, schema.org and consent", () => {
  it("only shows published sites", async () => {
    const a = await customer("a@eksempel.dk");
    const row = await createOwnedSite(a.id, buildSite(wizard));
    expect(await getPublishedSite(row.slug)).toBeNull();
    const db = await getDb();
    await db.update(schema.sites).set({ status: "published" }).where(eq(schema.sites.id, row.id));
    expect((await getPublishedSite(row.slug))?.business.name).toBe("Bager Hansen");
  });

  it("marks up own reviews only and cannot be broken out of", () => {
    const site = buildSite(wizard);
    const reviews: Review[] = [
      { id: "1", author: "Sofie", text: "</script><script>alert(1)</script>", rating: 5, source: "manual" },
      { id: "2", author: "Lars", text: "Fra Google", rating: 3, source: "google" },
    ];
    const json = siteJsonLd(site, reviews, "/site/x");
    expect(json).not.toContain("</script>");
    const data = JSON.parse(json);
    expect(data["@type"]).toBe("LocalBusiness");
    expect(data.aggregateRating).toMatchObject({ ratingValue: 5, reviewCount: 1 });
    expect(data.review).toHaveLength(1);
  });

  it("shortens IP addresses before they are hashed", () => {
    expect(anonymizeIp("203.0.113.77")).toBe("203.0.113.0");
    expect(anonymizeIp("2001:db8:abcd:12:1:2:3:4")).toBe("2001:db8:abcd::");
  });

  it("gives every design a reviews layout without changing existing seeds", () => {
    const d = sampleDesign({ industry: "restaurant" }, "seed-1").design;
    expect(["featured", "carousel", "grid"]).toContain(d.reviewsLayout);
    const { reviewsLayout: _r, ...old } = d;
    expect(normalizeDesign(old, "x").reviewsLayout).toBe("featured");
  });
});
