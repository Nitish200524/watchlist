/** MongoDB ObjectIds are 24 hex characters. Prisma throws on anything else, so check ids that come from URLs first. */
export function isObjectId(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);
}
