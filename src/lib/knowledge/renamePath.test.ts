import { describe, expect, it } from 'vitest';
import { currentNodeName, renameNodePath } from './renamePath';

describe('renameNodePath', () => {
  it('renames a file in the same folder', () => {
    expect(renameNodePath('notes/hello.md', 'overview.md')).toBe(
      'notes/overview.md',
    );
    expect(currentNodeName('notes/hello.md')).toBe('hello.md');
  });

  it('renames a root folder', () => {
    expect(renameNodePath('policy', 'policies')).toBe('policies');
  });

  it('rejects path separators and unchanged empty names', () => {
    expect(renameNodePath('notes/hello.md', '../x')).toBeNull();
    expect(renameNodePath('notes/hello.md', 'a/b.md')).toBeNull();
    expect(renameNodePath('', 'hello.md')).toBeNull();
  });
});
