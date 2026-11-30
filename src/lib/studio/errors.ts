import { STUDIO_UNAVAILABLE_MESSAGE } from './config';

export class StudioError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'StudioError';
    this.status = status;
    this.code = code;
  }
}

export function unavailableStudioError(): StudioError {
  return new StudioError(503, STUDIO_UNAVAILABLE_MESSAGE);
}
