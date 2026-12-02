import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  STUDIO_COMING_SOON_TYPES,
  STUDIO_PHASE1_TYPES,
  STUDIO_TYPES,
} from './types';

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

  it('Open uses a near-fullscreen lightbox instead of a local embedId', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    const lightbox = readSrc('../../components/studio/StudioLightbox.tsx');
    expect(rail).toMatch(/StudioLightbox/);
    expect(rail).toMatch(/setLightboxItem/);
    expect(rail).not.toMatch(/embedId/);
    expect(lightbox).toMatch(/aria-label="Zoom in"/);
    expect(lightbox).toMatch(/sandbox="allow-scripts"/);
    expect(lightbox).toMatch(/srcDoc/);
  });

  it('contains the infographic at 100% and pans only after zooming in', () => {
    const lightbox = readSrc('../../components/studio/StudioLightbox.tsx');
    const css = readSrc('../../app/globals.css');
    const zoom = readSrc('./lightboxZoom.ts');
    expect(lightbox).toMatch(/lightboxImageLayout/);
    expect(lightbox).toMatch(/StudioLightboxImage/);
    expect(lightbox).toMatch(/data-can-pan/);
    expect(lightbox).not.toMatch(/transform: `scale\(\$\{zoom\}\)`/);
    expect(css).toMatch(/studio-lightbox-stage/);
    expect(css).toMatch(/data-can-pan/);
    expect(css).toMatch(
      /\.studio-lightbox-canvas img \{[^{}]*max-height: none;/,
    );
    expect(css).not.toMatch(
      /\.studio-lightbox-canvas img \{[^{}]*transform-origin/,
    );
    expect(zoom).toMatch(/export function containScale/);
    expect(zoom).toMatch(/canPan: zoom > 1/);
  });

  it('disables Infographic while a job is queued or running', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    const buttons = readSrc('../../components/studio/StudioTypeButtons.tsx');
    expect(rail).toMatch(/typeBusy/);
    expect(rail).toMatch(/status === ['"]queued['"]/);
    expect(rail).toMatch(/status === ['"]running['"]/);
    expect(rail).toMatch(/busyTypes=\{\{/);
    expect(buttons).toMatch(/onCreate\(type\)/);
    expect(buttons).toMatch(/STUDIO_TYPE_LABELS/);
    expect(buttons).toMatch(/busyTypes\?\.\[type\]/);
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
    const lightbox = readSrc('../../components/studio/StudioLightbox.tsx');
    expect(lightbox).toMatch(/\/api\/studio\/items\//);
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(rail).toMatch(/StudioLightbox/);
  });

  it('WritingPreviewPanel branches on kind studio', () => {
    const panel = readSrc('../../components/WritingPreviewPanel.tsx');
    expect(panel).toMatch(/kind === ['"]studio['"]/);
    expect(panel).toMatch(/StudioRail/);
    expect(panel).toMatch(/filePreviewSource\(active\.source\)/);
    expect(panel).not.toMatch(/source=\{active\.source\}/);
  });

  it('Studio infographic skill does not mention poster_save', () => {
    const skill = readSrc('./skills/infographic/SKILL.md');
    expect(skill).not.toMatch(/poster_save/);
    expect(skill).toMatch(/self-contained HTML/i);
  });

  it('Phase 1 types are infographic and html_poster', () => {
    const types = readSrc('./types.ts');
    expect(types).toMatch(
      /STUDIO_PHASE1_TYPES = \['infographic', 'html_poster'\]/,
    );
    expect(types).toMatch(/'html_poster'/);
    expect([...STUDIO_PHASE1_TYPES]).toEqual(['infographic', 'html_poster']);
    expect([...STUDIO_COMING_SOON_TYPES]).toEqual([
      'report',
      'quiz',
      'flashcards',
      'mind_map',
      'audio_overview',
      'slides',
      'video_overview',
    ]);
    expect(new Set([...STUDIO_PHASE1_TYPES, ...STUDIO_COMING_SOON_TYPES])).toEqual(
      new Set(STUDIO_TYPES),
    );
    expect(
      STUDIO_PHASE1_TYPES.some((type) =>
        (STUDIO_COMING_SOON_TYPES as readonly string[]).includes(type),
      ),
    ).toBe(false);
  });

  it('keeps Plus and omits Share', () => {
    const nav = readSrc('../../components/Navbar.tsx');
    expect(nav).toMatch(/\bPlus\b/);
    expect(nav).not.toMatch(/\bShare\b/);
  });

  it('uses a two-column action grid with Phase 1 types and others coming soon', () => {
    const buttons = readSrc('../../components/studio/StudioTypeButtons.tsx');
    expect(buttons).toMatch(/studio-type-grid/);
    expect(buttons).toMatch(/studio-type-card/);
    const css = readSrc('../../app/globals.css');
    expect(css).toMatch(
      /\.studio-type-card \{[^}]*flex-direction:\s*row/s,
    );
    expect(css).toMatch(/\.studio-type-card \{[^}]*min-height:\s*2\.75rem/s);
    expect(css).not.toMatch(/\.studio-type-card \{[^}]*min-height:\s*5\.5rem/s);
    expect(buttons).toMatch(/STUDIO_PHASE1_TYPES/);
    expect(buttons).toMatch(/STUDIO_COMING_SOON_TYPES/);
    expect(buttons).not.toMatch(/STUDIO_IMPLEMENTED_TYPES/);
    expect(buttons).toMatch(/StudioTypeIcon/);
    expect(buttons).toMatch(/STUDIO_TYPE_LABELS/);
    expect(buttons).toMatch(/onCreate\(type\)/);
    const soonBlock = buttons.slice(buttons.indexOf('STUDIO_COMING_SOON_TYPES.map'));
    expect(soonBlock).not.toMatch(/onClick/);
    expect(soonBlock).not.toMatch(/onCreate/);
    const types = readSrc('./types.ts');
    expect(types).toMatch(
      /STUDIO_PHASE1_TYPES = \['infographic', 'html_poster'\]/,
    );
    expect(types).toMatch(/STUDIO_COMING_SOON_TYPES/);
    expect(types).toMatch(/'infographic'/);
    expect(types).toMatch(/'html_poster'/);
    expect(types).toMatch(/'report'/);
    expect(types).toMatch(/'quiz'/);
    expect(types).toMatch(/'flashcards'/);
    expect(types).toMatch(/'mind_map'/);
    expect(types).toMatch(/'audio_overview'/);
    expect(types).toMatch(/'slides'/);
    expect(types).toMatch(/'video_overview'/);
    const labels = readSrc('./titles.ts');
    expect(labels).toMatch(/Audio overview/);
    expect(labels).toMatch(/Mind map/);
    expect(labels).toMatch(/Flashcards/);
    expect(labels).toMatch(/Quiz/);
    expect(labels).toMatch(/Slide deck/);
    expect(labels).toMatch(/Video overview/);
    expect(labels).toMatch(/html_poster: 'HTML'/);
    expect(labels).toMatch(/Infographic/);
    expect(labels).toMatch(/Report/);
    expect(buttons).toMatch(/Coming soon/);
    expect(buttons).toMatch(/className="studio-type-card is-soon"/);
    expect(buttons).toMatch(/disabled\s+title="Coming soon"/);
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(rail).toMatch(/infographic: typeBusy\('infographic'\)/);
    expect(rail).toMatch(/html_poster: typeBusy\('html_poster'\)/);
    expect(rail).not.toMatch(/report: typeBusy/);
    expect(rail).not.toMatch(/quiz: typeBusy/);
    expect(rail).not.toMatch(/flashcards: typeBusy/);
    expect(rail).not.toMatch(/mind_map: typeBusy/);
    expect(rail).not.toMatch(/audio_overview: typeBusy/);
    expect(rail).not.toMatch(/slides: typeBusy/);
  });

  it('lists artifacts with a type icon, title, source count and relative time', () => {
    const list = readSrc('../../components/studio/StudioItemList.tsx');
    expect(list).toMatch(/StudioTypeIcon/);
    expect(list).toMatch(/studio-item-icon/);
    expect(list).toMatch(/studioDisplayTitle/);
    expect(list).toMatch(/source_count === 1 \? 'source' : 'sources'/);
    expect(list).toMatch(/relativeTime/);
    expect(list).toMatch(/studio-item-error/);
    expect(list).toMatch(/item\.last_error/);
    expect(list).toMatch(/studioStageLabel/);
    expect(list).not.toMatch(/StudioItemThumbnail/);
    expect(list).not.toMatch(/studio-item-thumb/);
    expect(list).not.toMatch(/\/api\/studio\/items\//);
    const css = readSrc('../../app/globals.css');
    expect(css).toMatch(/\.studio-item-icon svg/);
    expect(css).not.toMatch(/\.studio-item-thumb/);
    const menu = readSrc('../../components/studio/StudioItemMenu.tsx');
    expect(menu).toMatch(/View prompt and sources/);
    expect(menu).toMatch(/Rename/);
    expect(menu).toMatch(/Regenerate/);
    expect(menu).not.toMatch(/studio-item-actions/);
  });

  it('opens a customise dialog before creating an infographic', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    const dialog = readSrc('../../components/studio/StudioCustomiseDialog.tsx');
    expect(rail).toMatch(/StudioCustomiseDialog/);
    expect(rail).toMatch(/setCustomiseType/);
    expect(rail).toMatch(/pins:/);
    expect(rail).toMatch(/focusMode/);
    expect(rail).toMatch(/visibleError/);
    expect(dialog).toMatch(/Customise infographic/);
    expect(dialog).toMatch(/Language/);
    expect(dialog).toMatch(/Orientation/);
    expect(dialog).toMatch(/Visual style/);
    expect(dialog).toMatch(/Level of detail/);
    expect(dialog).toMatch(/Sources/);
    expect(dialog).toMatch(/studio-sources-pill/);
    expect(dialog).toMatch(/1 source/);
    expect(dialog).toMatch(/sources/);
    expect(dialog).toMatch(/Select all/);
    expect(dialog).toMatch(/type="checkbox"/);
    expect(dialog).toMatch(/Describe the infographic/);
    expect(dialog).toMatch(/Cancel/);
    expect(dialog).toMatch(/Generate later/);
    expect(dialog).toMatch(/Confirm/);
    expect(dialog).toMatch(/confirmSources/);
    expect(dialog).toMatch(/setView\('customise'\)/);
    expect(dialog).toMatch(/Generate now/);
    expect(dialog).not.toMatch(/writing-knowledge-check/);
    expect(dialog).toMatch(/expandCustomiseSources/);
    expect(dialog).toMatch(/buildInfographicInstruction/);
    expect(dialog).toMatch(/Image resolution stays square/);
    expect(dialog).toMatch(/INFOGRAPHIC_STYLES/);
    expect(dialog).toMatch(/loadCustomiseOptions/);
  });

  it('gives HTML poster the same customise completeness', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    const dialog = readSrc('../../components/studio/StudioCustomiseDialog.tsx');
    expect(rail).toMatch(/Customise HTML poster|html_poster/);
    expect(dialog).toMatch(/Customise HTML poster/);
    expect(dialog).toMatch(/Describe the poster/);
    expect(dialog).toMatch(/This is not a ComfyUI resolution setting/);
    expect(dialog).toMatch(/Cancel/);
    expect(dialog).toMatch(/Generate now/);
  });

  it('has rename and view-prompt dialogs and a clear empty state', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    const rename = readSrc('../../components/studio/StudioRenameDialog.tsx');
    const prompt = readSrc('../../components/studio/StudioPromptDialog.tsx');
    expect(rail).toMatch(/Pin sources in FILES first/);
    expect(rail).toMatch(/StudioRenameDialog/);
    expect(rail).toMatch(/StudioPromptDialog/);
    expect(rename).toMatch(/Rename/);
    expect(prompt).toMatch(/Prompt and sources/);
    expect(prompt).toMatch(/item\.instruction/);
  });

  it('does not invent Comfy ResolutionSelector strings in the client instruction', () => {
    const src = readSrc('./instruction.ts');
    expect(src).toMatch(/Orientation: \$\{input\.orientation/);
    expect(src).not.toMatch(/1:1 \(Square\)/);
    expect(src).not.toMatch(/ResolutionSelector/);
    expect(src).not.toMatch(/aspect_ratio/);
  });
});

describe('studio stale regenerate and FILES source controls', () => {
  it('marks stale artifacts and offers one-click regenerate', () => {
    const list = readSrc('../../components/studio/StudioItemList.tsx');
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(list).toMatch(/isStudioItemStale/);
    expect(list).toMatch(/studio-item-stale/);
    expect(list).toMatch(/onQuickRegenerate/);
    expect(list).toMatch(/Regenerate/);
    expect(rail).toMatch(/onQuickRegenerate/);
    expect(rail).toMatch(/previousItemId: item.id/);
    expect(rail).toMatch(/Pin sources in FILES first\./);
    expect(rail).not.toMatch(/請先在 FILES 釘選來源/);
    expect(rail).not.toMatch(/EMPTY_PINS_COPY_ZH/);
  });
});

describe('studio phase 4 viewers', () => {
  it('renders interactive viewers for report, quiz, flashcards, mind map, audio and slides', () => {
    const view = readSrc('../../components/studio/StudioArtifactView.tsx');
    const lightbox = readSrc('../../components/studio/StudioLightbox.tsx');
    const preview = readSrc('../../components/studio/StudioItemPreview.tsx');
    expect(view).toMatch(/StudioQuizView/);
    expect(view).toMatch(/is-correct/);
    expect(view).toMatch(/Flip card/);
    expect(view).toMatch(/is-flipped/);
    expect(view).toMatch(/aria-expanded/);
    expect(view).toMatch(/content\?file=audio/);
    expect(view).toMatch(/Start slideshow/);
    expect(view).toMatch(/export=\$\{format\}/);
    expect(view).toMatch(/Download PDF/);
    expect(view).toMatch(/Download PPTX/);
    expect(lightbox).toMatch(/StudioArtifactView/);
    expect(preview).toMatch(/StudioArtifactView/);
  });
});
