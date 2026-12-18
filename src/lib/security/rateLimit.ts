import { prisma } from "@/lib/prisma";
import { sha256Hex } from "./tokens";

/**
 * Small database-backed rate limiter. Counters live in the database, not memory,
 * because serverless instances do not share memory.
 */

export function limiterKey(scope: string, identifier: string): string {
  return `${scope}:${sha256Hex(identifier.toLowerCase())}`;
}

type HeaderBag = Headers | Record<string, string | string[] | undefined>;

function readHeader(headers: HeaderBag, name: string): string | undefined {
  if (typeof (headers as Headers).get === "function") return (headers as Headers).get(name) ?? undefined;
  const value = (headers as Record<string, string | string[] | undefined>)[name];
  return Array.isArray(value) ? value[0] : value;
}

/** On Vercel the platform sets these, so the first entry is the real client. Elsewhere they can be spoofed. */
export function clientIp(headers: HeaderBag): string {
  const forwarded = readHeader(headers, "x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return readHeader(headers, "x-real-ip") ?? "unknown";
}

/**
 * Counts one event in a fixed window. Resets the count when the window has passed.
 * Each step is a single conditional update, so MongoDB applies the increment
 * atomically and concurrent requests cannot both read the same count.
 */
export async function hit(key: string, windowSec: number): Promise<{ count: number; lockedUntil: Date | null }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowSec * 1000);

  for (let attempt = 0; attempt < 3; attempt++) {
    // 1. Window still open: atomic increment.
    let touched = (
      await prisma.rateLimitCounter.updateMany({
        where: { key, windowStartsAt: { gte: cutoff } },
        data: { count: { increment: 1 } },
      })
    ).count;

    // 2. Window expired: start a new one. A lock that is still active is kept.
    if (!touched) {
      touched = (
        await prisma.rateLimitCounter.updateMany({
          where: { key, windowStartsAt: { lt: cutoff }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
          data: { count: 1, windowStartsAt: now, lockedUntil: null },
        })
      ).count;
    }
    if (!touched) {
      touched = (
        await prisma.rateLimitCounter.updateMany({
          where: { key, windowStartsAt: { lt: cutoff } },
          data: { count: 1, windowStartsAt: now },
        })
      ).count;
    }

    // 3. No row yet: create it. If another request created it first, try again.
    if (!touched) {
      try {
        await prisma.rateLimitCounter.create({ data: { key, count: 1, windowStartsAt: now, lockedUntil: null } });
      } catch (err) {
        if ((err as { code?: string }).code === "P2002") continue;
        throw err;
      }
    }

    const row = await prisma.rateLimitCounter.findUnique({ where: { key }, select: { count: true, lockedUntil: true } });
    if (row) return row;
  }
  throw new Error("Rate limiter could not record the hit");
}

export async function lock(key: string, lockSec: number): Promise<void> {
  await prisma.rateLimitCounter.update({
    where: { key },
    data: { lockedUntil: new Date(Date.now() + lockSec * 1000) },
  });
}

/** Read only. Does not count anything. */
export async function peek(
  key: string,
  windowSec: number
): Promise<{ count: number; lockedUntil: Date | null; locked: boolean }> {
  const row = await prisma.rateLimitCounter.findUnique({ where: { key } });
  if (!row) return { count: 0, lockedUntil: null, locked: false };
  const fresh = row.windowStartsAt.getTime() > Date.now() - windowSec * 1000;
  const locked = !!row.lockedUntil && row.lockedUntil.getTime() > Date.now();
  return { count: fresh ? row.count : 0, lockedUntil: row.lockedUntil, locked };
}

export async function clear(key: string): Promise<void> {
  await prisma.rateLimitCounter.deleteMany({ where: { key } });
}

export interface LockoutRule {
  limit: number;
  windowSec: number;
  lockSec: number;
}

export async function isLocked(key: string, windowSec: number): Promise<boolean> {
  return (await peek(key, windowSec)).locked;
}

/** Counts a failure and locks the key once it reaches the limit. */
export async function recordFailure(key: string, rule: LockoutRule): Promise<void> {
  const { count } = await hit(key, rule.windowSec);
  if (count >= rule.limit) await lock(key, rule.lockSec);
}

/** Counts a request and says whether it is over a plain limit (no lockout). */
export async function overLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const { count } = await hit(key, windowSec);
  return count > limit;
}

/** Old counters and tokens are cleaned up as a side effect of normal traffic. No cron needed. */
export async function opportunisticCleanup(): Promise<void> {
  if (Math.random() > 0.02) return;
  const day = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await prisma.rateLimitCounter.deleteMany({ where: { updatedAt: { lt: day } } });
  await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: day } } });
}
