import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readSrc(...parts: string[]): string {
  return readFileSync(path.join(__dirname, ...parts), 'utf8');
}

describe('native document preview wiring', () => {
  it('uses file-viewer for office and PDF, and markdown for source files', () => {
    const helper = readSrc('../writing/fileKind.ts');
    const knowledge = readSrc(
      '../../components/knowledge/KnowledgeFileManager.tsx',
    );
    const preview = readSrc('../../components/knowledge/KnowledgePreview.tsx');
    const writing = readSrc('../../components/WritingPreviewPanel.tsx');
    const documentPanel = readSrc('../../components/DocumentPreviewPanel.tsx');
    const viewer = readSrc('../../components/NativeDocumentPreview.tsx');
    const wrapper = readSrc('../../components/DocumentNativePreview.tsx');

    expect(helper).toMatch(/usesNativeDocumentPreview/);
    expect(helper).toMatch(/usesHtmlDocumentPreview/);
    expect(helper).toMatch(/usesInboxDocumentPreview/);
    expect(knowledge).toMatch(/usesInboxDocumentPreview/);
    expect(knowledge).toMatch(/content\?tree=inbox/);
    expect(knowledge).toMatch(/content\?tree=markdown/);
    expect(preview).toMatch(/DocumentNativePreview/);
    expect(preview).toMatch(/HtmlDocumentPreview/);
    expect(preview).toMatch(/markdown-to-jsx/);
    expect(preview).toMatch(/markdownPreviewContent/);
    expect(writing).toMatch(/usesNativeDocumentPreview/);
    expect(writing).toMatch(/usesInboxDocumentPreview/);
    expect(writing).toMatch(/HtmlDocumentPreview/);
    expect(writing).toMatch(/content\?tree=inbox/);
    expect(writing).toMatch(/content\?tree=markdown/);
    expect(writing).toMatch(/\/original/);
    expect(writing).toMatch(/DocumentNativePreview/);
    expect(writing).toMatch(/markdown-to-jsx/);
    expect(documentPanel).toMatch(/markdownPreviewContent/);
    expect(viewer).toMatch(/@file-viewer\/react/);
    expect(viewer).toMatch(/@file-viewer\/preset-office/);
    expect(viewer).toMatch(/imageRenderer/);
    expect(viewer).not.toMatch(/getAuthBearerHeaders/);
    expect(viewer).toMatch(/setDefaultFileViewerAssetBaseUrl/);
    expect(viewer).toMatch(/\/itms\/ai\/file-viewer\//);
    expect(wrapper).toMatch(/ssr: false/);
  });

  it('does not expose private files as unauthenticated public URLs', () => {
    const knowledge = readSrc(
      '../../components/knowledge/KnowledgeFileManager.tsx',
    );
    const writing = readSrc('../../components/WritingPreviewPanel.tsx');
    const viewer = readSrc('../../components/NativeDocumentPreview.tsx');
    expect(knowledge).toMatch(/getAuthBearerHeaders\(\)/);
    expect(writing).toMatch(/getAuthBearerHeaders\(\)/);
    expect(knowledge).not.toMatch(/tree=inbox[^\n]*credentials: 'include'/);
    expect(viewer).not.toMatch(/\/api\/knowledge\/files\//);
    expect(viewer).not.toMatch(/\/api\/writing\/files\//);
  });
});

describe('writing preview scroll for full markdown notes', () => {
  it('does not clamp or silently truncate note content, and the preview pane can scroll', () => {
    const css = readSrc('../../app/globals.css');
    const writing = readSrc('../../components/WritingPreviewPanel.tsx');
    const block = (selector: string) => {
      const needle = `\n${selector} {`;
      const start = css.indexOf(needle);
      if (start === -1) return '';
      const from = start + 1;
      const end = css.indexOf('\n}', from);
      return end === -1 ? '' : css.slice(from, end + 2);
    };
    const documentPreview = block('.document-preview');
    const body = block('.document-preview-body');
    const markdown = block('.document-preview-markdown');
    const shell = block('.file-viewer-shell');
    expect(documentPreview).toMatch(/flex: 1 1 0%/);
    expect(documentPreview).toMatch(/min-height: 0/);
    expect(body).toMatch(/overflow-y:\s*auto/);
    expect(body).toMatch(/min-height: 0/);
    expect(markdown).toMatch(/overflow:\s*auto/);
    expect(markdown).toMatch(/flex: 1 1 0%/);
    expect(shell).toMatch(/flex: 1 1 0%/);
    expect(shell).toMatch(/min-height: 0/);
    expect(writing).toMatch(/markdownPreviewContent/);
    expect(writing).toMatch(/<Markdown>\{displayContent\}<\/Markdown>/);
    expect(writing).not.toMatch(/max_lines|maxLines|max_bytes|line-clamp/);
  });
});
