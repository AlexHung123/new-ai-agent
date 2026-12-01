import { describe, expect, it } from 'vitest';
import {
  applyProcessDone,
  applyProgressMessage,
  applyTextStarted,
  applyToolEnd,
  applyToolStart,
  createInitialProcess,
  displayToolLabel,
  friendlyToolName,
  liveProcessingCopy,
  visibleProcessSteps,
} from './agentProcess';

describe('createInitialProcess', () => {
  it('starts a running thinking step', () => {
    const process = createInitialProcess('msg-1');
    expect(process.messageId).toBe('msg-1');
    expect(process.status).toBe('running');
    expect(process.steps).toHaveLength(1);
    expect(process.steps[0]).toMatchObject({
      kind: 'thinking',
      status: 'running',
    });
  });
});

describe('friendlyToolName', () => {
  it('uses known labels for this app tools', () => {
    expect(friendlyToolName('es_bm25_search')).toBe('Search knowledge');
    expect(friendlyToolName('guide_search')).toBe('Search guide');
    expect(friendlyToolName('load_survey_questions')).toBe('Load survey');
    expect(friendlyToolName('read_skill')).toBe('Read skill');
    expect(friendlyToolName('poster_save')).toBe('Save poster');
    expect(friendlyToolName('create_studio_artifact')).toBe(
      'Create Studio artifact',
    );
  });


  it('falls back to spaced tool names', () => {
    expect(friendlyToolName('fs_read')).toBe('fs read');
    expect(friendlyToolName('fs_grep')).toBe('fs grep');
  });
});

describe('displayToolLabel', () => {
  it('prefers the tool label and falls back to friendlyToolName', () => {
    expect(displayToolLabel('fs_read', 'Read file')).toBe('Read file');
    expect(displayToolLabel('fs_read', '  ')).toBe('fs read');
    expect(displayToolLabel('es_bm25_search')).toBe('Search knowledge');
  });
});

describe('applyToolStart', () => {
  it('closes thinking and adds a running tool step', () => {
    const started = applyToolStart(
      createInitialProcess('msg-1'),
      'es_bm25_search',
    );
    expect(started?.steps[0]).toMatchObject({
      kind: 'thinking',
      status: 'done',
    });
    expect(started?.steps.at(-1)).toMatchObject({
      kind: 'tool',
      label: 'Search knowledge',
      detail: 'es_bm25_search',
      status: 'running',
    });
  });

  it('gives unique ids when the same tool starts twice in the same millisecond', () => {
    const first = applyToolStart(createInitialProcess('msg-1'), 'fs_read');
    const second = applyToolStart(first, 'fs_read');
    const toolIds = (second?.steps ?? [])
      .filter((s) => s.kind === 'tool')
      .map((s) => s.id);
    expect(toolIds).toHaveLength(2);
    expect(new Set(toolIds).size).toBe(2);
  });

  it('uses the tool-provided label when given', () => {
    const started = applyToolStart(
      createInitialProcess('msg-1'),
      'fs_read',
      undefined,
      'Read file',
    );
    expect(started?.steps.at(-1)).toMatchObject({
      kind: 'tool',
      label: 'Read file',
      detail: 'fs_read',
      status: 'running',
    });
  });

  it('keeps a previous running tool open when another starts', () => {
    const first = applyToolStart(
      createInitialProcess('msg-1'),
      'fs_read',
      'call-a',
    );
    const second = applyToolStart(first, 'fs_read', 'call-b');
    const tools = (second?.steps ?? []).filter((s) => s.kind === 'tool');
    expect(tools).toHaveLength(2);
    expect(tools.every((s) => s.status === 'running')).toBe(true);
    expect(tools.map((s) => s.toolCallId)).toEqual(['call-a', 'call-b']);
  });
});

describe('applyToolEnd', () => {
  it('marks the matching running tool as done', () => {
    const running = applyToolStart(
      createInitialProcess('msg-1'),
      'guide_search',
    );
    const ended = applyToolEnd(running, 'guide_search', true, '12 chunks');
    expect(ended?.steps.at(-1)).toMatchObject({
      kind: 'tool',
      status: 'done',
      detail: '12 chunks',
    });
  });

  it('marks the matching running tool as error', () => {
    const running = applyToolStart(
      createInitialProcess('msg-1'),
      'guide_search',
    );
    const ended = applyToolEnd(running, 'guide_search', false, 'timeout');
    expect(ended?.steps.at(-1)).toMatchObject({
      kind: 'tool',
      status: 'error',
      detail: 'timeout',
    });
  });

  it('ends only the matching parallel tool call', () => {
    const first = applyToolStart(
      createInitialProcess('msg-1'),
      'fs_read',
      'call-a',
    );
    const second = applyToolStart(first, 'fs_read', 'call-b');
    const ended = applyToolEnd(
      second,
      'fs_read',
      true,
      'Read a.md',
      'call-a',
    );
    const tools = (ended?.steps ?? []).filter((s) => s.kind === 'tool');
    expect(tools).toHaveLength(2);
    expect(tools.find((s) => s.toolCallId === 'call-a')).toMatchObject({
      status: 'done',
      detail: 'Read a.md',
    });
    expect(tools.find((s) => s.toolCallId === 'call-b')).toMatchObject({
      status: 'running',
    });
  });
});

describe('applyTextStarted', () => {
  it('adds a writing step once', () => {
    const once = applyTextStarted(createInitialProcess('msg-1'));
    const twice = applyTextStarted(once);
    expect(once?.steps.filter((s) => s.kind === 'writing')).toHaveLength(1);
    expect(twice?.steps.filter((s) => s.kind === 'writing')).toHaveLength(1);
    expect(once?.steps[0].status).toBe('done');
  });
});

describe('applyProgressMessage', () => {
  it('updates a single progress status step in place', () => {
    const first = applyProgressMessage(
      createInitialProcess('msg-1'),
      'Processing 1/3',
    );
    const second = applyProgressMessage(first, 'Processing 2/3');
    const statusSteps = second?.steps.filter((s) => s.kind === 'status');
    expect(statusSteps).toHaveLength(1);
    expect(statusSteps?.[0]).toMatchObject({
      label: 'Processing 2/3',
      status: 'info',
    });
  });
});

describe('applyProcessDone', () => {
  it('closes running steps and records source count', () => {
    const done = applyProcessDone(createInitialProcess('msg-1'), {
      sourceCount: 4,
    });
    expect(done?.status).toBe('done');
    expect(done?.sourceCount).toBe(4);
    expect(done?.steps.every((s) => s.status !== 'running')).toBe(true);
  });
});

describe('visibleProcessSteps', () => {
  it('hides the wrote-answer chip from the process panel', () => {
    const process = applyTextStarted(createInitialProcess('msg-1'));
    const visible = visibleProcessSteps(process?.steps ?? []);
    expect(visible.some((s) => s.kind === 'writing')).toBe(false);
    expect(visible).toHaveLength(1);
    expect(visible[0].kind).toBe('thinking');
  });
});

describe('liveProcessingCopy', () => {
  it('hides the indicator when the turn is not loading', () => {
    const copy = liveProcessingCopy({
      loading: false,
      process: createInitialProcess('msg-1'),
      now: Date.now(),
    });
    expect(copy.show).toBe(false);
  });

  it('shows a still-generating title while the stream is open', () => {
    const copy = liveProcessingCopy({
      loading: true,
      process: null,
      now: Date.now(),
    });
    expect(copy.show).toBe(true);
    expect(copy.title).toBe('Still generating…');
    expect(copy.detail).toBe('Working on your request');
  });

  it('surfaces the latest running step so a long pause still looks live', () => {
    const started = Date.now() - 12_000;
    const process = applyToolStart(
      createInitialProcess('msg-1'),
      'fs_read',
      'call-1',
    );
    const copy = liveProcessingCopy({
      loading: true,
      process,
      now: started + 12_000,
    });
    expect(copy.show).toBe(true);
    expect(copy.title).toBe('Still generating…');
    expect(copy.detail).toContain('fs read');
  });
});
