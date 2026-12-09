import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

const AUTH_SECRET = process.env.AUTH_SECRET || 'meridian-dev-hmac-secret-key-change-in-prod-32';
export const SESSION_COOKIE_NAME = 'meridian_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: err.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
      },
      { status: 400 }
    );
  }

  const message = err instanceof Error ? err.message : 'Unknown internal error';
  console.error('[API_ERROR]', message);
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred. Please try again.',
      },
    },
    { status: 500 }
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signDownloadToken(attachmentId: string, userId: string, expiresAtMs: number): string {
  const payload = `${attachmentId}:${userId}:${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifyDownloadToken(
  token: string,
  expectedAttachmentId: string,
  expectedUserId: string
): boolean {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parts = decoded.split(':');
    if (parts.length !== 4) return false;
    const [attId, uid, expStr, sigHex] = parts;
    if (attId !== expectedAttachmentId || uid !== expectedUserId) return false;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return false;
    const expectedSig = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(`${attId}:${uid}:${expStr}`)
      .digest('hex');
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// Sliding window in-memory rate limiter for auth & mutation abuse protection
const rateLimitStore = new Map<string, number[]>();

export function enforceRateLimit(key: string, maxRequests = 60, windowMs = 60_000) {
  const now = Date.now();
  const timestamps = (rateLimitStore.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please slow down and try again.');
  }
  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
}

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

export function validateAttachmentFile(fileName: string, mimeType: string, byteLength: number) {
  if (!fileName || fileName.length > 200) {
    throw new ApiError(400, 'INVALID_FILE_NAME', 'Invalid file name.');
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new ApiError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      `File type "${mimeType}" is not permitted.`
    );
  }
  if (byteLength <= 0 || byteLength > MAX_UPLOAD_BYTES) {
    throw new ApiError(
      400,
      'FILE_TOO_LARGE',
      'File size must be between 1 byte and 10 MB.'
    );
  }
}

export function getUploadRoot(): string {
  const root = path.resolve(process.cwd(), '.data', 'uploads');
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

export function resolveSafeStoragePath(relativePath: string): string {
  const root = getUploadRoot();
  const resolved = path.resolve(root, relativePath);
  if (!resolved.startsWith(root + path.sep)) {
    throw new ApiError(400, 'INVALID_STORAGE_PATH', 'Invalid attachment storage path.');
  }
  return resolved;
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}
