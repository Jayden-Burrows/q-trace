import { NextResponse } from "next/server";

import type { ErrorCode } from "@/types/api";

// Helpers for API route handlers.

// A JSON error in the shape of types/api.ts ApiError.
export function fail(status: number, code: ErrorCode, message: string, retryAfterSeconds?: number) {
  return NextResponse.json(
    { error: { code, message, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) } },
    { status, headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined },
  );
}

// What a qr_codes id looks like: a lowercase hex SHA-256.
export const ID_PATTERN = /^[0-9a-f]{64}$/;

// Reads a numeric query parameter, falling back when it is missing or not a number
// and clamping it into [min, max].
export function readNumberParam(raw: string | null, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const number = Math.floor(Number(raw));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}
