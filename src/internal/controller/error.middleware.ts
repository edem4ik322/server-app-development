import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { ZodError, ZodIssue } from 'zod';
import {
  ErrAlreadyExists,
  ErrConflict,
  ErrForbidden,
  ErrInvalidInput,
  ErrNotFound,
  ErrUnauthorized,
} from '../domain/errors';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'MALFORMED_JSON'
  | 'INVALID_INPUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export interface FieldIssue {
  field: string;
  issue: string;
}

export interface ApiErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
    details?: FieldIssue[];
    requestId: string;
    timestamp: string;
  };
}

function getRequestId(res: Response): string {
  if (typeof res.locals.requestId === 'string' && res.locals.requestId !== '') {
    return res.locals.requestId;
  }
  const fallbackId = randomUUID();
  res.locals.requestId = fallbackId;
  res.setHeader('X-Request-ID', fallbackId);
  return fallbackId;
}

function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details?: FieldIssue[]
): void {
  const requestId = getRequestId(res);
  const body: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
      requestId,
      timestamp: new Date().toISOString(),
    },
  };
  res.status(status).json(body);
}

function formatZodIssues(issues: ZodIssue[]): {
  code: ErrorCode;
  message: string;
  details: FieldIssue[];
} {
  const unknownIssues = issues.filter((i) => i.code === 'unrecognized_keys');
  if (unknownIssues.length > 0) {
    const details: FieldIssue[] = [];
    for (const issue of unknownIssues) {
      if (issue.code === 'unrecognized_keys') {
        for (const key of issue.keys) {
          details.push({ field: key, issue: 'unknown field' });
        }
      }
    }
    return {
      code: 'MALFORMED_JSON',
      message: 'request body contains unknown fields',
      details,
    };
  }

  const hasWrongType = issues.some(
    (i) => i.code === 'invalid_type' && i.received !== 'undefined'
  );
  if (hasWrongType && issues.every((i) => i.code === 'invalid_type')) {
    return {
      code: 'MALFORMED_JSON',
      message: 'request body is not valid JSON for this operation',
      details: issues.map((i) => ({
        field: i.path.join('.') || 'body',
        issue: 'invalid value type',
      })),
    };
  }

  return {
    code: 'VALIDATION_ERROR',
    message: 'request validation failed',
    details: issues.map((i) => ({
      field: i.path.join('.') || 'body',
      issue: i.message,
    })),
  };
}

export function notFoundHandler(
  _req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(new ErrNotFound('route not found'));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = getRequestId(res);

  if (err instanceof SyntaxError && 'body' in err) {
    sendError(res, 400, 'MALFORMED_JSON', 'request body is not valid JSON');
    return;
  }

  if (err instanceof ZodError) {
    const formatted = formatZodIssues(err.issues);
    sendError(res, 400, formatted.code, formatted.message, formatted.details);
    return;
  }

  if (err instanceof ErrInvalidInput) {
    sendError(res, 400, 'INVALID_INPUT', err.message);
    return;
  }

  if (err instanceof ErrUnauthorized) {
    sendError(res, 401, 'UNAUTHORIZED', err.message);
    return;
  }

  if (err instanceof ErrForbidden) {
    sendError(res, 403, 'FORBIDDEN', err.message);
    return;
  }

  if (err instanceof ErrNotFound) {
    sendError(res, 404, 'NOT_FOUND', err.message);
    return;
  }

  if (err instanceof ErrConflict || err instanceof ErrAlreadyExists) {
    sendError(res, 409, 'CONFLICT', err.message);
    return;
  }

  console.error(`[ERROR] [${requestId}] Unhandled error:`, err);
  sendError(res, 500, 'INTERNAL_ERROR', 'internal server error');
}
