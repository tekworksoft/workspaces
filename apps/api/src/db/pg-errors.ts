import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

interface PgError extends Error {
  code: string;
  detail?: string;
  constraint?: string;
}

function isPgError(err: unknown): err is PgError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as PgError).code === 'string'
  );
}

function parseDetail(detail: string | undefined): unknown {
  if (!detail) return undefined;
  try {
    return JSON.parse(detail);
  } catch {
    return detail;
  }
}

/** Plan limits return 403 with a machine-readable code so the UI can show the upgrade dialog. */
export class PlanLimitException extends HttpException {
  constructor(code: string, detail: unknown) {
    super(
      { statusCode: HttpStatus.FORBIDDEN, code, error: 'PlanLimit', ...(detail as object) },
      HttpStatus.FORBIDDEN,
    );
  }
}

/**
 * Translates database errors raised by RLS, constraints and the domain functions
 * into HTTP errors. Unknown errors are rethrown untouched and end up as a generic
 * 500 without leaking SQL details.
 */
export function mapPgError(err: unknown): never {
  if (!isPgError(err)) throw err instanceof Error ? err : new Error(String(err));
  const detail = parseDetail(err.detail);
  switch (err.code) {
    case '42501':
      // Insufficient privilege, including RLS "new row violates row-level security policy".
      throw new ForbiddenException({
        code: err.message.startsWith('new row') ? 'FORBIDDEN' : err.message,
      });
    case 'P0002':
      throw new NotFoundException({ code: err.message });
    case 'TFQ01':
      throw new PlanLimitException(err.message, detail);
    case '23505':
      throw new ConflictException({
        code: err.message.startsWith('duplicate key') ? 'ALREADY_EXISTS' : err.message,
      });
    case '23503':
      throw new UnprocessableEntityException({ code: 'INVALID_REFERENCE' });
    case '23514':
    case '22023':
    case '22P02':
      throw new UnprocessableEntityException({
        code: err.message.startsWith('new row') ? 'INVALID_VALUE' : err.message,
      });
    default:
      if (err.code.startsWith('TFW')) {
        throw new UnprocessableEntityException({ code: err.message, detail });
      }
      throw err;
  }
}

export async function withPgErrors<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    mapPgError(err);
  }
}
