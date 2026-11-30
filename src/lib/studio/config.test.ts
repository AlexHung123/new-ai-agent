import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUDIO_BASE_URL,
  DEFAULT_STUDIO_JOB_TIMEOUT_MS,
  isStudioConfigured,
  isStudioEnabled,
  resolveStudioConfig,
  STUDIO_UNAVAILABLE_MESSAGE,
} from './config';

describe('resolveStudioConfig', () => {
  it('defaults to nginx origin, flag off, 15 minute job timeout', () => {
    const config = resolveStudioConfig(undefined);
    expect(config.enabled).toBe(false);
    expect(config.baseUrl).toBe(DEFAULT_STUDIO_BASE_URL);
    expect(config.timeoutMs).toBe(60_000);
    expect(config.jobTimeoutMs).toBe(DEFAULT_STUDIO_JOB_TIMEOUT_MS);
    expect(isStudioConfigured(config)).toBe(true);
    expect(isStudioEnabled(config)).toBe(false);
  });

  it('strips a trailing slash on baseUrl', () => {
    const config = resolveStudioConfig({
      enabled: true,
      baseUrl: 'http://192.168.1.56/studio/',
    });
    expect(config.baseUrl).toBe('http://192.168.1.56/studio');
    expect(isStudioEnabled(config)).toBe(true);
  });

  it('treats empty baseUrl as unconfigured even if enabled', () => {
    const config = resolveStudioConfig({ enabled: true, baseUrl: '   ' });
    expect(config.baseUrl).toBe('');
    expect(isStudioConfigured(config)).toBe(false);
    expect(isStudioEnabled(config)).toBe(false);
  });

  it('does not treat :8788 as a supported default', () => {
    expect(DEFAULT_STUDIO_BASE_URL).toBe('http://192.168.1.56/studio');
    expect(DEFAULT_STUDIO_BASE_URL).not.toMatch(/8788/);
    expect(STUDIO_UNAVAILABLE_MESSAGE).toBe('Studio is unavailable.');
  });
});
