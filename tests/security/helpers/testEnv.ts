// Import this FIRST in every database test file. It points Prisma at
// TEST_DATABASE_URL (a separate MongoDB database, e.g. "watchlist_test" on your
// Atlas cluster) before anything loads @/lib/prisma, and it refuses to run if
// that URL is the same as the DATABASE_URL in .env. Without TEST_DATABASE_URL
// the database tests are skipped.
import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";

const envFile = path.resolve(__dirname, "../../../.env");

function loadDotEnv() {
  const file = envFile;
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}

loadDotEnv();

const testUrl = process.env.TEST_DATABASE_URL;
const mainUrl = fs.existsSync(envFile)
  ? fs.readFileSync(envFile, "utf8").match(/^DATABASE_URL=(.*)$/m)?.[1]?.replace(/^"|"$/g, "")
  : undefined;

export const TEST_DB_AVAILABLE = !!testUrl;

if (testUrl) {
  const dbName = (url: string) => new URL(url).host + new URL(url).pathname;
  if (mainUrl && dbName(testUrl) === dbName(mainUrl)) {
    throw new Error("TEST_DATABASE_URL is the same database as DATABASE_URL in .env. Refusing to run.");
  }
  process.env.DATABASE_URL = testUrl;
}

process.env.NEXTAUTH_URL ??= "http://localhost:3000";
process.env.NEXTAUTH_SECRET ??= "test-secret-for-vitest-only";
delete process.env.EMAIL_PROVIDER;
// Passkey tests run against localhost, whatever the real .env says.
process.env.PASSKEYS_ENABLED = "true";
process.env.WEBAUTHN_RP_ID = "localhost";
process.env.WEBAUTHN_ORIGIN = "http://localhost:3000";
// A throwaway key for tests. The real one never has to be present here.
process.env.SECURITY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
