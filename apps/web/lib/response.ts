import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export function successResponse<T>(data: T, meta?: { total?: number; page?: number; limit?: number }, status = 200) {
  return NextResponse.json({ success: true, data, meta }, { status });
}

export function errorResponse(error: string, status: number, code?: string, details?: unknown[]) {
  return NextResponse.json({ success: false, error, code, details }, { status });
}

export function validationError(error: ZodError) {
  return errorResponse('Validation failed', 422, 'VALIDATION_ERROR', error.issues);
}

export function unauthorizedResponse(message = 'Unauthorized') {
  return errorResponse(message, 401, 'UNAUTHORIZED');
}

export function forbiddenResponse(message = 'Forbidden') {
  return errorResponse(message, 403, 'FORBIDDEN');
}

export function notFoundResponse(message = 'Not found') {
  return errorResponse(message, 404, 'NOT_FOUND');
}

export function conflictResponse(message: string) {
  return errorResponse(message, 409, 'CONFLICT');
}

export function rateLimitResponse() {
  return errorResponse('Too many requests', 429, 'RATE_LIMITED');
}
