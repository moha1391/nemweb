// Server-side environment access. Never import this from client code.

export function env(name: string): string | undefined {
  const v = typeof process !== "undefined" ? process.env[name] : undefined;
  return v === "" ? undefined : v;
}

export function requireEnv(name: string): string {
  const v = env(name);
  if (!v) throw new Error(`Miljøvariablen ${name} mangler. Se .env.example.`);
  return v;
}

export const isProduction = () => env("NODE_ENV") === "production";
