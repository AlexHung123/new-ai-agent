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

  it('strips HTML before naming and prefers a real heading', () => {
    expect(
      noteTitleFromContent('<span class="text-sm">LMP 的使用位置</span>\nBody'),
    ).toBe('LMP 的使用位置');
    expect(
      noteTitleFromContent(
        '<span class="text-muted">Intro</span><h2>What is reCAPTCHA</h2><p>Body</p>',
      ),
    ).toBe('What is reCAPTCHA');
    expect(noteTitleFromContent('<p>Fee &amp; Policy</p>')).toBe('Fee & Policy');
    expect(noteTitleFromContent('<span class="text-sm"></span>')).toBe('Note');
  });

  it('skips the accuracy disclaimer and other boilerplate lines', () => {
    expect(
      noteTitleFromContent(
        '<span class="text-red-500 font-bold">AI生成的回覆可能不準確，使用前請仔細核實。</span>\n# Meeting notes\nBody',
      ),
    ).toBe('Meeting notes');
    expect(
      noteTitleFromContent(
        [
          '<span class="text-red-500 font-bold">AI生成的回覆可能不準確，使用前請仔細核實。</span>',
          "I'll read the pinned document now.",
          '',
          'Summary (~100 words)',
          "reCAPTCHA is Google's free service that protects websites from spam and abuse.",
        ].join('\n'),
      ),
    ).toBe("reCAPTCHA is Google's free service that protects websites from spam and abuse.");
    expect(
      noteTitleFromContent(
        [
          'AI生成的回覆可能不準確，使用前請仔細核實。',
          "I'll read the next document now.",
          '',
          "Overall, it's a persuasive internal pitch deck for approving a phased 2026 AI-infrastructure rebuild.",
        ].join('\n'),
      ),
    ).toBe(
      "Overall, it's a persuasive internal pitch deck for approving a phased 2026 AI-in",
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
