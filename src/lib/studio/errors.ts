import { STUDIO_UNAVAILABLE_MESSAGE } from './config';

export class StudioError extends Error {
  status: number;
  code?: string;
  job?: unknown;

  constructor(status: number, message: string, code?: string, job?: unknown) {
    super(message);
    this.name = 'StudioError';
    this.status = status;
    this.code = code;
    this.job = job;
  }
}

export function unavailableStudioError(): StudioError {
  return new StudioError(503, STUDIO_UNAVAILABLE_MESSAGE);
}
