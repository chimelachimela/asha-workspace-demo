import { getCloudflareContext } from "@opennextjs/cloudflare";

type RuntimeBindings = CloudflareEnv & {
  DB?: D1Database;
  SESSION_SECRET?: string;
  CONNECTOR_ENCRYPTION_KEY?: string;
  DEMO_SESSION_SECRET?: string;
  ALLOW_PUBLIC_SIGNUP?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_HOSTNAMES?: string;
};

const DEV_SESSION_FALLBACK = "backdesk-local-dev-session-secret";
const DEV_ENCRYPTION_FALLBACK = "backdesk-local-dev-connector-encryption-key";

async function readCloudflareEnv(): Promise<RuntimeBindings | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    return (ctx?.env as RuntimeBindings) ?? null;
  } catch {
    return null;
  }
}

export async function getRuntimeEnv(): Promise<{
  db: D1Database | null;
  sessionSecret: string;
  encryptionKey: string;
  allowPublicSignup: boolean;
  turnstileSiteKey: string;
  turnstileSecret: string;
  turnstileHostnames: string[];
}> {
  const env = await readCloudflareEnv();
  const db = env?.DB ?? null;
  const sessionSecret =
    env?.SESSION_SECRET ||
    env?.DEMO_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.DEMO_SESSION_SECRET ||
    DEV_SESSION_FALLBACK;
  const encryptionKey =
    env?.CONNECTOR_ENCRYPTION_KEY ||
    process.env.CONNECTOR_ENCRYPTION_KEY ||
    DEV_ENCRYPTION_FALLBACK;
  const rawSignupFlag =
    env?.ALLOW_PUBLIC_SIGNUP ?? process.env.ALLOW_PUBLIC_SIGNUP;
  const allowPublicSignup = rawSignupFlag !== "false";

  const turnstileSiteKey = (
    env?.TURNSTILE_SITE_KEY ||
    process.env.TURNSTILE_SITE_KEY ||
    ""
  ).trim();
  const turnstileSecret = (
    env?.TURNSTILE_SECRET ||
    env?.TURNSTILE_SECRET_KEY ||
    process.env.TURNSTILE_SECRET ||
    process.env.TURNSTILE_SECRET_KEY ||
    ""
  ).trim();
  const turnstileHostnames = (
    env?.TURNSTILE_HOSTNAMES ||
    process.env.TURNSTILE_HOSTNAMES ||
    ""
  )
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  return {
    db,
    sessionSecret,
    encryptionKey,
    allowPublicSignup,
    turnstileSiteKey,
    turnstileSecret,
    turnstileHostnames,
  };
}

export async function getD1(): Promise<D1Database | null> {
  const { db } = await getRuntimeEnv();
  return db;
}

export async function getRuntimeSecrets(): Promise<{
  sessionSecret: string;
  encryptionKey: string;
}> {
  const { sessionSecret, encryptionKey } = await getRuntimeEnv();
  return { sessionSecret, encryptionKey };
}
