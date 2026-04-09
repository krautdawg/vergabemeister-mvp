import { createHash } from "node:crypto";

/**
 * Normalize a string for deterministic identity key generation:
 * trim, collapse whitespace, lowercase.
 */
function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Derive a deterministic tender identity key from the three identity fields.
 *
 * Contract: sha256(normalize(tenderReference) + "|" + normalize(issuingAuthority) + "|" + publicationDateISO)
 *
 * The same inputs always produce the same key, ensuring duplicate detection
 * across web and chat channels.
 */
export function deriveTenderIdentityKey(
  tenderReference: string,
  issuingAuthority: string,
  publicationDate: Date,
): string {
  const pubDateISO = publicationDate.toISOString().slice(0, 10); // YYYY-MM-DD
  const input = `${normalize(tenderReference)}|${normalize(issuingAuthority)}|${pubDateISO}`;
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Generate a year-scoped case number from a sequence number.
 *
 * Shape: CASE-{YYYY}-{NNNN} zero-padded to 4 digits.
 * The actual sequence allocation should happen inside a database transaction
 * using the CaseNumberSequence table.
 */
export function formatCaseNumber(year: number, sequenceNumber: number): string {
  return `CASE-${year}-${String(sequenceNumber).padStart(4, "0")}`;
}
