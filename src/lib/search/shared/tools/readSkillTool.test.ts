import { describe, expect, it } from 'vitest';
import { createReadSkillTool } from './readSkillTool';

function textOf(result: { content: Array<{ type?: string; text?: string }> }): string {
  const first = result.content[0];
  return first && 'text' in first ? String(first.text) : '';
}

describe('createReadSkillTool', () => {
  it('returns infographic-poster instructions', async () => {
    const tool = createReadSkillTool();
    expect(tool.name).toBe('read_skill');
    expect(tool.label).toBe('Read skill');
    const result = await tool.execute('t1', { name: 'infographic-poster' });
    expect(result.details).toMatchObject({ ok: true, name: 'infographic-poster' });
    const text = textOf(result);
    expect(text).toMatch(/poster_save/);
    expect(text).toMatch(/infographic-poster/);
    expect(text).not.toMatch(/am_render/);
    expect(text).not.toMatch(/render_poster\.js/);
  });

  it('errors on unknown names and lists available skills', async () => {
    const tool = createReadSkillTool();
    const result = await tool.execute('t1', { name: 'nope' });
    expect(result.details).toMatchObject({ ok: false });
    const text = textOf(result);
    expect(text).toMatch(/unknown skill/i);
    expect(text).toMatch(/infographic-poster/);
  });

  it('rejects path traversal names', async () => {
    const tool = createReadSkillTool();
    const result = await tool.execute('t1', { name: '../etc/passwd' });
    expect(result.details).toMatchObject({ ok: false });
  });
});
