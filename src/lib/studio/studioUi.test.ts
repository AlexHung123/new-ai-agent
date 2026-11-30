import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readSrc(...parts: string[]): string {
  return readFileSync(path.join(__dirname, ...parts), 'utf8');
}

describe('studio middleware', () => {
  it('protects /api/studio in both PROTECTED_ROUTES and matcher', () => {
    const src = readSrc('../../middleware.ts');
    expect(src).toMatch(/['"]\/api\/studio['"]/);
    expect(src).toMatch(/['"]\/api\/studio\/:path\*['"]/);
  });
});
