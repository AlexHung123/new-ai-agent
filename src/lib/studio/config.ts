import configManager from '@/lib/config';
import {
  DEFAULT_STUDIO_BASE_URL,
  DEFAULT_STUDIO_JOB_TIMEOUT_MS,
  DEFAULT_STUDIO_TIMEOUT_MS,
  type StudioConfig,
} from './types';

export {
  DEFAULT_STUDIO_BASE_URL,
  DEFAULT_STUDIO_JOB_TIMEOUT_MS,
  DEFAULT_STUDIO_TIMEOUT_MS,
  STUDIO_UNAVAILABLE_MESSAGE,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.trim();
}

function parsePositiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function parseEnabled(value: unknown): boolean {
  return value === true || value === 'true';
}

export function resolveStudioConfig(raw: unknown): StudioConfig {
  const section = isRecord(raw) ? raw : {};
  const provided = Object.prototype.hasOwnProperty.call(section, 'baseUrl');
  const trimmed = provided ? (readString(section.baseUrl) ?? '') : undefined;

  return {
    enabled: parseEnabled(section.enabled),
    baseUrl: (trimmed ?? DEFAULT_STUDIO_BASE_URL).replace(/\/+$/, ''),
    timeoutMs: parsePositiveInt(section.timeoutMs) ?? DEFAULT_STUDIO_TIMEOUT_MS,
    jobTimeoutMs:
      parsePositiveInt(section.jobTimeoutMs) ?? DEFAULT_STUDIO_JOB_TIMEOUT_MS,
  };
}

export function isStudioConfigured(config: StudioConfig): boolean {
  return Boolean(config.baseUrl.trim());
}

export function isStudioEnabled(config?: StudioConfig): boolean {
  const resolved = config ?? getStudioConfig();
  return isStudioConfigured(resolved) && resolved.enabled === true;
}

export function getStudioConfig(): StudioConfig {
  return resolveStudioConfig(configManager.getConfig('studio', undefined));
}
