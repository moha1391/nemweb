// Creates (or updates) the superadmin from ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD
// in .env, and the built-in add-ons. Safe to run more than once.
//   bun run db:seed
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "../src/server/db";
import { hashPassword, passwordProblem, verifyPassword } from "../src/server/auth/crypto";

const username = process.env.ADMIN_USERNAME?.trim();
const password = process.env.ADMIN_PASSWORD;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || (username ? `${username}@admin.nemweb.local` : undefined);

if (!username || !password || !email) {
  console.error("Sæt ADMIN_USERNAME, ADMIN_EMAIL og ADMIN_PASSWORD i .env (se .env.example).");
  process.exit(1);
}
const problem = passwordProblem(password);
if (problem || password.length < 14) {
  console.error(`ADMIN_PASSWORD er ikke godkendt: superadmin-kodeordet skal være mindst 14 tegn (det er ${password.length}).`);
  process.exit(1);
}

const db = await getDb();
const [existing] = await db.select().from(schema.users).where(sql`lower(${schema.users.username}) = ${username.toLowerCase()}`);
if (existing) {
  if (existing.role !== "superadmin") {
    console.error(`Brugernavnet "${username}" tilhører en kunde. Vælg et andet ADMIN_USERNAME.`);
    process.exit(1);
  }
  // The server runs this on every start, so an unchanged admin is left alone (and stays logged in).
  if (existing.email === email && (await verifyPassword(password, existing.passwordHash))) {
    console.log(`Superadmin "${username}" er uændret.`);
  } else {
    const passwordHash = await hashPassword(password);
    await db.update(schema.users).set({ email, passwordHash, failedLogins: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(schema.users.id, existing.id));
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, existing.id));
    console.log(`Superadmin "${username}" opdateret (kodeord sat fra .env, eksisterende sessioner logget ud).`);
  }
} else {
  await db.insert(schema.users).values({ username, email, passwordHash: await hashPassword(password), role: "superadmin", emailVerifiedAt: new Date(), name: "Superadmin" });
  console.log(`Superadmin "${username}" oprettet.`);
}

await db
  .insert(schema.addons)
  .values({ id: "chat_support", name: "AI-chat på din side", description: "AI-chat på din hjemmeside, der svarer ud fra dit indhold, med overdragelse til dig.", monthlyPriceOre: 9900 })
  .onConflictDoNothing();
console.log("Tilkøbsmoduler klar.");
process.exit(0);
