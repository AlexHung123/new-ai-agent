import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readSrc(...parts: string[]): string {
  return readFileSync(path.join(__dirname, ...parts), 'utf8');
}

describe('writing Knowledge FILES rail', () => {
  it('mounts a preview-only Knowledge tree under the agent card', () => {
    expect(
      existsSync(
        path.join(__dirname, '../../components/WritingKnowledgeFiles.tsx'),
      ),
    ).toBe(true);
    const rail = readSrc('../../components/WritingLeftRail.tsx');
    expect(rail).toMatch(/AgentCard/);
    expect(rail).toMatch(/WritingKnowledgeFiles/);
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    expect(files).toMatch(/FILES/);
    expect(files).toMatch(/useKnowledgeTree/);
    expect(readSrc('../knowledge/useKnowledgeTree.ts')).toMatch(
      /\/api\/knowledge\/tree/,
    );
    expect(files).toMatch(/openKnowledgeFile/);
    expect(files).toMatch(/Upload documents on Knowledge/);
    expect(files).toMatch(/KnowledgeLibraryTabs/);
    expect(files).toMatch(/formatKnowledgePin/);
    expect(files).toMatch(/Shared policy folders will appear here/);
    const tabs = readSrc('../../components/KnowledgeLibraryTabs.tsx');
    expect(tabs).toMatch(/role="tablist"/);
    expect(tabs).toMatch(/aria-label="Library"/);
    expect(tabs).toMatch(/label: 'Private'/);
    expect(tabs).toMatch(/label: 'Public'/);
    expect(tabs).toMatch(/Lock/);
    expect(tabs).toMatch(/Globe/);
    expect(files).toMatch(/writing-knowledge-toggle/);
    expect(files).toMatch(/Collapse all folders/);
    expect(files).toMatch(/Expand all folders/);
    expect(files).toMatch(/FolderOpen/);
    expect(files).toMatch(/FileText/);
    expect(files).not.toMatch(/type=["']file["']/);
    expect(files).not.toMatch(/onDrop/);
    expect(files).not.toMatch(/Create folder/);
    expect(files).not.toMatch(/\/api\/writing\/files/);
  });

  it('does not restore writing upload or paperclip', () => {
    expect(
      existsSync(
        path.join(__dirname, '../../components/WritingFileBrowser.tsx'),
      ),
    ).toBe(false);
    expect(
      existsSync(
        path.join(__dirname, '../../components/WritingComposerTools.tsx'),
      ),
    ).toBe(false);
    const chat = readSrc('../hooks/useChat.tsx');
    expect(chat).not.toMatch(/uploadWritingFile/);
    expect(chat).toMatch(/knowledgeFolder/);
    expect(chat).toMatch(/setKnowledgeFolder/);
  });

  it('offers an @ picker on Agent Writing composers', () => {
    for (const src of [
      readSrc('../../components/MessageInput.tsx'),
      readSrc('../../components/EmptyChatMessageInput.tsx'),
    ]) {
      expect(src).toMatch(/WritingKnowledgeAtMenu/);
      expect(src).not.toMatch(/WritingToolbarButtons/);
      expect(src).not.toMatch(/uploadWritingFile/);
    }
    const menu = readSrc('../../components/WritingKnowledgeAtMenu.tsx');
    expect(menu).toMatch(/atQueryAtCursor/);
    expect(menu).toMatch(/insertMention/);
    expect(menu).toMatch(/Folder/);
    expect(menu).toMatch(/FileText/);
    expect(menu).toMatch(/writing-knowledge-at-name/);
    expect(menu).not.toMatch(/writing-knowledge-at-kind/);
    expect(menu).toMatch(/knowledgeMentionToken/);
    expect(menu).toMatch(/listedNodes\(publicTree, 'public'/);
    expect(menu).toMatch(/listedNodes\(privateTree, 'private'/);
    expect(menu).toMatch(/knowledgeMentionMatches/);
    expect(menu).not.toMatch(/library\.includes\(query\)/);
    const chat = readSrc('../hooks/useChat.tsx');
    expect(chat).toMatch(/knowledgeFolder:/);
    for (const src of [
      readSrc('../../components/MessageInput.tsx'),
      readSrc('../../components/EmptyChatMessageInput.tsx'),
    ]) {
      expect(src).toMatch(/atQueryAtCursor/);
      expect(src).not.toMatch(/message\.includes\(['"]@['"]\)/);
    }
  });

  it('keeps the FILES rail visible when the preview panel is open', () => {
    const css = readSrc('../../app/globals.css');
    expect(css).toMatch(/\.writing-knowledge-files/);
    expect(css).toMatch(/\.writing-knowledge-toggle/);
    expect(css).toMatch(/\.writing-knowledge-icon/);
    expect(css).toMatch(/\.writing-left-rail\s*\{[^}]*position:\s*fixed/s);
    expect(css).toMatch(
      /\.chat-workspace > \.writing-left-rail\s*\{[^}]*position:\s*relative/s,
    );
    expect(css).not.toMatch(
      /\.chat-workspace:has\(\.right-panel-open\)\s+\.writing-left-rail\s*\{[^}]*display:\s*none/s,
    );
  });

  it('keeps the empty writing chat beside the in-flow FILES rail', () => {
    const css = readSrc('../../app/globals.css');
    expect(css).toMatch(
      /\.chat-workspace:has\(\.writing-knowledge-files\) \.empty-chat-body\s*,?[^}]*padding-left:\s*0\.75rem/s,
    );
    expect(css).not.toMatch(
      /:has\(\.writing-knowledge-files\) \.empty-chat-body \{[^}]*padding-left:\s*calc\(/s,
    );
  });

  it('keeps the FILES rail mounted when the first message arrives', () => {
    const windowSrc = readSrc('../../components/ChatWindow.tsx');
    const empty = readSrc('../../components/EmptyChat.tsx');
    expect(windowSrc).toMatch(/WritingLeftRail/);
    expect(empty).not.toMatch(/WritingLeftRail/);
    expect(windowSrc).toMatch(
      /<WritingLeftRail \/>\s*<div\s*className=\{\s*messages\.length > 0 \|\| split/s,
    );
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    expect(files).toMatch(/privateTree/);
    expect(files).toMatch(/publicTree/);
    expect(files).toMatch(/Loading files/);
  });

  it('loads only the current library tree in the FILES rail until the other tab is opened', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    const menu = readSrc('../../components/WritingKnowledgeAtMenu.tsx');
    const scope = readSrc('../../components/KnowledgeComposerScope.tsx');
    expect(files).toMatch(/useKnowledgeTree\(\{ library \}\)/);
    expect(files).toMatch(/loadedLibraries\[library\]/);
    expect(files).toMatch(/readLibraryTab\(\)/);
    expect(menu).toMatch(/enabled: Boolean\(mention\)/);
    expect(menu).toMatch(/listedNodes\(publicTree, 'public'/);
    expect(menu).toMatch(/listedNodes\(privateTree, 'private'/);
    expect(menu).toMatch(/Loading files/);
    expect(scope).toMatch(/enabled: knowledgeMode && pins\.length > 0/);
    expect(scope).toMatch(/pinLibraries\.length === 1 \? pinLibraries\[0\]/);
  });

  it('renders structured knowledge items as documents, not folder trees', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    const menu = readSrc('../../components/WritingKnowledgeAtMenu.tsx');
    expect(files).toMatch(/isStructuredKnowledgeNode/);
    expect(files).toMatch(/writing-knowledge-wiki-badge/);
    expect(files).toMatch(/>\s*Structured\s*</);
    expect(files).toMatch(/structured \? 'is-file' : 'is-folder'/);
    expect(menu).toMatch(/flattenVisibleKnowledgeNodes/);
    expect(menu).toMatch(/isStructuredKnowledgeNode/);
    expect(menu).toMatch(/>\s*Structured\s*</);
    expect(files).not.toMatch(/維基/);
    expect(menu).not.toMatch(/維基/);
  });

  it('pins a file from the FILES name click and previews from a trailing icon', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    const windowSrc = readSrc('../../components/ChatWindow.tsx');
    const css = readSrc('../../app/globals.css');
    expect(files).not.toMatch(/knowledgeMentionToken/);
    expect(files).not.toMatch(/insertMentionToken/);
    expect(files).not.toMatch(/onMentionFile/);
    expect(files).not.toMatch(/useWritingComposer/);
    expect(files).toMatch(/onSelectFolder\(library, child\.path\)/);
    expect(files.match(/activePins\.has\(pin\) \? ' is-active'/g)?.length).toBe(
      2,
    );
    expect(files).toMatch(/writing-knowledge-preview/);
    expect(files).toMatch(/aria-label=\{\`Preview \$\{label\}\`\}/);
    expect(files).toMatch(/stopPropagation/);
    expect(files).toMatch(/<Eye size=\{14\} \/>/);
    expect(files).toMatch(/onOpenFile\(/);
    expect(files).not.toMatch(
      /onClick=\{\(\) => \{\s*if \(child\.file\) \{\s*onOpenFile/,
    );
    expect(windowSrc).not.toMatch(/WritingComposerProvider/);
    expect(css).toMatch(/\.writing-knowledge-preview/);
    for (const src of [
      readSrc('../../components/MessageInput.tsx'),
      readSrc('../../components/EmptyChatMessageInput.tsx'),
    ]) {
      expect(src).not.toMatch(/useRegisterWritingComposerMention/);
      expect(src).toMatch(/WritingKnowledgeAtMenu/);
      expect(src).toMatch(/onPickMention/);
    }
  });
});
