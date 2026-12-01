import { describe, expect, it } from 'vitest';
import { APP_BASE_PATH, appApiUrl } from './appPath';

describe('appApiUrl', () => {
  it('prefixes the Next basePath once', () => {
    expect(APP_BASE_PATH).toBe('/itms/ai');
    expect(appApiUrl('/api/studio/jobs')).toBe('/itms/ai/api/studio/jobs');
    expect(appApiUrl('/api/studio/items?chatId=c1')).toBe(
      '/itms/ai/api/studio/items?chatId=c1',
    );
    expect(appApiUrl('/itms/ai/api/studio/health')).toBe(
      '/itms/ai/api/studio/health',
    );
    expect(appApiUrl('api/studio/jobs')).toBe('/itms/ai/api/studio/jobs');
  });
});
