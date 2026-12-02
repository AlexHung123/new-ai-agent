import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readSrc(...parts: string[]): string {
  return readFileSync(path.join(__dirname, ...parts), 'utf8');
}

describe('FILES phase 3 controls', () => {
  it('pins sources by clicking a row, without a second checkbox model', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    expect(files).not.toMatch(/type="checkbox"/);
    expect(files).not.toMatch(/writing-knowledge-check/);
    expect(files).not.toMatch(/SourceCheckbox/);
    expect(files).toMatch(/onSelectFolder\(library, child\.path\)/);
    expect(files).toMatch(/writing-knowledge-item\$\{activePins\.has\(pin\)/);
    expect(files).not.toMatch(/writing-knowledge-notes/);
    expect(files).not.toMatch(/collectNoteFiles/);
  });

  it('does not offer Rename or Remove in the FILES rail', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    expect(files).not.toMatch(/KnowledgeSourceMenu/);
    expect(files).not.toMatch(/renameKnowledgeFile/);
    expect(files).not.toMatch(/deleteKnowledgeNode/);
    const manager = readSrc('../../components/knowledge/KnowledgeFileManager.tsx');
    expect(manager).toMatch(/deleteKnowledgeNode/);
  });

  it('keeps three-column pane radius and gap on wiki tokens', () => {
    const css = readSrc('../../app/globals.css');
    expect(css).toMatch(/--wiki-pane-radius/);
    expect(css).toMatch(/--wiki-pane-gap/);
    expect(css).toMatch(/\.writing-knowledge-files\s*\{[^}]*border-radius:\s*var\(--wiki-pane-radius/s);
    expect(css).toMatch(/\.right-panel-container\.right-panel-open\s*\{[^}]*border-radius:\s*var\(--wiki-pane-radius/s);
  });
});
