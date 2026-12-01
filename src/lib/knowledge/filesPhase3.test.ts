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
    expect(files).toMatch(/onSelectFolder\('private', note\.path\)/);
  });

  it('offers source Rename and Remove actions', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    const menu = readSrc('../../components/KnowledgeSourceMenu.tsx');
    expect(files).toMatch(/KnowledgeSourceMenu/);
    expect(files).toMatch(/renameKnowledgeFile/);
    expect(files).toMatch(/deleteKnowledgeNode/);
    expect(menu).toMatch(/Rename/);
    expect(menu).toMatch(/Remove/);
  });

  it('keeps three-column pane radius and gap on wiki tokens', () => {
    const css = readSrc('../../app/globals.css');
    expect(css).toMatch(/--wiki-pane-radius/);
    expect(css).toMatch(/--wiki-pane-gap/);
    expect(css).toMatch(/\.writing-knowledge-files\s*\{[^}]*border-radius:\s*var\(--wiki-pane-radius/s);
    expect(css).toMatch(/\.right-panel-container\.right-panel-open\s*\{[^}]*border-radius:\s*var\(--wiki-pane-radius/s);
  });
});
