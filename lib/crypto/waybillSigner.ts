import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';

// Setup sha512 for noble-ed25519 across Node, Web, and React Native
ed.hashes.sha512 = (message: Uint8Array) => sha512(message) as Uint8Array<ArrayBuffer>;
ed.hashes.sha512Async = async (message: Uint8Array) => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const buffer = await globalThis.crypto.subtle.digest(
      'SHA-512',
      message as Uint8Array<ArrayBuffer>
    );
    return new Uint8Array(buffer);
  }
  return sha512(message) as Uint8Array<ArrayBuffer>;
};

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += BASE64_CHARS[b0 >> 2];
    out += BASE64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)] : '';
    out += i + 2 < bytes.length ? BASE64_CHARS[b2 & 0x3f] : '';
  }
  return out;
}

function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  const lookup = new Map<string, number>();
  for (let i = 0; i < BASE64_CHARS.length; i++) lookup.set(BASE64_CHARS[i], i);
  const bytes: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const ch of padded) {
    if (ch === '=') break;
    const val = lookup.get(ch);
    if (val === undefined) throw new Error('Invalid base64 character');
    buf = (buf << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buf >> bits) & 0xff);
      buf &= (1 << bits) - 1;
    }
  }
  return new Uint8Array(bytes);
}

export interface WaybillPayload {
  v: number;
  waybill_id: string;
  coop_id: string;
  dispatcher_id: string;
  dispatcher_pk: string;
  timestamp: number;
  expiry: number;
  lot_ids: string[];
  crop: string;
  grade: string;
  net_kg: number;
  bags_count: number;
  truck_plate: string;
  driver_name: string;
  driver_license: string;
  origin_station: string;
  destination: string;
}

export interface SignedWaybill {
  payload: WaybillPayload;
  signature: string;
  qr_data: string;
}

export interface VerificationResult {
  valid: boolean;
  payload?: WaybillPayload;
  error?: string;
  isExpired?: boolean;
}

/**
 * Deterministically serializes a waybill payload into a canonical UTF-8 byte array.
 * Keys are sorted lexicographically to guarantee identical signature verification.
 */
export function canonicalizePayload(payload: WaybillPayload): Uint8Array {
  const sortedEntries = Object.entries(payload).sort(([a], [b]) => a.localeCompare(b));
  const sortedObj: Record<string, unknown> = {};
  for (const [key, val] of sortedEntries) {
    sortedObj[key] = val;
  }
  const jsonStr = JSON.stringify(sortedObj);
  return new TextEncoder().encode(jsonStr);
}

/**
 * Generates an Ed25519 keypair for an authenticated station dispatcher.
 */
export async function generateDispatcherKeyPair(): Promise<{
  privateKeyHex: string;
  publicKeyHex: string;
}> {
  const privBytes = ed.utils.randomSecretKey();
  const pubBytes = ed.getPublicKey(privBytes);
  return {
    privateKeyHex: ed.etc.bytesToHex(privBytes),
    publicKeyHex: ed.etc.bytesToHex(pubBytes),
  };
}

/**
 * Cryptographically signs a produce transit waybill using the dispatcher's private key.
 */
export async function signWaybill(
  payload: WaybillPayload,
  privateKeyHex: string
): Promise<SignedWaybill> {
  const canonicalBytes = canonicalizePayload(payload);
  const signatureBytes = ed.sign(canonicalBytes, ed.etc.hexToBytes(privateKeyHex));
  const signatureHex = ed.etc.bytesToHex(signatureBytes);

  const signedObj = {
    p: payload,
    s: signatureHex,
  };

  const rawJson = JSON.stringify(signedObj);
  // Base64URL encoding without padding for maximum QR code density
  const base64Url = bytesToBase64Url(new TextEncoder().encode(rawJson));

  const qr_data = `KILIMO-WB:${base64Url}`;

  return {
    payload,
    signature: signatureHex,
    qr_data,
  };
}

/**
 * Decodes a scanned waybill QR string back into a SignedWaybill object.
 */
export function decodeWaybillQr(qrString: string): { payload: WaybillPayload; signature: string } {
  if (!qrString.startsWith('KILIMO-WB:')) {
    throw new Error('Invalid waybill QR format: Missing KILIMO-WB prefix');
  }

  const base64Url = qrString.slice('KILIMO-WB:'.length);
  const jsonBytes = base64UrlToBytes(base64Url);
  const jsonStr = new TextDecoder().decode(jsonBytes);

  const parsed = JSON.parse(jsonStr);
  if (!parsed.p || !parsed.s) {
    throw new Error('Malformed waybill QR payload: missing payload or signature');
  }

  return {
    payload: parsed.p as WaybillPayload,
    signature: parsed.s as string,
  };
}

/**
 * Verifies the authenticity, cryptographic integrity, and expiration of a waybill.
 * Can be run completely offline using only the dispatcher public key embedded in the payload
 * or matched against a trusted cooperative public key registry.
 */
export async function verifyWaybill(
  input: SignedWaybill | string,
  trustedPublicKeyHex?: string,
  currentTimestampSec?: number
): Promise<VerificationResult> {
  try {
    let payload: WaybillPayload;
    let signatureHex: string;

    if (typeof input === 'string') {
      const decoded = decodeWaybillQr(input);
      payload = decoded.payload;
      signatureHex = decoded.signature;
    } else {
      payload = input.payload;
      signatureHex = input.signature;
    }

    const pubKeyToUse = trustedPublicKeyHex || payload.dispatcher_pk;
    if (!pubKeyToUse) {
      return { valid: false, error: 'Missing public key for verification' };
    }

    // Verify key match if trusted public key is provided
    if (trustedPublicKeyHex && payload.dispatcher_pk !== trustedPublicKeyHex) {
      return {
        valid: false,
        payload,
        error: 'Untrusted dispatcher public key mismatch',
      };
    }

    // Check expiration if expiry > 0
    const now = currentTimestampSec ?? Math.floor(Date.now() / 1000);
    if (payload.expiry > 0 && now > payload.expiry) {
      return {
        valid: false,
        payload,
        isExpired: true,
        error: `Waybill expired at timestamp ${payload.expiry}`,
      };
    }

    const canonicalBytes = canonicalizePayload(payload);
    const sigBytes = ed.etc.hexToBytes(signatureHex);
    const pubKeyBytes = ed.etc.hexToBytes(pubKeyToUse);

    const isValid = ed.verify(sigBytes, canonicalBytes, pubKeyBytes);
    if (!isValid) {
      return {
        valid: false,
        payload,
        error: 'Cryptographic signature verification failed: tampered payload',
      };
    }

    return {
      valid: true,
      payload,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Unknown verification error',
    };
  }
}

/**
 * Cryptographically verifies an offline waybill payload and signature using Ed25519.
 * Can be called with either (payload, signatureHex, trustedPublicKeyHex?, currentTimestampSec?)
 * or (signedWaybill, trustedPublicKeyHex?, currentTimestampSec?).
 */
export async function verifyWaybillPayload(
  payloadOrSigned: WaybillPayload | SignedWaybill | string,
  signatureHexOrTrustedKey?: string,
  trustedPublicKeyHex?: string,
  currentTimestampSec?: number
): Promise<VerificationResult> {
  if (
    typeof payloadOrSigned === 'string' ||
    (typeof payloadOrSigned === 'object' && 'signature' in payloadOrSigned)
  ) {
    return verifyWaybill(
      payloadOrSigned,
      signatureHexOrTrustedKey,
      typeof trustedPublicKeyHex === 'number' ? trustedPublicKeyHex : currentTimestampSec
    );
  }

  return verifyWaybill(
    {
      payload: payloadOrSigned as WaybillPayload,
      signature: signatureHexOrTrustedKey || '',
      qr_data: '',
    },
    trustedPublicKeyHex,
    currentTimestampSec
  );
}
