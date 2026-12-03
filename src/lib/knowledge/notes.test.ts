import { renderToStaticMarkup } from 'react-dom/server';
import { compiler } from 'markdown-to-jsx';
import { describe, expect, it } from 'vitest';
import {
  collectNoteFiles,
  isNotePath,
  markdownPreviewContent,
  noteBodyFromContent,
  noteRelativePath,
  noteSlug,
  noteTitleFromContent,
  stripMarkdownFrontmatter,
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

  it('strips Dochub YAML frontmatter without eating later --- rules', () => {
    const saved = [
      '---',
      'dochub_file_id: "eb9905e0-83ac-4265-8968-377d75ac3b0a"',
      'dochub_source: "notes/summary.md"',
      'dochub_content_type: "text/markdown"',
      '---',
      '',
      '<span class="text-red-500 font-bold">AI生成的回覆可能不準確，使用前請仔細核實。</span>',
      '',
      'Let me look at the document first.',
      '',
      "Based on the document, here's a summary of about 100 words:",
      '',
      '---',
      '',
      '**Summary**',
      '',
      'College IDs are managed on LMP.',
      '',
      '---',
      '',
      "Let me know if you'd like it shorter.",
    ].join('\n');

    const stripped = stripMarkdownFrontmatter(saved);
    expect(stripped).not.toMatch(/dochub_file_id/);
    expect(stripped).toMatch(/AI生成的回覆可能不準確/);
    expect(stripped).toMatch(/\*\*Summary\*\*/);
    expect(stripped).toMatch(/College IDs are managed on LMP/);
    expect(stripped).toMatch(/Let me know if you'd like it shorter/);

    expect(
      stripMarkdownFrontmatter('---\n\n**Summary**\n\nHello\n\n---\n\nFooter'),
    ).toBe('---\n\n**Summary**\n\nHello\n\n---\n\nFooter');
  });

  it('keeps only the reply body after the accuracy disclaimer', () => {
    const chat = [
      '<span class="text-red-500 font-bold">AI生成的回覆可能不準確，使用前請仔細核實。</span>',
      '',
      'Let me look at the document first.',
      '',
      "Based on the document, here's a summary of about 100 words:",
      '',
      '---',
      '',
      '**Summary**',
      '',
      'College IDs are managed on LMP.',
      '',
      '---',
      '',
      "Let me know if you'd like it shorter.",
    ].join('\n');

    expect(noteBodyFromContent(chat)).toBe(
      [
        "Based on the document, here's a summary of about 100 words:",
        '',
        '---',
        '',
        '**Summary**',
        '',
        'College IDs are managed on LMP.',
        '',
        '---',
        '',
        "Let me know if you'd like it shorter.",
      ].join('\n'),
    );
  });

  it('previews the full note body instead of the last --- section', () => {
    const stored = [
      '---',
      'dochub_file_id: "abc"',
      'dochub_source: "notes/summary.md"',
      '---',
      '',
      '<span class="text-red-500 font-bold">AI生成的回覆可能不準確，使用前請仔細核實。</span>',
      '',
      'Let me look at the document first.',
      '',
      '**Summary**',
      '',
      'College IDs are managed on LMP.',
      '',
      '---',
      '',
      "Let me know if you'd like it shorter.",
    ].join('\n');

    expect(markdownPreviewContent(stored)).toBe(
      [
        '**Summary**',
        '',
        'College IDs are managed on LMP.',
        '',
        '---',
        '',
        "Let me know if you'd like it shorter.",
      ].join('\n'),
    );
    expect(markdownPreviewContent(stored)).not.toMatch(/dochub_file_id/);
    expect(markdownPreviewContent(stored)).not.toMatch(/AI生成的/);

    const rawHtml = renderToStaticMarkup(compiler(stored));
    expect(rawHtml).not.toMatch(/College IDs/);
    const previewHtml = renderToStaticMarkup(
      compiler(markdownPreviewContent(stored)),
    );
    expect(previewHtml).toMatch(/College IDs are managed on LMP/);
    expect(previewHtml).toMatch(/Let me know if you(?:&#x27;|')d like it shorter/);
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
