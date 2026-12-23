import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { queryOne, usingManagedPostgres } from "@/lib/db";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
  verifySessionToken,
} from "@/lib/session";

const PBKDF2_ITERATIONS = 600_000;
const KEY_LENGTH_BITS = 256;
const SALT_BYTES = 16;
const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    key,
    KEY_LENGTH_BITS,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2.sha256.${PBKDF2_ITERATIONS}.${toBase64Url(salt)}.${toBase64Url(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const plainPassword = process.env.ADMIN_PASSWORD;
  if (plainPassword) return password === plainPassword;

  const parts = stored.split(".");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") return false;

  const iterations = Number.parseInt(parts[2], 10);
  if (!Number.isFinite(iterations) || iterations < 1000) return false;

  try {
    const salt = fromBase64Url(parts[3]);
    const expected = fromBase64Url(parts[4]);
    const actual = await derive(password, salt, iterations);
    return constantTimeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function adminPasswordConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD_HASH?.trim() || process.env.ADMIN_PASSWORD?.trim());
}

const MAX_FAILURES = 6;
const LOCKOUT_MINUTES = 15;

export interface LockState {
  locked: boolean;
  retryAfterSeconds: number;
}

const UNLOCKED: LockState = { locked: false, retryAfterSeconds: 0 };

// With DATABASE_URL the count lives in Postgres, because each serverless
// instance has its own memory. Without it, or if the database is down, the
// count falls back to memory so the login page keeps working.
const memory = new Map<string, { failures: number; lockedUntil: number }>();

/** Addresses are stored hashed. */
async function addressKey(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(ip));
  return toBase64Url(new Uint8Array(digest)).slice(0, 24);
}

function toLockState(lockedUntil: number): LockState {
  const remaining = lockedUntil - Date.now();
  return remaining > 0 ? { locked: true, retryAfterSeconds: Math.ceil(remaining / 1000) } : UNLOCKED;
}

async function fromDatabase(sql: string, ip: string): Promise<LockState | null> {
  if (!usingManagedPostgres()) return null;
  try {
    const row = await queryOne<{ locked_until: Date | null }>(sql, [await addressKey(ip)]);
    return toLockState(row?.locked_until ? new Date(row.locked_until).getTime() : 0);
  } catch (error) {
    console.error("[auth] login attempts could not reach the database", error);
    return null;
  }
}

export async function lockState(ip: string): Promise<LockState> {
  const local = toLockState(memory.get(ip)?.lockedUntil ?? 0);
  if (local.locked) return local;
  return (await fromDatabase("select locked_until from login_attempts where ip = $1", ip)) ?? local;
}

export async function recordFailure(ip: string): Promise<LockState> {
  const stored = await fromDatabase(
    `insert into login_attempts as a (ip, failures) values ($1, 1)
     on conflict (ip) do update set
       failures = case when a.updated_at < now() - interval '${LOCKOUT_MINUTES} minutes'
                       then 1 else a.failures + 1 end,
       locked_until = case when a.updated_at >= now() - interval '${LOCKOUT_MINUTES} minutes'
                            and a.failures + 1 >= ${MAX_FAILURES}
                       then now() + interval '${LOCKOUT_MINUTES} minutes' end,
       updated_at = now()
     returning locked_until`,
    ip,
  );
  if (stored) return stored;

  const current = memory.get(ip);
  const expired = current && current.lockedUntil !== 0 && current.lockedUntil <= Date.now();
  const failures = (expired ? 0 : (current?.failures ?? 0)) + 1;
  const lockedUntil = failures >= MAX_FAILURES ? Date.now() + LOCKOUT_MINUTES * 60_000 : 0;
  memory.set(ip, { failures, lockedUntil });
  return toLockState(lockedUntil);
}

export async function clearFailures(ip: string): Promise<void> {
  memory.delete(ip);
  await fromDatabase("delete from login_attempts where ip = $1 returning locked_until", ip);
}

export const remainingAttempts = MAX_FAILURES;

export async function startSession(): Promise<void> {
  const token = await createSessionToken();
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<{ sub: string } | null> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

export async function requireSession(): Promise<{ sub: string }> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return session;
}
