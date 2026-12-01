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

describe('studio UI contracts', () => {
  it('RightPanelProvider owns health probe and item poll', () => {
    const ctx = readSrc('../../components/RightPanelContext.tsx');
    expect(ctx).toMatch(/openStudioTab/);
    expect(ctx).toMatch(/\/api\/studio\/health/);
    expect(ctx).toMatch(/\/api\/studio\/items/);
    expect(ctx).toMatch(/studioBootstrappedChatIds/);
    expect(ctx).toMatch(/studioDismissedChatIds/);
    expect(ctx).not.toMatch(/from '@\/lib\/studio\/config'/);
  });

  it('ignores studio item fetches after the chat switches', () => {
    const ctx = readSrc('../../components/RightPanelContext.tsx');
    expect(ctx).toMatch(/studioChatIdRef/);
    expect(ctx).toMatch(/studioChatIdRef\.current !== requestedChatId/);
  });

  it('StudioRail does not probe health or poll items', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(rail).not.toMatch(/\/api\/studio\/health/);
    expect(rail).not.toMatch(/setInterval/);
  });

  it('Open embed uses the tab studioItemId instead of local embedId', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(rail).toMatch(/studioItemId/);
    expect(rail).toMatch(/setStudioItemId/);
    expect(rail).not.toMatch(/embedId/);
    const ctx = readSrc('../../components/RightPanelContext.tsx');
    expect(ctx).toMatch(/setStudioItemId/);
  });

  it('disables Infographic while a job is queued or running', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    const buttons = readSrc('../../components/studio/StudioTypeButtons.tsx');
    expect(rail).toMatch(/typeBusy/);
    expect(rail).toMatch(/status === ['"]queued['"]/);
    expect(rail).toMatch(/status === ['"]running['"]/);
    expect(rail).toMatch(/busyTypes=\{\{/);
    expect(buttons).toMatch(/onCreate\('infographic'\)/);
    expect(buttons).toMatch(/onCreate\('html_poster'\)/);
    expect(buttons).toMatch(/HTML poster/);
    expect(buttons).toMatch(/busyTypes\?\.infographic/);
  });

  it('FILES header has a Studio recovery control', () => {
    const files = readSrc('../../components/WritingKnowledgeFiles.tsx');
    expect(files).toMatch(/aria-label="Open Studio"/);
    expect(files).toMatch(/openStudioTab\(\{\s*reason:\s*'user'/);
  });

  it('preview embed uses studio content route', () => {
    const embed = readSrc('../../components/studio/StudioHtmlEmbed.tsx');
    expect(embed).toMatch(/\/api\/studio\/items\//);
    expect(embed).toMatch(/srcDoc/);
    expect(embed).toMatch(/allow-scripts/);
    expect(embed).not.toMatch(/\/api\/knowledge\/files\//);
    expect(embed).not.toMatch(/html-pages/);
    const preview = readSrc('../../components/studio/StudioItemPreview.tsx');
    expect(preview).toMatch(/<img/);
    expect(preview).toMatch(/isStudioImageItem/);
    expect(preview).toMatch(/StudioHtmlEmbed/);
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(rail).toMatch(/StudioItemPreview/);
  });

  it('WritingPreviewPanel branches on kind studio', () => {
    const panel = readSrc('../../components/WritingPreviewPanel.tsx');
    expect(panel).toMatch(/kind === ['"]studio['"]/);
    expect(panel).toMatch(/StudioRail/);
  });

  it('Studio infographic skill does not mention poster_save', () => {
    const skill = readSrc('./skills/infographic/SKILL.md');
    expect(skill).not.toMatch(/poster_save/);
    expect(skill).toMatch(/self-contained HTML/i);
  });

  it('Phase 1 types are infographic and html_poster', () => {
    const types = readSrc('./types.ts');
    expect(types).toMatch(/STUDIO_PHASE1_TYPES = \['infographic', 'html_poster'\]/);
    expect(types).toMatch(/'html_poster'/);
  });

  it('keeps Plus and omits Share', () => {
    const nav = readSrc('../../components/Navbar.tsx');
    expect(nav).toMatch(/\bPlus\b/);
    expect(nav).not.toMatch(/\bShare\b/);
  });
});
