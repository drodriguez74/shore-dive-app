import { errorMessage } from "@/lib/error-message";
import type { BundleManifest } from "./bundle-signing";
import { logger } from "./logger";

/**
 * Client-safe bundle verification (Task 12 / T12.8). Companion to
 * `bundle-signing.ts` — read that file's header first.
 *
 * THREAT_MODEL.md §2's requirement: a corrupted or tampered offline bundle
 * must fail closed (treated as NOT cached) rather than silently being marked
 * ready-for-offline-use. This module is what a client calls to decide that,
 * before `src/lib/db.ts` ever gets a `cachedAt` write.
 *
 * Two checks, both required:
 *
 * 1. **Checksums** (`verifyFileChecksums`) hash each downloaded file in the
 *    browser and compare it to the manifest. On their own they don't prove the
 *    manifest is authentic.
 * 2. **Signature.** The manifest is HMAC-signed with `BUNDLE_SIGNING_SECRET`,
 *    which must never reach the browser, so the client asks
 *    `/api/verify-bundle`. Any failure to get a yes reads as unverified.
 */

export interface FileToVerify {
  path: string;
  content: ArrayBuffer;
}

export interface ChecksumVerificationResult {
  ok: boolean;
  /** Paths missing from the provided files, or whose computed hash didn't match the manifest. */
  mismatches: string[];
}

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** SHA-256 of `data`, lowercase hex-encoded. Requires the Web Crypto API (`crypto.subtle`) — available in all browsers this app targets, including over plain HTTP on `localhost` for local dev. */
export async function computeSha256Hex(data: ArrayBuffer): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Web Crypto API (crypto.subtle) is unavailable in this environment — cannot verify checksums.");
  }
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bufferToHex(digest);
}

/**
 * Verifies every file the manifest lists against its actual downloaded
 * bytes. Missing files and hashing failures are both treated as mismatches
 * (fail closed) rather than skipped — a file that can't be checked is not
 * the same as a file that checked out fine.
 */
export async function verifyFileChecksums(
  manifest: BundleManifest,
  files: FileToVerify[],
): Promise<ChecksumVerificationResult> {
  const contentByPath = new Map(files.map((file) => [file.path, file.content]));
  const mismatches: string[] = [];

  for (const entry of manifest.files) {
    const content = contentByPath.get(entry.path);
    if (!content) {
      mismatches.push(entry.path);
      continue;
    }
    try {
      const actualHash = await computeSha256Hex(content);
      if (actualHash !== entry.sha256.toLowerCase()) {
        mismatches.push(entry.path);
      }
    } catch (error) {
      logger.error("verification.checksum_hashing_failed", { path: entry.path, error: errorMessage(error) });
      mismatches.push(entry.path);
    }
  }

  return { ok: mismatches.length === 0, mismatches };
}

/** Dependency-injected signature check, so a real server-backed implementation can replace the stub without changing `verifyBundleIntegrity`'s call sites. */
export type SignatureVerifier = (manifest: BundleManifest, signature: string) => Promise<boolean>;

/**
 * Default `SignatureVerifier`: asks `/api/verify-bundle`. Do not "fix" a
 * non-2xx or network error to return `true` — an unreachable endpoint must
 * read as unverified.
 */
async function fetchSignatureVerifier(manifest: BundleManifest, signature: string): Promise<boolean> {
  try {
    const response = await fetch("/api/verify-bundle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manifest, signature }),
    });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null && (body as { valid?: unknown }).valid === true;
  } catch (error) {
    logger.error("verification.signature_request_failed", {
      siteId: manifest.siteId,
      error: errorMessage(error),
    });
    return false;
  }
}

export interface BundleVerificationResult {
  ok: boolean;
  reason?: "checksum-mismatch" | "signature-invalid";
  /** Populated when `reason` is `"checksum-mismatch"`. */
  mismatches?: string[];
}

/**
 * The single entry point callers (e.g. `prefetch-button.tsx`) should use:
 * verify checksums, then the manifest signature, and only report `ok: true`
 * if both pass. Fails closed on any error in either step — a thrown
 * `verifySignature` is caught and treated as a failed check, not propagated.
 */
export async function verifyBundleIntegrity(
  manifest: BundleManifest,
  signature: string,
  files: FileToVerify[],
  verifySignature: SignatureVerifier = fetchSignatureVerifier,
): Promise<BundleVerificationResult> {
  const checksums = await verifyFileChecksums(manifest, files);
  if (!checksums.ok) {
    return { ok: false, reason: "checksum-mismatch", mismatches: checksums.mismatches };
  }

  let signatureOk: boolean;
  try {
    signatureOk = await verifySignature(manifest, signature);
  } catch (error) {
    logger.error("verification.signature_verifier_threw", { siteId: manifest.siteId, error: errorMessage(error) });
    signatureOk = false;
  }

  if (!signatureOk) {
    return { ok: false, reason: "signature-invalid" };
  }

  return { ok: true };
}
