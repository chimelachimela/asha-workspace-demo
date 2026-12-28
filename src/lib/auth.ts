import { getRuntimeSecrets } from "./cf-env";
import { timingSafeEqualString } from "./crypto";
import type { UserRole } from "./types";
import { normalizeRole } from "./utils";

export const SESSION_COOKIE_NAME = "backdesk_session";
export const LEGACY_SESSION_COOKIE_NAME = "asha_ws_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface SessionUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  isDemo: boolean;
  exp: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function hmacSign(data: string): Promise<string> {
  const { sessionSecret } = await getRuntimeSecrets();
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(sessionSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return bytesToBase64Url(new Uint8Array(sig));
}

export async function createSessionToken(
  user: Omit<SessionUser, "exp" | "isDemo"> & { isDemo?: boolean }
): Promise<string> {
  const payload: SessionUser = {
    ...user,
    isDemo: Boolean(user.isDemo),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await hmacSign(encoded);
  return `${encoded}.${signature}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionUser | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  try {
    const expected = await hmacSign(encoded);
    if (!timingSafeEqualString(expected, sig)) return null;

    const json = new TextDecoder().decode(base64UrlToBytes(encoded));
    const parsed = JSON.parse(json) as Partial<SessionUser>;
    if (!parsed?.userId || !parsed?.email || !parsed?.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      userId: parsed.userId,
      email: parsed.email,
      fullName: parsed.fullName || parsed.email.split("@")[0],
      role: normalizeRole(parsed.role),
      isDemo: parsed.isDemo !== false,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function readSessionCookieValue(cookies: {
  get(name: string): { value: string } | undefined;
}): string | undefined {
  return (
    cookies.get(SESSION_COOKIE_NAME)?.value || cookies.get(LEGACY_SESSION_COOKIE_NAME)?.value
  );
}
