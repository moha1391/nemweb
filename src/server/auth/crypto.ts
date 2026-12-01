// Password hashing and token helpers. Pure WebCrypto + WebAssembly, so the same code
// runs in Node locally and on Cloudflare Workers in production.
import { argon2id, argon2Verify } from "hash-wasm";

// OWASP's recommended argon2id baseline: 19 MiB memory, 2 iterations, 1 lane.
const ARGON = { memorySize: 19456, iterations: 2, parallelism: 1, hashLength: 32 } as const;

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function hashPassword(password: string): Promise<string> {
  return argon2id({ ...ARGON, password, salt: randomBytes(16), outputType: "encoded" });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password, hash });
  } catch {
    return false;
  }
}

// A real hash to verify against when the account does not exist, so a wrong
// username takes as long as a wrong password and does not reveal which accounts exist.
let dummyHash: Promise<string> | undefined;
export function dummyPasswordHash() {
  dummyHash ??= hashPassword("ingen-bruger-her");
  return dummyHash;
}

export function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Opaque random token for cookies and e-mail links. Only its SHA-256 is stored.
export function newToken(): string {
  return base64url(randomBytes(32));
}

export async function sha256(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return base64url(new Uint8Array(digest));
}

export const PASSWORD_MIN_LENGTH = 10;

export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return `Kodeordet skal være mindst ${PASSWORD_MIN_LENGTH} tegn.`;
  if (password.length > 200) return "Kodeordet er for langt.";
  return null;
}
