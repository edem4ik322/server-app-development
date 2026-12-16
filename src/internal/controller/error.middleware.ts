import { NextFunction, Request, Response } from 'express';
import {
  ErrAlreadyExists,
  ErrConflict,
  ErrInvalidInput,
  ErrNotFound,
} from '../domain/errors';
import { ErrorResponse } from './dto';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const timestamp = new Date().toISOString();

  if (err instanceof SyntaxError && 'body' in err) {
    const body: ErrorResponse = {
      code: 'INVALID_JSON',
      message: 'malformed JSON request body',
      timestamp,
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof ErrInvalidInput) {
    res.status(400).json({ code: err.code, message: err.message, timestamp });
    return;
  }

  if (err instanceof ErrNotFound) {
    res.status(404).json({ code: err.code, message: err.message, timestamp });
    return;
  }

  if (err instanceof ErrConflict || err instanceof ErrAlreadyExists) {
    res.status(409).json({ code: err.code, message: err.message, timestamp });
    return;
  }

  console.error('[HTTP] Unhandled error:', err);
  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'internal server error',
    timestamp,
  });
}
