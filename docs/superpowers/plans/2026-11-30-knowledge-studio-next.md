# Knowledge Studio (Next.js) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> Sequencer: `docs/superpowers/plans/2026-11-30-knowledge-studio.md`. Spec: `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md`. Mac plan: `docs/superpowers/plans/2026-11-30-knowledge-studio-mac.md`.

**Goal:** Add a flag-off JWT proxy at `/itms/ai/api/studio/*`, reserve the private `studio/` Knowledge root, and ship a Studio tab on Agent Knowledge chats.

**Architecture:** Mirror `dochubClient.ts`: Next verifies JWT in middleware, sets `x-user-id`, and `studioClient` sends `X-User-Id` with `Authorization` stripped. Isolation is hide-on-read plus write-reserve, including id-based delete/content via an unfiltered tree walk. UI is `kind: 'studio'` inside `WritingPreviewPanel`; health probe and item poll live on `RightPanelProvider`.

**Tech Stack:** Next.js 15, Vitest, existing Knowledge helpers (`userIdFrom`, `isSafeRelativePath`, `isKnowledgeFocusMode`, `parseKnowledgePins`).

**Spec:** `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md` (K3–K8, K11–K14, K16, K22–K25, §6, §7.3, §11.1, PR 3/5/6).

## Global Constraints

Follow the sequencer file. Additional Next-only rules:

- Do not write new artifacts to `data/html-pages`. Do not JSON-parse Studio content bodies.
- Do not import Mac Python. When `studio.enabled` is false, routes 503 without calling upstream.
- `npx vitest run <file>`. No Playwright.
- Do not commit `data/config.json`.
- Windows commit messages: UTF-8 without BOM (see sequencer).

## Review Focus

1. Knowledge `DELETE` / content-by-id for a hidden `studio/` file → 400 `reserved`. Task 8.
2. Matcher omit `/api/studio/:path*` would allow `x-user-id` spoof. Task 4.
3. Item JSON to the browser has no `dochub_file_id`. Task 6.
4. Health probe does not re-insert a closed Studio tab. Task 9.
5. POST jobs for a non-knowledge `focusMode` → 400. Task 5.

## File map

| File | Responsibility |
|------|----------------|
| `src/lib/studio/types.ts` | Job, item, pin, config, phase-1 types |
| `src/lib/studio/config.ts` | `resolveStudioConfig`, `isStudioEnabled`, unavailable copy |
| `src/lib/studio/config.test.ts` | Config unit tests |
| `src/lib/studio/errors.ts` | `StudioError` |
| `src/lib/studio/pins.ts` | `isReservedStudioSource`, `validateStudioJobPins` |
| `src/lib/studio/pins.test.ts` | Pin validation |
| `src/lib/studio/studioClient.ts` | JSON client + byte content GET |
| `src/lib/studio/studioClient.test.ts` | Mock fetch |
| `src/lib/studio/stripItem.ts` | Drop `dochub_file_id` |
| `src/lib/studio/createStudioJobForUser.ts` | Shared helper for POST jobs and the chat tool |
| `src/lib/studio/createStudioJobForUser.test.ts` | Chat-row / pin / flag tests |
| `src/lib/studio/studioRoutes.test.ts` | Route handlers |
| `src/lib/studio/studioUi.test.ts` | `readFileSync` UI/middleware/topbar contracts |
| `src/lib/studio/skills/infographic/SKILL.md` | Canonical Studio skill (no `poster_save`) |
| `src/lib/studio/skills/infographic/assets/poster-template.html` | Copied template |
| `src/app/api/studio/health/route.ts` | JWT health proxy |
| `src/app/api/studio/jobs/route.ts` | POST jobs |
| `src/app/api/studio/jobs/[id]/route.ts` | GET job |
| `src/app/api/studio/items/route.ts` | GET list |
| `src/app/api/studio/items/[id]/route.ts` | GET / DELETE item |
| `src/app/api/studio/items/[id]/content/route.ts` | Byte proxy |
| `src/lib/knowledge/library.ts` | Hide + drop `studio` pins |
| `src/lib/knowledge/resolveFilePathById.ts` | Unfiltered id → path |
| `src/middleware.ts` | Both arrays |
| `src/lib/config/publicConfig.ts` | Secret `studio` |
| `src/lib/chat/writingPreviewTabs.ts` | `kind: 'studio'` |
| `src/components/RightPanelContext.tsx` | Probe, `openStudioTab`, poll |
| `src/components/WritingKnowledgeFiles.tsx` | Header Studio control |
| `src/components/WritingPreviewPanel.tsx` | `kind === 'studio'` branch |
| `src/components/studio/*` | Rail UI (no probe, no poll) |
| `src/lib/search/shared/tools/studioArtifactTool.ts` | Task 10 only |

---

### Task 1: Config, types, secret keys

**Files:**
- Create: `src/lib/studio/types.ts`
- Create: `src/lib/studio/config.ts`
- Test: `src/lib/studio/config.test.ts`
- Modify: `src/lib/config/publicConfig.ts` (`SECRET_CONFIG_KEYS`)
- Modify: `src/lib/config/publicConfig.test.ts`

**Interfaces:**
- Consumes: `configManager.getConfig` pattern from `src/lib/knowledge/config.ts`
- Produces:
  - `STUDIO_TYPES`, `STUDIO_PHASE1_TYPES`, `StudioType`, `StudioPin`, `StudioJob`, `StudioItem`, `StudioConfig`
  - `DEFAULT_STUDIO_BASE_URL = 'http://192.168.1.56/studio'`
  - `DEFAULT_STUDIO_TIMEOUT_MS = 60_000`
  - `DEFAULT_STUDIO_JOB_TIMEOUT_MS = 900_000`
  - `STUDIO_UNAVAILABLE_MESSAGE = 'Studio is unavailable.'`
  - `resolveStudioConfig(raw: unknown): StudioConfig`
  - `isStudioConfigured(config: StudioConfig): boolean` — non-empty `baseUrl`
  - `isStudioEnabled(config?: StudioConfig): boolean` — configured **and** `enabled === true`
  - `getStudioConfig(): StudioConfig`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/studio/config.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUDIO_BASE_URL,
  DEFAULT_STUDIO_JOB_TIMEOUT_MS,
  isStudioConfigured,
  isStudioEnabled,
  resolveStudioConfig,
  STUDIO_UNAVAILABLE_MESSAGE,
} from './config';

describe('resolveStudioConfig', () => {
  it('defaults to nginx origin, flag off, 15 minute job timeout', () => {
    const config = resolveStudioConfig(undefined);
    expect(config.enabled).toBe(false);
    expect(config.baseUrl).toBe(DEFAULT_STUDIO_BASE_URL);
    expect(config.timeoutMs).toBe(60_000);
    expect(config.jobTimeoutMs).toBe(DEFAULT_STUDIO_JOB_TIMEOUT_MS);
    expect(isStudioConfigured(config)).toBe(true);
    expect(isStudioEnabled(config)).toBe(false);
  });

  it('strips a trailing slash on baseUrl', () => {
    const config = resolveStudioConfig({
      enabled: true,
      baseUrl: 'http://192.168.1.56/studio/',
    });
    expect(config.baseUrl).toBe('http://192.168.1.56/studio');
    expect(isStudioEnabled(config)).toBe(true);
  });

  it('treats empty baseUrl as unconfigured even if enabled', () => {
    const config = resolveStudioConfig({ enabled: true, baseUrl: '   ' });
    expect(config.baseUrl).toBe('');
    expect(isStudioConfigured(config)).toBe(false);
    expect(isStudioEnabled(config)).toBe(false);
  });

  it('does not treat :8788 as a supported default', () => {
    expect(DEFAULT_STUDIO_BASE_URL).toBe('http://192.168.1.56/studio');
    expect(DEFAULT_STUDIO_BASE_URL).not.toMatch(/8788/);
    expect(STUDIO_UNAVAILABLE_MESSAGE).toBe('Studio is unavailable.');
  });
});
```

Add to `src/lib/config/publicConfig.test.ts` inside `publicConfigValues`:

```ts
  it('omits studio without mutating the input', () => {
    const input = {
      version: 1,
      studio: { baseUrl: 'http://192.168.1.56/studio', enabled: true },
      preferences: { theme: 'dark' },
    };
    const published = publicConfigValues(input);
    expect(published).not.toHaveProperty('studio');
    expect(input.studio.enabled).toBe(true);
  });
```

And in `isForbiddenConfigKey`:

```ts
    expect(isForbiddenConfigKey('studio')).toBe(true);
    expect(isForbiddenConfigKey('studio.baseUrl')).toBe(true);
    expect(isForbiddenConfigKey('studio.enabled')).toBe(true);
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/studio/config.test.ts src/lib/config/publicConfig.test.ts`
Expected: FAIL — `src/lib/studio/config.ts` not found; `isForbiddenConfigKey('studio')` is false.

- [ ] **Step 3: Write minimal implementation**

`src/lib/studio/types.ts`:

```ts
export const STUDIO_TYPES = [
  'infographic',
  'mind_map',
  'quiz',
  'slides',
  'audio_overview',
  'video_overview',
  'report',
  'flashcards',
] as const;
export type StudioType = (typeof STUDIO_TYPES)[number];
export const STUDIO_PHASE1_TYPES = ['infographic'] as const;

export type StudioPin = { library: 'private' | 'public'; path: string };

export type StudioJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export type StudioJob = {
  id: string;
  type: StudioType;
  status: StudioJobStatus;
  item_id: string;
  chat_id: string;
  created_at: string;
  stage?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
  last_error?: string | null;
  files_packed?: number | null;
  files_total?: number | null;
};

export type StudioItem = {
  id: string;
  type: StudioType;
  title: string;
  status: StudioJobStatus;
  stage?: string | null;
  job_id?: string | null;
  chat_id: string;
  source_count: number;
  files_packed?: number | null;
  files_total?: number | null;
  pins: StudioPin[];
  content_type?: string | null;
  relative_path?: string | null;
  created_at: string;
  updated_at: string;
  last_error?: string | null;
};

export type StudioConfig = {
  enabled: boolean;
  baseUrl: string;
  timeoutMs: number;
  jobTimeoutMs: number;
};
```

`src/lib/studio/config.ts` — copy parse helpers from `src/lib/knowledge/config.ts`. `enabled` is true only when the raw value is boolean `true` or string `'true'`. `getStudioConfig()` reads `configManager.getConfig('studio', undefined)`.

Add `'studio'` to `SECRET_CONFIG_KEYS` in `src/lib/config/publicConfig.ts`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/config.test.ts src/lib/config/publicConfig.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): add config, types, and secret studio key
```

---

### Task 2: Pin validation

**Files:**
- Create: `src/lib/studio/pins.ts`
- Test: `src/lib/studio/pins.test.ts`
- Modify: `src/lib/knowledge/library.ts` (add hide/reserve helpers used by pins and later isolation)
- Modify: `src/lib/knowledge/library.test.ts`

**Interfaces:**
- Consumes: `KnowledgePin`, `MAX_KNOWLEDGE_PINS`, `isSafeRelativePath` (`src/lib/knowledge/paths.ts`), `HIDDEN_PUBLIC_FOLDERS`
- Produces:
  - `HIDDEN_PRIVATE_FOLDERS = new Set(['studio'])`
  - `isHiddenPrivateFolder(path: string): boolean`
  - `pathHasStudioSegment(path: string): boolean`
  - `pathHasPublicSfcSegment(path: string): boolean`
  - `isReservedStudioSource(pin: { library: KnowledgeLibrary; path: string }): boolean`
  - `type StudioPinError = { status: 400 | 429; error: string; message: string }`
  - `validateStudioJobPins(pins: unknown): { ok: true; pins: StudioPin[] } | { ok: false } & StudioPinError`

`isReservedStudioSource` is true when any path segment is `studio`, **or** `library === 'public'` and any segment is in `HIDDEN_PUBLIC_FOLDERS`. Private `sfc/...` is **not** reserved.

- [ ] **Step 1: Write the failing tests**

`src/lib/studio/pins.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  isReservedStudioSource,
  validateStudioJobPins,
} from './pins';

describe('isReservedStudioSource', () => {
  it('rejects any studio segment', () => {
    expect(
      isReservedStudioSource({ library: 'private', path: 'studio' }),
    ).toBe(true);
    expect(
      isReservedStudioSource({ library: 'private', path: 'notes/studio/x' }),
    ).toBe(true);
  });

  it('rejects public sfc segments and allows private sfc', () => {
    expect(
      isReservedStudioSource({ library: 'public', path: 'sfc' }),
    ).toBe(true);
    expect(
      isReservedStudioSource({ library: 'public', path: 'guides/sfc/x' }),
    ).toBe(true);
    expect(
      isReservedStudioSource({ library: 'private', path: 'sfc/testing2' }),
    ).toBe(false);
  });
});

describe('validateStudioJobPins', () => {
  it('requires a non-empty pin list', () => {
    const result = validateStudioJobPins([]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error).toBe('bad_request');
      expect(result.message).toBe('Pin a Knowledge folder first.');
    }
  });

  it('rejects public:sfc, private:studio, and ..', () => {
    expect(
      validateStudioJobPins([{ library: 'public', path: 'sfc' }]).ok,
    ).toBe(false);
    expect(
      validateStudioJobPins([{ library: 'private', path: 'studio' }]).ok,
    ).toBe(false);
    expect(
      validateStudioJobPins([{ library: 'private', path: '../x' }]).ok,
    ).toBe(false);
  });

  it('accepts private:sfc/testing2 and private:notes', () => {
    const result = validateStudioJobPins([
      { library: 'private', path: 'sfc/testing2' },
      { library: 'private', path: 'notes' },
    ]);
    expect(result.ok).toBe(true);
  });

  it('caps at 5 pins', () => {
    const pins = [1, 2, 3, 4, 5, 6].map((n) => ({
      library: 'private' as const,
      path: `n${n}`,
    }));
    const result = validateStudioJobPins(pins);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toBe('You can pin up to 5 folders or files.');
    }
  });
});
```

Add to `library.test.ts`:

```ts
  it('treats private studio as a hidden private folder', () => {
    expect(isHiddenPrivateFolder('studio')).toBe(true);
    expect(isHiddenPrivateFolder('studio/a1b2')).toBe(true);
    expect(isHiddenPrivateFolder('notes')).toBe(false);
    expect(pathHasStudioSegment('notes/studio/x')).toBe(true);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/studio/pins.test.ts src/lib/knowledge/library.test.ts`
Expected: FAIL — missing exports.

- [ ] **Step 3: Write minimal implementation**

Add the helpers to `library.ts` exactly as spec §7.3. `validateStudioJobPins` in `pins.ts` uses those helpers plus `isSafeRelativePath`. Empty / non-array → `bad_request` / `Pin a Knowledge folder first.` Unknown library → `library must be private or public`. Empty path → `path is required`. Unsafe path or reserved source → `bad_path` (reserved studio message: `Studio artifacts cannot be used as sources.`). More than `MAX_KNOWLEDGE_PINS` → `You can pin up to 5 folders or files.`

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/pins.test.ts src/lib/knowledge/library.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): validate pins and reserve studio sources
```

---

### Task 3: studioClient

**Files:**
- Create: `src/lib/studio/errors.ts`
- Create: `src/lib/studio/stripItem.ts`
- Create: `src/lib/studio/studioClient.ts`
- Test: `src/lib/studio/studioClient.test.ts`

**Interfaces:**
- Consumes: `getStudioConfig`, `isStudioConfigured`, `isStudioEnabled`, `STUDIO_UNAVAILABLE_MESSAGE`
- Produces:
  - `class StudioError extends Error { status: number; code?: string }`
  - `unavailableStudioError(): StudioError` — 503, `STUDIO_UNAVAILABLE_MESSAGE`
  - `stripStudioItem<T>(value: T): T` — if object, omit `dochub_file_id`
  - `stripStudioItemsPayload(body: unknown): unknown`
  - `StudioClientDeps = { fetch?: typeof fetch; config?: StudioConfig }`
  - `createStudioJob(userId, body, deps?): Promise<{ job: StudioJob }>` — **202 is success**
  - `getStudioJob(userId, id, deps?)`
  - `listStudioItems(userId, chatId, deps?): Promise<{ items: StudioItem[] }>`
  - `getStudioItem(userId, id, deps?)`
  - `deleteStudioItem(userId, id, deps?)`
  - `getStudioHealth(deps?): Promise<{ ok: boolean; service: string }>`
  - `getStudioItemContent(userId, id, opts?: { download?: boolean }, deps?): Promise<{ bytes: Uint8Array; contentType: string; headers: Headers }>`

JSON `send` concatenates `config.baseUrl + path` (e.g. `/v1/studio/jobs`). Headers: `X-User-Id`, **delete `Authorization`**. Network/timeout/`enabled` false → `unavailableStudioError()`. HTTP ≥400 → `StudioError` with `message`/`error` from JSON.

`getStudioItemContent` copies `getFileContent` in `dochubClient.ts`: `arrayBuffer()`, never `JSON.parse` the body. Path `/v1/studio/items/${id}/content` plus `?download=1` when requested.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it, vi } from 'vitest';
import { createStudioJob, getStudioItemContent } from './studioClient';
import { stripStudioItem } from './stripItem';
import type { StudioConfig } from './types';

const config: StudioConfig = {
  enabled: true,
  baseUrl: 'http://192.168.1.56/studio',
  timeoutMs: 60_000,
  jobTimeoutMs: 900_000,
};

describe('createStudioJob', () => {
  it('treats HTTP 202 as success and sets X-User-Id without Authorization', async () => {
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('http://192.168.1.56/studio/v1/studio/jobs');
      const headers = new Headers(init?.headers);
      expect(headers.get('X-User-Id')).toBe('1');
      expect(headers.get('Authorization')).toBeNull();
      return new Response(
        JSON.stringify({
          job: {
            id: 'job_1',
            type: 'infographic',
            status: 'queued',
            item_id: 'a1b2c3d4e5f6g7h8',
            chat_id: 'c1',
            created_at: '2026-11-30T00:00:00Z',
          },
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    });
    const result = await createStudioJob(
      '1',
      {
        type: 'infographic',
        chatId: 'c1',
        pins: [{ library: 'private', path: 'notes' }],
      },
      { fetch: fetchFn, config },
    );
    expect(result.job.id).toBe('job_1');
  });
});

describe('getStudioItemContent', () => {
  it('returns bytes and does not JSON-parse the body', async () => {
    const html = '<html><body>ok</body></html>';
    const fetchFn = vi.fn(async () => {
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'",
        },
      });
    });
    const result = await getStudioItemContent('1', 'item1', {}, { fetch: fetchFn, config });
    expect(new TextDecoder().decode(result.bytes)).toBe(html);
    expect(result.contentType).toMatch(/text\/html/);
  });
});

describe('stripStudioItem', () => {
  it('omits dochub_file_id', () => {
    expect(
      stripStudioItem({ id: 'a', dochub_file_id: 'secret', title: 't' }),
    ).toEqual({ id: 'a', title: 't' });
  });
});
```

Also test: `enabled: false` → throws 503 without fetch; JSON 409 surfaces `StudioError` with `code`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/studio/studioClient.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Write minimal implementation**

Copy `userHeaders` / `send` structure from `dochubClient.ts`. For 202, still parse JSON and return it. `getStudioItemContent` must not call `send()`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/studioClient.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): add Studio HTTP client and strip dochub_file_id
```

---

### Task 4: Middleware + health route

**Files:**
- Modify: `src/middleware.ts` (`PROTECTED_ROUTES` ~line 6, `matcher` ~line 70)
- Create: `src/app/api/studio/health/route.ts`
- Test: `src/lib/studio/studioUi.test.ts` (start this file)
- Test: `src/lib/studio/studioRoutes.test.ts` (start this file)

**Interfaces:**
- Consumes: `isStudioEnabled`, `getStudioHealth`, `userIdFrom`, `unauthorized`
- Produces: `GET /api/studio/health` — 401 without `x-user-id`; 503 when disabled; else upstream health JSON

- [ ] **Step 1: Write the failing tests**

`studioUi.test.ts`:

```ts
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
```

`studioRoutes.test.ts` — mock `getStudioHealth` / `isStudioEnabled` like `knowledgeRoutes.test.ts`:

```ts
it('GET health 401 without x-user-id', async () => {
  const res = await GET_HEALTH(req('http://localhost/itms/ai/api/studio/health'));
  expect(res.status).toBe(401);
});

it('GET health 503 when disabled and does not call Studio', async () => {
  isStudioEnabled.mockReturnValue(false);
  const res = await GET_HEALTH(
    req('http://localhost/itms/ai/api/studio/health', { userId: '1' }),
  );
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ message: 'Studio is unavailable.' });
  expect(getStudioHealth).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/studio/studioUi.test.ts src/lib/studio/studioRoutes.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Add `'/api/studio'` to `PROTECTED_ROUTES` and `'/api/studio/:path*'` to `matcher`. Health route: `userIdFrom` → 401; `!isStudioEnabled()` → 503; else `getStudioHealth()` and return JSON. Catch `StudioError` like `jsonFromUnknownError`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/studioUi.test.ts src/lib/studio/studioRoutes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): protect /api/studio and add health proxy
```

---

### Task 5: createStudioJobForUser + POST /api/studio/jobs

**Files:**
- Create: `src/lib/studio/createStudioJobForUser.ts`
- Test: `src/lib/studio/createStudioJobForUser.test.ts`
- Create: `src/app/api/studio/jobs/route.ts`
- Create: `src/app/api/studio/jobs/[id]/route.ts`
- Modify: `src/lib/studio/studioRoutes.test.ts`

**Interfaces:**
- Consumes: `validateStudioJobPins`, `createStudioJob`, `isStudioEnabled`, `isKnowledgeFocusMode` (`@/lib/agents`), `parseKnowledgePins`, `STUDIO_PHASE1_TYPES`
- Produces:

```ts
export type StudioChatRow = {
  id: string;
  userId: string;
  focusMode: string;
  knowledgeFolder: string | null;
};

export type CreateStudioJobBody = {
  type: string;
  title?: string;
  instruction?: string;
  pins?: StudioPin[];
  previousItemId?: string;
  chatId?: string;
};

export async function createStudioJobForUser(input: {
  userId: string;
  chatId: string;
  body: CreateStudioJobBody;
  loadChat?: (chatId: string) => Promise<StudioChatRow | null>;
  createJob?: typeof createStudioJob;
}): Promise<{ job: StudioJob }>
```

Default `loadChat` uses `db.query.chats.findFirst({ where: eq(chats.id, chatId) })` and maps `id`, `userId`, `focusMode`, `knowledgeFolder`. Tests inject `loadChat`.

Steps inside the helper:
1. If `!isStudioEnabled()` throw `unavailableStudioError()`.
2. `chat = await loadChat(chatId)`; missing or `chat.userId !== userId` → throw `StudioError(404, 'Chat not found.', 'not_found')`.
3. If `!isKnowledgeFocusMode(chat.focusMode)` → `StudioError(400, 'Studio is only available on Agent Knowledge chats.', 'bad_request')`.
4. Pins = `body.pins` if non-empty array, else `parseKnowledgePins(chat.knowledgeFolder)` mapped to `{library, path}`.
5. `validateStudioJobPins`; on failure throw `StudioError(status, message, error)`.
6. `type` must be in `STUDIO_PHASE1_TYPES` else `unsupported_type` / `Studio type is not available.`
7. `instruction` longer than 4096 UTF-8 chars → 400. `title` longer than 200 → 400.
8. `createJob(userId, { type, title, instruction, pins, previousItemId, chatId })`.
9. Treat 202 as success (client already does).

POST route: `userIdFrom`, parse JSON, `chatId` from body required, call helper, **`NextResponse.json(body, { status: 202 })`**. Map `StudioError` to `{ error, message }` with that status.

GET job: proxy `getStudioJob`.

- [ ] **Step 1: Write the failing tests**

`createStudioJobForUser.test.ts` cases:
- missing chat → 404, `createJob` not called
- wrong `userId` on chat → 404
- `focusMode: 'agentHtml'` → 400
- empty pins on chat and body → 400 `Pin a Knowledge folder first.`
- `type: 'quiz'` → 400 `unsupported_type`
- happy path uses chat `knowledgeFolder` `private:notes` and `createJob` called with `userId` `'1'` and those pins

`studioRoutes.test.ts`:
- POST 401 without user
- POST returns **status 202**
- POST `type: 'slides'` 400 without calling client

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/studio/createStudioJobForUser.test.ts src/lib/studio/studioRoutes.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/createStudioJobForUser.test.ts src/lib/studio/studioRoutes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): add createStudioJobForUser and POST /api/studio/jobs
```

---

### Task 6: Items list, get, delete, content

**Files:**
- Create: `src/app/api/studio/items/route.ts`
- Create: `src/app/api/studio/items/[id]/route.ts`
- Create: `src/app/api/studio/items/[id]/content/route.ts`
- Modify: `src/lib/studio/studioRoutes.test.ts`

**Interfaces:**
- Consumes: `listStudioItems`, `getStudioItem`, `deleteStudioItem`, `getStudioItemContent`, `stripStudioItem`, `stripStudioItemsPayload`, `loadChat` same as Task 5
- Produces: routes in spec §6.3

GET list: require `chatId` query → 400 `chatId is required.` Load chat (404 if missing/wrong user). Proxy list. **Strip `dochub_file_id`** from every item before `NextResponse.json`.

GET item / DELETE: proxy; strip on GET JSON; DELETE 200 `{ok:true,id}`.

GET content: `getStudioItemContent`; return `new NextResponse(Buffer.from(bytes), { headers })` forwarding `Content-Type`, `Content-Security-Policy`, `X-Content-Type-Options`, `Content-Disposition`, `Cache-Control`. Query `download=1` passed through. Do not JSON-parse.

- [ ] **Step 1: Write the failing tests**

- GET items 400 without `chatId`
- GET items 404 when `loadChat` returns null
- GET items strips `dochub_file_id` even if upstream returns it
- GET content returns `text/html` body `hello` from mocked bytes
- GET content mock is called with `userId` `'1'`

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/studio/studioRoutes.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/studioRoutes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): proxy studio items and byte content
```

---

### Task 7: Hide `studio/` on read and drop persisted pins

**Files:**
- Modify: `src/lib/knowledge/library.ts` (`parseKnowledgePins` / `uniqueKnowledgePins` / `isUsablePin`)
- Modify: `src/lib/knowledge/library.test.ts`
- Modify: `src/app/api/knowledge/tree/route.ts` (`visibleTree`)
- Modify: `src/app/api/knowledge/search/route.ts` (filter private `studio/` hits)
- Modify: `src/lib/search/shared/tools/dochubTools.ts` (drop hits under private `studio` or public `sfc`)
- Modify: `src/lib/knowledge/writingPin.ts` (`isPinableFolder` skip hidden private)
- Modify: `src/lib/search/shared/runtime/loadWritingTurnContext.ts` (private tree currently unfiltered; public uses `isHiddenPublicFolder` at lines 43–45)
- Modify: `src/lib/search/shared/runtime/loadWritingTurnContext.test.ts`
- Test: `src/lib/knowledge/knowledgeRoutes.test.ts`
- Test: `src/lib/knowledge/knowledgeUi.test.ts` if it asserts tree filter

**Interfaces:**
- Consumes: `isHiddenPrivateFolder`, `pathHasStudioSegment` from Task 2
- Produces: private tree without `studio/` children; `parseKnowledgePins('private:studio')` → `[]`; search/tools drop those hits. **Do not** drop private `sfc/…`.

- [ ] **Step 1: Write the failing tests**

`library.test.ts`:

```ts
  it('drops persisted private:studio pins', () => {
    expect(parseKnowledgePins('private:studio')).toEqual([]);
    expect(parseKnowledgePins('private:studio/a1b2')).toEqual([]);
    expect(parseKnowledgePins('private:notes')).toEqual([
      { library: 'private', path: 'notes' },
    ]);
  });
```

`knowledgeRoutes.test.ts`: GET tree with a private child `studio` is absent after filter (mock `getTree` returning that child). POST search private hit `studio/x.md` is filtered out.

Contract: `tree/route.ts` source matches `isHiddenPrivateFolder`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/knowledge/library.test.ts src/lib/knowledge/knowledgeRoutes.test.ts`
Expected: FAIL — pins still parse `private:studio`

- [ ] **Step 3: Write minimal implementation**

In `isUsablePin`: if `isHiddenPrivateFolder(pin.path)` return false. In `tree/route.ts` `visibleTree`, when `library === 'private'` apply `filterTree(tree, (node) => !isHiddenPrivateFolder(node.path))` (public already uses `isHiddenPublicFolder`). In `loadWritingTurnContext.ts`, after loading `privateTree`, also `filterTree(priv, (node) => !isHiddenPrivateFolder(node.path || ''))` — today only the public tree is filtered (lines 43–45). Search: skip private hits whose path first segment is `studio`. `dochubTools` drop hits with `pathHasStudioSegment` or (`library==='public'` && hidden public); do not drop private `sfc`. `isPinableFolder`: skip hidden private.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/knowledge/library.test.ts src/lib/knowledge/knowledgeRoutes.test.ts src/lib/knowledge/writingPin.test.ts src/lib/search/shared/tools/dochubTools.test.ts src/lib/search/shared/runtime/loadWritingTurnContext.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(knowledge): hide private studio folder and drop studio pins
```

---

### Task 8: Write-reserve path and id (fail closed)

**Files:**
- Create: `src/lib/knowledge/resolveFilePathById.ts`
- Test: `src/lib/knowledge/resolveFilePathById.test.ts`
- Modify: `src/app/api/knowledge/folders/route.ts`
- Modify: `src/app/api/knowledge/files/route.ts`
- Modify: `src/app/api/knowledge/folders/delete/route.ts`
- Modify: `src/app/api/knowledge/files/delete/route.ts`
- Modify: `src/app/api/knowledge/files/[id]/route.ts`
- Modify: `src/app/api/knowledge/files/[id]/content/route.ts`
- Modify: `src/lib/knowledge/knowledgeRoutes.test.ts`

**Interfaces:**
- Consumes: `getTree` from `dochubClient` **without** `filterTree`
- Produces:

```ts
export async function resolveFilePathById(
  userId: string,
  fileId: string,
  deps?: { getTree?: typeof getTree },
): Promise<{ library: KnowledgeLibrary; path: string } | null>
```

Walk unfiltered private tree then public tree for `node.file.id === fileId`. Use `node.path`, else `file.inbox_relpath` / `file.markdown_relpath`. Return null if missing.

Helper `reservedStudioResponse()` → 400 `{ error: 'reserved', message: 'That folder name is reserved.' }`.

Path-based: if first segment of request path / `relative_path` is `studio` → that 400. Do not call Dochub mutate.

Id-based DELETE and content GET: `resolveFilePathById`; if null **or** first segment `studio` → 400 `reserved`. **Do not** call `deleteFileById` / `getFileContent`.

- [ ] **Step 1: Write the failing tests**

`resolveFilePathById.test.ts`: finds `file.id` under `studio/abc/infographic.html` on an unfiltered tree mock.

`knowledgeRoutes.test.ts` (this is the fail-open guard):

```ts
  it('DELETE file by id returns 400 reserved for studio files even when tree hides studio', async () => {
    getTree.mockImplementation(async (_userId, deps) => {
      if (deps?.library === 'private') {
        return {
          user_id: '1',
          library: 'private',
          tree: {
            type: 'dir',
            name: '',
            path: '',
            children: [
              {
                type: 'dir',
                name: 'studio',
                path: 'studio',
                children: [
                  {
                    type: 'file',
                    name: 'infographic.html',
                    path: 'studio/abc/infographic.html',
                    file: { id: 'studio-file-1' },
                  },
                ],
              },
            ],
          },
        };
      }
      return { user_id: '1', tree: { type: 'dir', name: '', path: '', children: [] } };
    });
    const res = await DELETE_FILE_ID(
      req('http://localhost/itms/ai/api/knowledge/files/studio-file-1', {
        method: 'DELETE',
        userId: '1',
      }),
      { params: Promise.resolve({ id: 'studio-file-1' }) },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'reserved' });
    expect(deleteFileById).not.toHaveBeenCalled();
  });
```

Also: POST folders `path: 'studio'` 400; POST files `relative_path: 'studio/x.html'` 400; GET content-by-id same 400.

Keep an existing test that GET tree does **not** include the `studio` child (Task 7 filter still applies on the tree route).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/knowledge/resolveFilePathById.test.ts src/lib/knowledge/knowledgeRoutes.test.ts`
Expected: FAIL — today's `files/[id]/route.ts` calls `deleteFileById` with no path lookup.

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/knowledge/resolveFilePathById.test.ts src/lib/knowledge/knowledgeRoutes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
fix(knowledge): reserve studio path and id-based delete/content
```

---

### Task 9: Studio tab UI (contract tests)

**Files:**
- Modify: `src/lib/chat/writingPreviewTabs.ts`
- Modify: `src/lib/chat/writingPreviewTabs.test.ts`
- Modify: `src/components/RightPanelContext.tsx`
- Modify: `src/components/WritingKnowledgeFiles.tsx`
- Modify: `src/components/WritingPreviewPanel.tsx`
- Create: `src/components/studio/StudioRail.tsx`
- Create: `src/components/studio/StudioTypeButtons.tsx`
- Create: `src/components/studio/StudioItemList.tsx`
- Create: `src/components/studio/StudioHtmlEmbed.tsx`
- Modify: `src/app/globals.css`
- Modify: `src/lib/studio/studioUi.test.ts`
- Create: `src/lib/studio/skills/infographic/SKILL.md`
- Create: `src/lib/studio/skills/infographic/assets/poster-template.html` (copy from `skills/infographic-poster/assets/poster-template.html`)

**Interfaces:**
- Consumes: `openPreviewTab`, `useChat`, `parseKnowledgePins`, `isKnowledgeFocusMode`, `getAuthHeaders`
- Produces:
  - `PreviewTab.kind` includes `'studio'`; `studioTabId()` returns `'studio'`; optional `studioItemId`
  - `openStudioTab({ reason: 'bootstrap' | 'user' })`
  - Context fields: `studioItems`, `studioItemsError`, `refreshStudioItems`, `studioAvailable`, `openStudioTab`
  - FILES header button `aria-label="Open Studio"` only when `studioAvailable`
  - `StudioHtmlEmbed` fetches `/itms/ai/api/studio/items/${id}/content` (not `/api/knowledge/files/`, not `/api/html-pages/`)
  - Skill file contains no `poster_save`

**Do not** put health probe or poll interval in `StudioRail`.

`openStudioTab` behavior (spec §6.8): once-per-chat bootstrap; user reason always `showPanel()`; bootstrap does not steal an active file tab; close adds dismissed set; health is not an interval.

Poll: `GET /itms/ai/api/studio/items?chatId=` every 1.5s while any item is `queued`/`running`, independent of `active.kind`. Cap `jobTimeoutMs`. Stop on leave chat.

Empty pins copy: `I don't see any sources. Pin a folder from FILES first.`

Type buttons: Infographic only.

- [ ] **Step 1: Write the failing contract tests**

Extend `writingPreviewTabs` tests: `studioTabId() === 'studio'`; `openPreviewTab` accepts `{ id: 'studio', kind: 'studio', label: 'Studio' }`.

`studioUi.test.ts`:

```ts
  it('RightPanelProvider owns health probe and item poll', () => {
    const ctx = readSrc('../../components/RightPanelContext.tsx');
    expect(ctx).toMatch(/openStudioTab/);
    expect(ctx).toMatch(/\/api\/studio\/health/);
    expect(ctx).toMatch(/\/api\/studio\/items/);
    expect(ctx).toMatch(/studioBootstrappedChatIds/);
    expect(ctx).toMatch(/studioDismissedChatIds/);
  });

  it('StudioRail does not probe health or poll items', () => {
    const rail = readSrc('../../components/studio/StudioRail.tsx');
    expect(rail).not.toMatch(/\/api\/studio\/health/);
    expect(rail).not.toMatch(/setInterval/);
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

  it('keeps Plus and omits Share', () => {
    const nav = readSrc('../../components/Navbar.tsx');
    expect(nav).toMatch(/\bPlus\b/);
    expect(nav).not.toMatch(/\bShare\b/);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/studio/studioUi.test.ts src/lib/chat/writingPreviewTabs.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Follow spec §6.8. Copy `HtmlPageEmbed` for `StudioHtmlEmbed` but fetch `/itms/ai/api/studio/items/${id}/content`. Studio skill: HTML rules from `skills/infographic-poster/SKILL.md` **without** workflow steps 4–6 (`poster_save`, chat href). Copy the template file.

CSS: `.studio-rail`, `.studio-item`, reuse `--wiki-border`. Default rail width unchanged (`RIGHT_PANEL_DEFAULT_WIDTH`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/studio/studioUi.test.ts src/lib/chat/writingPreviewTabs.test.ts src/lib/chat/chatTopbar.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): add Studio tab, FILES control, and infographic skill
```

---

### Task 10: Optional `create_studio_artifact` tool

Do this **after** Task 9 and after Mac stub or real worker is usable. Skip if shipping UI-only Phase 1.

**Files:**
- Create: `src/lib/search/shared/tools/studioArtifactTool.ts`
- Test: `src/lib/search/shared/tools/studioArtifactTool.test.ts`
- Modify: `src/lib/search/shared/agent/getSharedAgentContext.ts` (`writing-agent-template` tools + `SHARED_AGENT_CONTEXT_REV` currently 21 → 22)
- Modify: `src/lib/search/writingAgent.ts` / `writingToolsForTurn` to append the tool when `isStudioEnabled()`
- Modify: `src/lib/chat/agentProcess.ts` `TOOL_LABELS`: `create_studio_artifact: 'Create Studio artifact'`
- Modify: `src/lib/html/htmlComposer.test.ts` and `writingAgent.wiring.test.ts` — they currently expect `tools: ['search', 'read', 'list', 'read_skill', 'poster_save']`. Keep `poster_save`. When flag off, list unchanged; when asserting source, allow `create_studio_artifact` only inside `writingToolsForTurn` gated by enabled.

**Interfaces:**
- Consumes: `createStudioJobForUser` from Task 5, `getWritingTurnContext`, `writingTurnScopes`
- Produces: tool name `create_studio_artifact`; parameters `{ type, title?, instruction? }` only — **no `user_id`, no `pins`**

Execute:
1. No `userId` → `{ ok:false, error:'No user bound' }`
2. Empty pins → `{ ok:false, error:'Pin a Knowledge folder first.' }`
3. No `x-chat-id` / ctx chatId → `{ ok:false, error:'chatId is required' }`
4. `!isStudioEnabled()` → `{ ok:false, error: STUDIO_UNAVAILABLE_MESSAGE }`
5. `await createStudioJobForUser({ userId, chatId, body: { type, title, instruction, pins } })`
6. Return `{ ok:true, jobId, itemId, instruction: 'Tell the user the item will appear in Studio. Do not paste HTML.' }`

- [ ] **Step 1: Write the failing tests**

```ts
  it('does not fetch /api/studio/jobs', () => {
    const src = readFileSync(
      path.join(__dirname, 'studioArtifactTool.ts'),
      'utf8',
    );
    expect(src).not.toMatch(/fetch\(/);
    expect(src).not.toMatch(/\/api\/studio\/jobs/);
    expect(src).toMatch(/createStudioJobForUser/);
  });

  it('schema omits user_id and pins', () => {
    const src = readFileSync(
      path.join(__dirname, 'studioArtifactTool.ts'),
      'utf8',
    );
    expect(src).toMatch(/create_studio_artifact/);
    expect(src).not.toMatch(/user_id/);
  });
```

Keep `poster_save` in the writing template assertion.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/search/shared/tools/studioArtifactTool.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/search/shared/tools/studioArtifactTool.test.ts src/lib/search/writingAgent.wiring.test.ts src/lib/html/htmlComposer.test.ts src/lib/chat/agentProcess.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat(studio): add create_studio_artifact tool
```
