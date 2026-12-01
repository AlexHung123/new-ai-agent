import { describe, expect, it } from 'vitest';
import {
  collectNoteFiles,
  isNotePath,
  noteRelativePath,
  noteSlug,
  noteTitleFromContent,
} from './notes';
import type { KnowledgeTreeNode } from './types';

describe('knowledge notes', () => {
  it('recognises paths under notes/', () => {
    expect(isNotePath('notes/2026-12-01-hello.md')).toBe(true);
    expect(isNotePath('notes')).toBe(true);
    expect(isNotePath('policy/fees.md')).toBe(false);
  });

  it('builds a dated markdown path from a title', () => {
    expect(noteSlug('Fee Policy / 費用')).toMatch(/fee-policy/);
    expect(
      noteRelativePath('Fee Policy', new Date('2026-12-01T08:00:00+08:00')),
    ).toBe('notes/2026-12-01-fee-policy.md');
  });

  it('takes a title from the first heading or line', () => {
    expect(noteTitleFromContent('<think>hidden</think>\n# Meeting notes\nBody')).toBe(
      'Meeting notes',
    );
  });

  it('collects note files from a tree', () => {
    const tree: KnowledgeTreeNode = {
      type: 'dir',
      name: '',
      path: '',
      children: [
        {
          type: 'dir',
          name: 'notes',
          path: 'notes',
          children: [
            {
              type: 'file',
              name: 'hello.md',
              path: 'notes/hello.md',
              file: { id: 'n1', original_filename: 'hello.md' },
            },
          ],
        },
        { type: 'file', name: 'other.md', path: 'other.md' },
      ],
    };
    const notes = collectNoteFiles(tree);
    expect(notes).toHaveLength(1);
    expect(notes[0].path).toBe('notes/hello.md');
  });
});
