import { describe, expect, it } from 'vitest';
import {
  formatLoadedSkill,
  formatSkillsCatalog,
  listAgentSkills,
  readAgentSkill,
  readSkillAsset,
  withSkillsCatalog,
} from './registry';

describe('skill registry', () => {
  it('ships infographic-poster and not html-explainer', () => {
    const skills = listAgentSkills();
    expect(skills.map((s) => s.name)).toEqual(['infographic-poster']);
    expect(formatSkillsCatalog()).toMatch(/infographic-poster/);
    expect(formatSkillsCatalog()).toMatch(/read_skill/);
    expect(formatSkillsCatalog()).not.toMatch(/html-explainer/);
    const skill = readAgentSkill('infographic-poster');
    expect(skill?.content).toMatch(/poster_save/);
    expect(skill?.content).not.toMatch(/render_poster\.js/);
    expect(skill?.content).not.toMatch(/CHROME_PATH/);
    expect(withSkillsCatalog('You are a writing assistant.')).toMatch(
      /infographic-poster/,
    );
  });

  it('rejects unknown names and path traversal', () => {
    expect(readAgentSkill('nope')).toBeNull();
    expect(readAgentSkill('../etc/passwd')).toBeNull();
    expect(readAgentSkill('html-explainer/../html-explainer')).toBeNull();
    expect(readAgentSkill('')).toBeNull();
    expect(readSkillAsset('infographic-poster', '../registry.ts')).toBeNull();
    expect(readSkillAsset('infographic-poster', 'assets/poster-template.html')).toMatch(
      /REPLACE:/,
    );
  });

  it('wraps loaded skill content without a filesystem location', () => {
    const wrapped = formatLoadedSkill({
      name: 'example',
      description: 'Example skill',
      content: 'Do the task.',
    });
    expect(wrapped).toContain('<skill name="example">');
    expect(wrapped).toContain('Do the task.');
    expect(wrapped).not.toMatch(/location=/);
  });
});
