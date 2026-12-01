# Knowledge Studio Design

Date: 2026-11-30  
Status: **Draft**  
Author: Knowledge Studio design  
Scope: Turn Agent Knowledge into a NotebookLM-shaped product: **Sources** (existing pins / Dochub library) + **Chat** (existing search/read/list) + **Studio** (generate reopenable artifacts from those sources). Studio is a new HTTP job process on the Mac. Next.js stays a thin authenticated proxy.

Related:

- Knowledge file manager: `docs/superpowers/specs/2026-11-20-agent-knowledge-design.md`
- Writing/Knowledge FILES + Dochub tools: `docs/superpowers/specs/2026-11-20-writing-knowledge-files-design.md`
- Current infographic path: `skills/infographic-poster/SKILL.md`, `src/lib/search/shared/tools/posterSaveTool.ts`, `src/lib/html/savePoster.ts`
- Dochub HTTP as used by this repo: `GET /health` `{ok:true,service:"dochub"}`; ingest `POST /v1/files` → 202 `{file,task}` + `GET /v1/tasks/:id`
- Chat topbar (`AGENTS.md`): Plus + Close X only; no Share; no Playwright unless asked
- Agent PPT (not on this branch): Docker `aiagent-ppt:v1` + python-pptx skill `tencent-pptx-oss`; model `http://192.168.1.56:8003/v1`. Phase 2 moves that pipeline onto the Studio worker.

---

## 1. Overview

Agent Knowledge today is a pinned-source Q&A chat plus a `/knowledge` file manager. The only “artifact” path is in-process: the writing agent loads `infographic-poster` via `read_skill` and writes HTML to the Next.js disk with `poster_save` (`data/html-pages/{userId}/{pageId}.html`). That does not scale to slides, audio, or video; it dual-stores HTML outside Dochub; and a GPU/LLM crash on the Windows Next host (or a future in-process generator) would take down chat.

This spec adds **Studio**: an independent HTTP job service on the Mac, sibling to Dochub. The browser talks only to `/itms/ai/api/studio/*` with a Bearer JWT. Next maps the JWT user id to `X-User-Id` and strips `Authorization` (same as `src/lib/knowledge/dochubClient.ts` `userHeaders`). Studio reads pin-scoped markdown from Dochub, generates an artifact with the local LLM, and writes the result back into the caller’s **private** library at `studio/{itemId}/`. Public pins may be sources; generated files never land in the public library.

The primary UX is a **Studio tab inside `WritingPreviewPanel`** (`kind: 'studio'`), not a second tab bar and not a third window column. Chat may later expose one coarse tool `create_studio_artifact` that POSTs the same job API.

Phase 1 is **infographic only** (LLM-composed self-contained HTML). `mind_map` and `quiz` share the job contract but stay hidden until a later PR. Phase 2 is `slides`. Phase 3 is `audio_overview` / `video_overview`.

**nginx `/studio/` is required before `studio.enabled: true`.** Next’s default `studio.baseUrl` is `http://192.168.1.56/studio`. There is no LAN hatch to `:8788`.

---

## 2. Background & Motivation

### 2.1 Current state

| Surface | What it is today |
|---------|------------------|
| `/knowledge` | File manager. Browser → `/itms/ai/api/knowledge/*` JWT → `dochubClient` `X-User-Id` → Dochub `/v1/*`. |
| Agent Knowledge chat | `focusMode` `agentKnowledge` (aliases `agentWriting` / `agentDocument`). Left rail: `WritingLeftRail` + `WritingKnowledgeFiles` (pins). Tools: `search`, `read`, `list` from `createDochubTools`, plus `read_skill` and `poster_save`. Host binds `userId` and pins via `getWritingTurnContext` / `loadWritingTurnContext`. |
| Pins | `{library, path}` serialized as `public:spr`, `private:notes`. Cap `MAX_KNOWLEDGE_PINS = 5`. Hidden public folder `sfc` (`HIDDEN_PUBLIC_FOLDERS`). |
| Right panel | `ChatRightPanel` is binary: `agentHtml` → `HtmlCanvas`, else `WritingPreviewPanel`. Knowledge uses `PreviewTabBar` / `writingPreviewTabs.ts` (`kind: 'file' \| 'html'`). `defaultRightPanelOpen` is true only for `agentHtml`. Opening a file calls `openPreviewTab` + `showPanel`. |
| Infographic | Skill `skills/infographic-poster/SKILL.md` + `assets/poster-template.html`. Workflow tells the model to call `poster_save` and end with a chat href. `savePosterHtml` enforces `POSTER_HTML_MAX_CHARS = 200_000`, HTML-ish document, `hasRemotePosterAsset` reject. Bytes live on Next disk. `HtmlPageEmbed` fetches `/itms/ai/api/html-pages/{pageId}` with `getAuthHeaders()`, then `iframe sandbox="allow-scripts"` + `srcDoc`. Response CSP does not apply to `srcDoc`. |
| Isolation | JWT `x-user-id` → Dochub `X-User-Id`. Public writes need `canWritePublicLibrary`. Search/read/list stay inside pins. See §3.3. |
| Mac (in-repo config, not probed bind) | Live `data/config.json`: `dochub.baseUrl` `http://192.168.1.56:8787`; `base.baseURL` `http://192.168.1.56:8003/v1`; `base.modelId` `Qwen3.8-Flash-Next-oQ4e-mtp`. Code default `DEFAULT_DOCHUB_BASE_URL` is that same host:port. Nginx `/dochub/` / `/studio/` snippets are **not** in this repo (Appendix A). |

`writing-agent-template` tools (`src/lib/search/shared/agent/getSharedAgentContext.ts`, `SHARED_AGENT_CONTEXT_REV = 21`):

```ts
tools: ['search', 'read', 'list', 'read_skill', 'poster_save']
```

Dochub ingest is the job pattern this design copies: `POST` → **202** `{file, task}` then `GET /v1/tasks/:id` until `succeeded` / `failed`. Voice transcription uses the same core states (`queued | running | succeeded | failed`) in `src/lib/voice/transcribeJobProtocol.ts` (voice also has `uploading` / `cancelled`; Studio does not).

### 2.2 Pain points

1. Infographic HTML is stored on the Next disk (`data/html-pages`), not in the user’s Knowledge library, so it cannot be reopened from a Studio list, is invisible to Dochub search, and is a second backup domain.
2. The writing agent must `read_skill` then emit a large HTML document in-process. That steals the Q&A turn, has no job UI, and cannot represent long GPU work. The current skill also tells the model to call `poster_save` — unusable as a raw Chat Completions system prompt.
3. Agent PPT (feature branch `feat/agent-ppt-docker`, **not on this tree**) already spawns Docker from Windows Next against `ppt.baseUrl` `http://192.168.1.56:8003/v1`. Next should not start Docker/GPU for Studio types.
4. Putting generators inside Dochub would couple qmd ingest to LLM/video crashes.
5. Eight `generate_*` chat tools would pollute Knowledge Q&A the same way `poster_save` already leaks “make a poster” into ordinary writing turns.

---

## 3. Goals & Non-Goals

### 3.1 Goals (Phase 1)

1. Agent Knowledge is Sources + Chat + Studio. Notebook identity is the existing chat row (`chats.id` / `chatId`). No separate notebook table.
2. Studio process on the Mac: health, in-process job queue, SQLite metadata, pin validation, infographic worker, Dochub read + private `studio/` write.
3. Next.js thin proxy under `/itms/ai/api/studio/*` with the same JWT middleware as `/api/knowledge`. Feature flag `studio.enabled` default **false**. nginx `/studio/` must exist before the flag is turned on.
4. Studio tab on Agent Knowledge (`WritingPreviewPanel` `kind: 'studio'`): type buttons for implemented types only, item list. `RightPanelProvider` probes health and polls `GET /api/studio/items?chatId=` while any item is non-terminal. Infographic preview via `srcDoc` from `/api/studio/items/:id/content` (not `data/html-pages`, not Knowledge file-id).
5. Writing `poster_save` **stays** until Studio infographic is proven; a follow-up PR removes it from `writing-agent-template`.
6. Isolation matches the Knowledge rules in §3.3. Studio sends `X-User-Id` on every Dochub call. Public curator allow-lists do not apply to private `studio/` writes. `studio` is a **reserved private root** (hide + reject user create/upload/delete).

### 3.2 Non-goals

| Out of scope | Why |
|--------------|-----|
| MCP façade for Studio | Single client (this Next app). Revisit when a second client exists. |
| Eight `generate_*` chat tools | Pollutes Q&A. At most one coarse tool. |
| Studio routes inside the Dochub process | A video/LLM crash must not take down qmd. |
| Next-in-process generation for new types | Current infographic stays as a legacy path only. |
| Storing new artifacts on the Next disk | `data/html-pages` is the old path; new items go through Dochub. |
| Writing artifacts into the public library | Public pins are sources only. |
| Separate notebook entity | `chatId` is the notebook. |
| Notifications (“Get notified when it’s ready”) | Phase 1 out of scope. |
| `mind_map` / `quiz` UI and workers | Contract reserved; UI hidden until a later PR. |
| `slides` / `audio_overview` / `video_overview` | Phase 2 / Phase 3. |
| `report` / `flashcards` workers | Named in the type enum only. |
| Playwright / browser verification | `AGENTS.md`: vitest source-contract tests are enough. |
| Restoring Share in the topbar | Plus + Close X stay. |
| Rebuild of Studio SQLite from Dochub `studio/` | Optional later; files survive SQLite loss. |
| Changing Knowledge FILES upload/search UX | File manager stays retrieval/index; it **does** gain write-guards for reserved `studio/`. |
| New iTMS permission | Anyone who can open Agent Knowledge sees Studio when the flag is on. |
| SSE for job progress | UI polls the item list. |
| Postgres metadata for Studio jobs | SQLite on the Mac process. |

### 3.3 Knowledge isolation (code-backed; do not use a “P0–P2” label)

Workspace notes sometimes call these “P0–P2”. That label is **not** defined in `2026-11-20-agent-knowledge-design.md` or `2026-11-20-writing-knowledge-files-design.md`. Studio inherits these **code** rules:

| Rule | Where |
|------|--------|
| JWT user id → Dochub `X-User-Id`. Dochub does not verify JWT. | `middleware.ts`, `dochubClient.userHeaders` |
| Public pin must exist on the **visible** public tree. | `writingPin.ts` `isPinableFolder` |
| Public folder `sfc` cannot be a Knowledge pin, tree row, `@` hit, or search path. | `HIDDEN_PUBLIC_FOLDERS`, `isHiddenPublicFolder`, `filterHiddenPublicHits`, `knowledgeFolderFromLegacyDocumentId` |
| Search/read/list stay inside current pins; globs re-filter per pin×library. | `createDochubTools`, `dochubGet.isAllowedDochubPath` |
| `documentId=sfc` does not become a Knowledge pin. | `knowledgeFolderFromLegacyDocumentId` |
| Public writes need `canWritePublicLibrary` (admins + curator lists). | `publicAccess.ts` |
| `dochub` and `knowledge` are secret config keys. | `SECRET_CONFIG_KEYS` |

Studio adds: private root `studio` is reserved the same way `sfc` is hidden, **and** user create/upload/delete whose first path segment is `studio` is rejected (except the Studio process itself). Id-based Knowledge delete/content resolve the file path on an **unfiltered** Dochub lookup (K22) — never via the hidden-filtered tree.

---

## 4. Key Decisions

Each row is locked. Do not reopen in implementation PRs.

| # | Decision | Rationale |
|---|----------|-----------|
| K1 | Studio is an **independent HTTP process on the Mac**, sibling to Dochub. Process name `studio`. UAT bind **`127.0.0.1:8788`**. Debug-only `STUDIO_BIND=0.0.0.0` is allowed behind an env flag on the Mac process; it is **not** the UAT default. | Crash isolation from qmd. Same ops model as Dochub (loopback + nginx). A loopback bind is not reachable at the Mac LAN IP from Windows Next. |
| K2 | Protocol is **HTTP job API** (`POST` 202 `{job}` + `GET` poll). **No MCP** in this design. UI polls **items**, not jobs. | Dochub ingest and voice transcribe already work this way. One client. Async jobs fit HTTP. |
| K3 | Next.js is a **thin authenticated HTTP host/proxy**. Browser never talks to Studio or Dochub. **`matcher` miss = `x-user-id` spoof.** Both `PROTECTED_ROUTES` and `matcher` must include `/api/studio`. Next `/api/studio/health` stays JWT-protected. | Same as Knowledge. `userIdFrom` trusts `x-user-id`. If matcher omits the path, middleware never runs and a client can send `x-user-id: 1`. |
| K4 | Next routes live at **`/api/studio/*`**, not `/api/knowledge/studio/*`. | Knowledge file-manager stays retrieval-only (plus reserved-name guards). |
| K5 | Studio **reads markdown from Dochub** and **writes artifacts to the caller’s private library** at `studio/{itemId}/`. | Single file domain. Public library stays curator-shaped. Next disk is not a store. |
| K6 | Metadata is **Studio-local SQLite** (jobs + items). Artifact **bytes** are in Dochub. | List must not walk the Dochub tree. Jobs are ephemeral; items persist. SQLite loss does not delete files. |
| K7 | Notebook identity = Agent Knowledge **`chatId`**. Pins on that chat are the sources. Next `POST /api/studio/jobs` loads the chat row (`id` + `userId`) and requires `isKnowledgeFocusMode(focusMode)`. | `chats.knowledgeFolder` already stores pins. Do not accept a client-invented notebook string. |
| K8 | Primary UX is a **`kind: 'studio'` tab inside `WritingPreviewPanel`**. **`RightPanelProvider`** (already mounted in `layout.tsx` on every chat) probes `GET /api/studio/health` and calls `openStudioTab()` **once per chat**. The tab **is closable**. Recovery: FILES-rail **Studio** control in `WritingKnowledgeFiles` (header, next to FILES). Chat gets **one** tool `create_studio_artifact` in a later PR. | `StudioRail` only mounts when `active.kind === 'studio'`, so it cannot own the probe. `PreviewTabBar` closes every tab the same way. Host injects pins and userId. |
| K9 | Phase 1 type = **`infographic` only**. `mind_map` / `quiz` are in the type enum but UI-hidden. | Share the HTML/JSON job path without shipping extra workers. |
| K10 | Concurrency on the Mac box = **1 LLM job + 1 media job**. Phase 1 uses the LLM lane only. **Cap 2 queued jobs per user.** | Single GPU/LLM box. Global FIFO still lets one running job block the box; the queued cap is the Phase 1 fairness knob. |
| K11 | Config: `studio.baseUrl` default `http://192.168.1.56/studio`, `studio.enabled` default `false`. Put `studio` in `SECRET_CONFIG_KEYS`. Empty `baseUrl` or flag off → 503 `Studio is unavailable.` | Mirrors `dochub.baseUrl` / `DOCHUB_UNAVAILABLE_MESSAGE`. Public origin is nginx, not `:8788`. |
| K12 | Hide private folder `studio` from Knowledge FILES / `@` / tree / pins / tools / search, analogous to public `sfc`. Drop persisted `private:studio` pins on parse. | Generated artifacts must not be re-pinned as sources. |
| K13 | Infographic **Open** loads bytes from **`GET /api/studio/items/:id/content`** (`getFileContent`-style byte proxy) and sets `iframe srcDoc` + `sandbox="allow-scripts"`. Never `/api/knowledge/files/[id]/content`. **Omit `dochub_file_id` from browser-facing item JSON** (Studio SQLite / Next server-only). CSP on the content response is for download/direct navigation, not the iframe. Do not write `data/html-pages`. Do not JSON-parse content bodies. | Matches `HtmlPageEmbed`. A leaked Dochub id must not unlock Knowledge file-id routes. |
| K14 | `poster_save` remains on `writing-agent-template` until a follow-up PR after Studio infographic is proven. | Rollback path for HTML posters. |
| K15 | Studio talks to Dochub on **loopback** `http://127.0.0.1:8787` (Studio Mac config; Appendix A). Next talks to Studio **only** via nginx `http://192.168.1.56/studio`. | Both services on the Mac; Next is on Windows. Avoid Next→nginx→Studio→nginx→Dochub. |
| K16 | Public curator allow-lists **do not apply** to private `studio/` writes. Studio always uploads with `library=private`. | Product rule: generated files are private even when sources are public. |
| K17 | Source pack is **list-under-pin then read `markdown_relpath` only**, not search, not inbox bytes. Budget **8 files × 8 KiB = 64 KiB** source, plus skill+template. Skip failed gets. **Reserved sources:** public `sfc` (any segment) + any `studio` segment. Do **not** 400 private pins whose first segment is `sfc` (user data). Pack still drops any file whose path contains a `studio` segment. | Chat `read` is 200 KiB × N files — too large for this box. Inbox may be PDF. Nested `notes/studio/foo.md` must not enter the pack. `knowledgeRoutes.test.ts` already creates private `sfc/testing2/child`. |
| K18 | Job states: `queued \| running \| succeeded \| failed`. Stages: `pack_sources`, `generate`, `validate`, `upload`. Persist `job_id`, `stage`, `files_packed`, `files_total`, `status` on the **item** row. | UI has no GET-jobs-by-chat. After refresh the client only has `chatId`. |
| K19 | Mac service language: **Python 3.12 + FastAPI + uvicorn + aiosqlite**. | Matches Dochub ops (launchd + uvicorn). Infographic is prompt + HTML, not Node-specific. |
| K20 | Regenerate: `previousItemId` + optional `instruction`. Always **replace-after-success**: new `itemId`; on success, same SQLite transaction marks the new item `succeeded` and soft-deletes the previous item; then best-effort Dochub delete of the old folder. `previousItemId` must match the same `user_id` **and** `chat_id`. There is **no** `replace` field. | Failed regen must not destroy the previous artifact. `replace: false` was contradictory. |
| K21 | On boot: requeue rows with `status=queued` (FIFO `created_at`). Mark `status=running` as `failed` with `last_error` `interrupted by restart`. Do **not** silently resume a half-upload. Best-effort Dochub `folders/delete` for that `itemId`. | In-process queue dies with the process. Zombie `Generating` items are worse than a failed badge. |
| K22 | `studio` is a **reserved private root**. Reject Knowledge create/upload/delete whose **first path segment** is `studio` (except the Studio process). Id-based Knowledge delete/content **must resolve the file path without the hidden-filtered tree** (unfiltered Dochub tree walk, or a file-record GET). Missing path **or** first segment `studio` → 400 `reserved`. Do not delete or return bytes. | Hide-on-read alone lets FILES create `studio/` then collide with Studio writes. After hide, `GET /api/knowledge/tree` has no `studio/` nodes, so “resolve id via the visible tree” **fails open**. Today `DELETE` in `files/[id]/route.ts` calls `deleteFileById` with no path lookup. |
| K23 | Check in a **Studio-specific skill** at `src/lib/studio/skills/infographic/` (no `poster_save`, no chat href, no “host displays that page in chat”). Same HTML rules + template. Writing `listAgentSkills` does not advertise it. | Copying `skills/infographic-poster/SKILL.md` teaches a tool-less Chat Completions worker to call `poster_save`. |
| K24 | Infographic generation `max_tokens` **8192**. `POSTER_HTML_MAX_CHARS` (200_000) is a **validator ceiling**, not a target. Fail the job on context overflow, empty HTML, or truncated/incomplete HTML. | The named model’s context window is **not** recorded in this repo (Appendix A). 8192 output tokens is a realistic Phase 1 cap (~4–8k chars of HTML). |
| K25 | **nginx `location /studio/` is required before `studio.enabled: true`.** Delete the `http://192.168.1.56:8788` hatch. Next default remains `http://192.168.1.56/studio`. | Loopback bind cannot serve Windows Next at the Mac LAN IP. Operators enabling the flag without nginx would 503 forever. |
| K26 | Mac Studio **source lives in a sibling checkout next to Dochub**, e.g. `~/studio` (Python FastAPI). It is **not** a folder, submodule, or `services/studio` inside `D:\Projects\new-ai-agent`. This Next repo keeps the canonical infographic skill at `src/lib/studio/skills/infographic/`; the Mac process copies it into `$STUDIO_DATA/skills/infographic/` and logs the SHA at boot. Python service PRs happen in that Mac checkout. | User lock 2026-11-30: option A. Process isolation plus separate deploy/restart from the Windows Next tree. |

---

## 5. Proposed Design

### 5.1 Architecture

```
Agent Knowledge chat (basePath /itms/ai)
  Left  : WritingLeftRail + FILES pins
          WritingKnowledgeFiles header: FILES | Studio control | expand/collapse
  Center: Chat  search / read / list       (unchanged)
  Right : WritingPreviewPanel  (RightPanelProvider: health once/chat + item poll)
          PreviewTabBar: Studio (kind studio, closable) | file tabs | html tabs
        │
        ▼  Authorization: Bearer <JWT>
GET/POST/DELETE /itms/ai/api/studio/*
        │  middleware matcher /api/studio/:path*  (required)
        │  verify JWT, set x-user-id
        ▼
src/lib/studio/studioClient.ts
        │  X-User-Id: <jwt user id>
        │  Authorization stripped
        ▼
nginx  http://192.168.1.56/studio/     location /studio/ {
        │                                proxy_pass http://127.0.0.1:8788/; }
        ▼
Studio  127.0.0.1:8788
        SQLite  jobs + items
        queue   LLM lane (1) + media lane (1); max 2 queued / user
        │
        │  X-User-Id (same id)
        ▼
Dochub  127.0.0.1:8787     (Studio Mac config; Appendix A)
        GET  /v1/tree, /v1/documents, /v1/documents/multi
        POST /v1/files          → private studio/{itemId}/
        POST /v1/folders/delete → private studio/{itemId}
        │
        ▼
LLM     127.0.0.1:8003/v1   (Studio Mac config; same origin as data/config.json base.baseURL)
```

Studio crash, OOM, or deploy bounce does not take down Dochub/qmd. Next crash does not take down either Mac process.

```mermaid
flowchart LR
  Browser -->|"JWT /itms/ai/api/*"| Next
  Next -->|"X-User-Id /studio"| NginxStudio
  Next -->|"X-User-Id knowledge proxy"| DochubViaNext
  NginxStudio -->|"127.0.0.1:8788"| Studio
  Studio -->|"loopback X-User-Id"| Dochub
  Studio -->|"loopback OpenAI-compat"| LLM
```

Next still talks to Dochub for FILES/search via `dochub.baseUrl` (live value `http://192.168.1.56:8787`; switch to `http://192.168.1.56/dochub` only when that nginx location is actually deployed).

### 5.2 Product shape (NotebookLM)

| Column | Agent Knowledge |
|--------|-----------------|
| Left | Existing FILES pins / `@` mentions. Sources. `WritingKnowledgeFiles` header adds a **Studio** control (next to FILES) that calls `openStudioTab()`. |
| Center | Existing chat. Grounded Q&A with `search` / `read` / `list`. |
| Right | Existing `WritingPreviewPanel`. Studio is **one tab** (`kind: 'studio'`), alongside FILES file tabs (`kind: 'file'`) and legacy poster tabs (`kind: 'html'`). |

Clicking a type creates a job from **current pins**. If there are no pins, buttons are disabled and the Studio tab shows: `I don't see any sources. Pin a folder from FILES first.`

Chat may also call `create_studio_artifact`; the Studio tab is the source of truth for status. The model is told the item will appear in Studio. The host does not stream the HTML through the chat turn.

### 5.3 Phases

| Phase | Types | Runtime | Notes |
|-------|-------|---------|-------|
| **1 (this spec’s implementation slice)** | `infographic` | Studio LLM worker + Studio-specific HTML skill/template | Job contract also names `mind_map`, `quiz`, `slides`, `audio_overview`, `video_overview`, `report`, `flashcards`. Unimplemented types → 400 `unsupported_type`. UI shows **infographic only**. |
| **2** | `slides` | Move PPT Docker/python-pptx (`tencent-pptx-oss`, image `aiagent-ppt:v1`) onto the Mac Studio worker. Model remains `:8003/v1`. Next no longer spawns Docker. | Today that pipeline lives on `feat/agent-ppt-docker` (`src/lib/ppt/` is **not** on this tree). Timeout 30 min. **Phase 2 risk:** slides occupy the **LLM** lane, so a 30 min deck **blocks** infographic despite K10’s media-lane story. Call that out when Phase 2 is designed; it is not a Phase 1 defect. |
| **3** | `audio_overview`, `video_overview` | Media lane, longer GPU jobs | Same HTTP job API. Separate concurrency slot so they do not block infographic. |

`mind_map` / `quiz` may ship between Phase 1 and 2 as small PRs that reuse the HTML/JSON worker path. They are not Phase 1 UI.

### 5.4 Mac Studio service

**Process name:** `studio`  
**Source checkout (K26):** sibling directory on the Mac next to Dochub, e.g. `~/studio`. Not inside `D:\Projects\new-ai-agent`.  
**UAT listen:** `127.0.0.1:8788`  
**Debug bind:** `STUDIO_BIND=0.0.0.0` env flag only; not UAT.  
**Stack:** Python 3.12, FastAPI, uvicorn, aiosqlite  
**Data dir:** `$STUDIO_DATA` default `~/studio-data/`  
**SQLite:** `$STUDIO_DATA/studio.sqlite`  
**Skills:** copy of `src/lib/studio/skills/infographic/SKILL.md` + `assets/poster-template.html` (this Next repo) into `$STUDIO_DATA/skills/infographic/`. Log the SHA at boot.  
**Launch:** sibling launchd plist to Dochub. Restart Studio independently.

**Health (Studio origin, no auth — loopback / nginx only):**

`GET /health` → 200

```json
{
  "ok": true,
  "service": "studio",
  "queue": { "llm": 0, "media": 0 },
  "llm_busy": false,
  "media_busy": false
}
```

`queue.llm` / `queue.media` are counts of jobs in `queued` + `running` on that lane. Next `GET /api/studio/health` is **JWT-protected** and may return this JSON to authenticated users (queue depth is not a secret). The browser never calls `:8788` or `/studio` on nginx.

**Dochub client inside Studio:**

| Field | Default |
|-------|---------|
| `DOCHUB_BASE_URL` | `http://127.0.0.1:8787` |
| `DOCHUB_TIMEOUT_MS` | `60000` |
| `DOCHUB_UPLOAD_TIMEOUT_MS` | `120000` |
| Every request | `X-User-Id: <caller>` ; never `Authorization` |

If Mac nginx fronts Dochub on loopback, Studio may use `http://127.0.0.1/dochub` instead. Do not send Studio traffic to the Windows Next origin.

**LLM client:**

| Field | Default |
|-------|---------|
| `STUDIO_LLM_BASE_URL` | `http://127.0.0.1:8003/v1` |
| `STUDIO_LLM_MODEL` | `Qwen3.8-Flash-Next-oQ4e-mtp` (same string as `base.modelId`; context window **unverified**, Appendix A) |
| `STUDIO_LLM_API_KEY` | operator secret |
| `max_tokens` | **8192** (infographic) |
| `temperature` | `0.3` |

**Worker model:**

In-process asyncio queue. Two semaphores:

- `llm_sem = 1` — infographic, mind_map, quiz, report, flashcards, slides (Phase 2)
- `media_sem = 1` — audio_overview, video_overview

A job sits in `queued` until its lane is free, then `running`. Phase 1 infographic is a coroutine (no extra OS process). Phase 2 may spawn Docker/python-pptx **from Studio**, never from Next.

**Per-user queue cap (Phase 1):** at most **2** jobs with `status=queued` for the same `user_id`. A third POST → **429** `{error:"queue_full", message:"You already have 2 Studio jobs waiting."}`. `running` does not count toward the 2.

**Timeouts (wall clock while `running`, not including queue wait):**

| Type | Timeout | Lane |
|------|---------|------|
| `infographic` | 3 min (`180s`) | LLM |
| `mind_map`, `quiz`, `report`, `flashcards` | 3 min | LLM |
| `slides` | 30 min (`1800s`) | LLM |
| `audio_overview` | 15 min | media |
| `video_overview` | 30 min | media |

On timeout: status `failed`, `last_error` `timed out after {n}s`, lane released. Copy the same status onto the **item** row.

**UI poll cap** (queue wait + run): **15 minutes** for Phase 1 infographic (`studio.jobTimeoutMs` default `900000`). Poll until the item status is terminal (`succeeded` \| `failed`) or the cap elapses.

**Boot recovery (K21):**

1. `status=queued` → re-enqueue FIFO by `created_at` (still subject to `llm_sem` and the per-user cap).
2. `status=running` → set job **and** item to `failed`, `last_error` `interrupted by restart`. Do not resume generate/upload. Best-effort `POST /v1/folders/delete` `{path: "studio/{itemId}", library: "private"}`.

**DELETE while running (K21/K20):**

1. Soft-delete the item (`deleted_at=now`). Set `cancel_requested=1` on the job (or treat `deleted_at` as the flag).
2. Return 200 immediately. Do not 409.
3. Worker re-reads `deleted_at` / `cancel_requested` at the start of each stage **and immediately before** the Dochub `POST /v1/files`. If set: skip upload, mark job `failed` with `last_error` `cancelled`, release the lane.
4. If bytes were already uploaded, still `folders/delete` that `itemId`.

### 5.5 Pin validation (Studio and Next)

Reject **before** enqueue (HTTP 400 `{error, message}`). Same rules in Next (`src/lib/studio/pins.ts`) and Studio (`studio/pins.py`).

| Rule | Error `error` | Message |
|------|---------------|---------|
| `pins` missing or empty array | `bad_request` | `Pin a Knowledge folder first.` |
| `type` missing / unknown / Phase-unimplemented | `unsupported_type` | `Studio type is not available.` |
| `chatId` missing / empty | `bad_request` | `chatId is required.` |
| `library` not `private` or `public` | `bad_request` | `library must be private or public` |
| `path` empty | `bad_request` | `path is required` |
| `path` fails `isSafeRelativePath` (`src/lib/knowledge/paths.ts`) | `bad_path` | `Invalid path` |
| **public** pin, any path **segment** is `sfc` | `bad_path` | `Invalid path` |
| any path **segment** is `studio` (public or private) | `bad_path` | `Studio artifacts cannot be used as sources.` |
| **private** pin whose first segment is `sfc` (e.g. `private:sfc/testing2`) | *(allowed)* | User data. `knowledgeRoutes.test.ts` already creates private `sfc/testing2/child`. Do **not** 400. |
| more than `MAX_KNOWLEDGE_PINS` (5) pins | `bad_request` | `You can pin up to 5 folders or files.` |
| user already has 2 `queued` jobs | `queue_full` (429) | `You already have 2 Studio jobs waiting.` |

Next additionally (before calling Studio):

| Rule | Status | Message |
|------|--------|---------|
| No chat row with `id=chatId` and `userId=JWT` | 404 | `Chat not found.` |
| Chat `focusMode` is not a knowledge mode (`isKnowledgeFocusMode`) | 400 `bad_request` | `Studio is only available on Agent Knowledge chats.` |
| `previousItemId` set but not same user+chat (Studio also 404s) | 404 | `Studio item not found.` |

Do not require the pin to exist on the live tree at POST time. If packing finds zero readable markdown files, the **job** fails with `last_error` `No readable sources under the pinned folders.` rather than 400.

### 5.6 Source pack

Studio gathers context **without** using `search`. Packing is deterministic and token-oriented.

**Budget (locked):** **8 files × 8 KiB = 64 KiB** UTF-8 source text, plus skill + template. `GET /v1/documents` `max_bytes=8192` per file. Do not truncate a file to “fill” the 64 KiB — skip it if the returned body is empty.

**Keep only `markdown_relpath`.** Do not fall back to `inbox_relpath` or raw `path` (`listKnowledgeFiles` does; Studio pack must not). Files still pending ingest often have no markdown; inbox bytes may be PDF/Office.

**Algorithm (`pack_sources` stage):**

1. For each pin in request order (max 5):
   - `GET /v1/tree?library={library}&path={path}` with `X-User-Id`.
   - If the node is a file: keep it only if `file.markdown_relpath` is set.
   - If the node is a dir: if `isStructuredKnowledgeNode` (wiki flag or `wiki/index.md`, `src/lib/knowledge/tree.ts`) and a `wiki/` child exists, DFS **only** `wiki/`; otherwise DFS the node.
   - Collect file nodes that have `markdown_relpath`.
2. Drop a file if **any** path segment of `path` or `markdown_relpath` is `studio` (not only the first segment). Drop a file if the pin library is **public** and any path segment is `sfc`. Do **not** drop private files whose path contains `sfc`.
3. Dedupe by `(library, markdown_relpath)`.
4. Keep the first **8** files (pin order, then DFS).
5. For each kept file, `GET /v1/documents?path={markdown_relpath}&library={library}&max_bytes=8192&line_numbers=0` (or one `POST /v1/documents/multi` per library). **Skip** failed gets (404, empty text, binary). Do not insert error strings into the prompt.
6. If zero files remain, fail the job (`No readable sources under the pinned folders.`).
7. Build the prompt block:

```
[Source 1] private:notes/q3.md
<markdown>

[Source 2] public:spr/wiki/overview.md
<markdown>
```

Persist `files_packed` / `files_total` (candidates before skip vs kept) on the **item** row. `source_count` is the **pin count**, not the file count.

`instruction` (optional, max **4096 UTF-8 characters**) is appended after the pack. `title` (optional, max 200 UTF-8 characters) is a hint; default title is `{Type} · {first pin path}`.

### 5.7 Infographic worker (Phase 1)

Stages: `pack_sources` → `generate` → `validate` → `upload`.

**Skill (K23):** load `$STUDIO_DATA/skills/infographic/SKILL.md` and `assets/poster-template.html`, sourced from `src/lib/studio/skills/infographic/` in this repo.

The Studio skill **must not** mention `poster_save`, chat markdown links, `href`, or “the host displays that page in chat.” It **does** keep the HTML rules from `skills/infographic-poster/SKILL.md`: self-contained HTML, inline CSS, no remote assets, width 1080px, `@page{margin:0}`, source footer, “In short.” Return **only** one HTML document (optional ` ```html ` fence). Do not call tools.

Outline of `SKILL.md` (checked in with PR 4; not a copy of the writing skill):

```
# Studio infographic (HTML)

Build a text-dense infographic as one self-contained HTML page.
Do not call tools. Do not mention poster_save. Do not emit a markdown link.
Return only the HTML document.

## HTML rules
(same bullets as skills/infographic-poster/SKILL.md: inline CSS, 1080px, …)
```

Worker steps:

1. Pack sources (§5.6).
2. Chat Completions: system = Studio skill text; user = title + instruction + source pack + skeleton (`poster-template.html`) + “Replace every `REPLACE:`; return one HTML document only.”
3. If the LLM API returns a context-length / overflow error: fail (`last_error` `context overflow`). Do not retry with a larger pack.
4. Extract HTML (strip a wrapping ` ```html ` fence if present).
5. Validate (`src/lib/html/savePoster.ts` rules as **ceiling**, not target):
   - non-empty
   - looks like HTML (`HTMLISH`)
   - `hasRemotePosterAsset` false
   - length ≤ `POSTER_HTML_MAX_CHARS` (200_000)
   - **truncated / incomplete:** fail if the model hit `finish_reason=length`, if the HTML has no `</html>` when it has `<html`, or if the body is shorter than 200 characters after trim. `last_error` `truncated HTML` / `empty HTML`.
6. On remote-asset / HTMLISH failure only, retry **once** with the validator error in the next user message. Overflow / empty / truncated do **not** retry.
7. Re-read `deleted_at`. If set, skip upload.
8. Upload to Dochub. Job **and item** `succeeded` on Dochub **202**. Do **not** wait for qmd.

The writing agent does **not** run this loop. Studio does.

### 5.8 Dochub upload, delete, replace

**Upload** (`uploadFile` shape in `dochubClient.ts`): `POST /v1/files` multipart, **202** `{file, task}`.

| Part | Value |
|------|--------|
| `file` | Original artifact bytes (`infographic.html`, `text/html`) |
| `markdown` | Sidecar `{stem}.md` |
| `relative_path` | `studio/{itemId}/infographic.html` |
| `library` | `private` (always) |

Sidecar markdown (indexed by qmd; not the preview):

```markdown
---
studio_item_id: a1b2c3d4e5f6g7h8
studio_type: infographic
chat_id: <chatId>
title: <title>
---

# <title>

Studio infographic from pins: `private:notes`, `public:spr`.
```

`itemId` is 16 lowercase hex chars (`secrets.token_hex(8)`), same width as `newHtmlPageId()`.

**Delete:** soft-delete SQLite (`deleted_at`) then `POST /v1/folders/delete` `{ path: "studio/{itemId}", library: "private" }` with `X-User-Id`. Idempotent: already-deleted → 200. Hide from `GET /v1/studio/items`.

**Quota:** artifacts count against the private library cap (`DEFAULT_MAX_USER_BYTES` 5 GiB). No separate Studio quota. Upload failure → job `failed`, `last_error` from Dochub.

**Replace (K20):**

1. `previousItemId` required to belong to this `user_id` **and** `chat_id` (else 404).
2. If that item has a `queued`/`running` job → **409** `{error:"job_in_progress", message:"This Studio item is already generating.", job: {…}}`.
3. Always mint a **new** `itemId`. There is no `replace` request field.
4. On new upload 202: **one SQLite transaction** sets new item `succeeded` and previous item `deleted_at`. Then best-effort Dochub delete of `studio/{previousItemId}/`.
5. If the new job fails, the previous item stays listed.

### 5.9 Sequence (infographic from the Studio tab)

`RightPanelProvider` polls **only** `GET /api/studio/items?chatId=` (chat-level; not bound to `StudioRail` mount). `POST` still returns 202 `{job}` (create ack). `GET /v1/studio/jobs/:id` exists for debugging / the optional chat tool; the tab does not use it.

```mermaid
sequenceDiagram
  participant UI as Studio tab
  participant Next as Next /api/studio
  participant St as Studio :8788
  participant Dh as Dochub :8787
  participant LLM as LLM :8003

  UI->>Next: POST /api/studio/jobs (JWT, pins, chatId, type=infographic)
  Next->>Next: JWT, chat row, focusMode, pins, enabled
  Next->>St: POST /v1/studio/jobs (X-User-Id)
  St->>St: insert job queued + item (job_id/stage/status on item)
  St-->>Next: 202 {job}
  Next-->>UI: 202 {job}

  loop poll 1.5s from RightPanelProvider until item terminal or 15 min
    UI->>Next: GET /api/studio/items?chatId=
    Next->>St: GET /v1/studio/items?chatId=
    St-->>Next: items (status, stage, job_id, files_packed; no dochub_file_id to browser)
    Next-->>UI: items
  end

  St->>Dh: GET /v1/tree + /v1/documents (markdown_relpath only)
  Dh-->>St: markdown pack
  St->>LLM: Chat Completions (Studio skill + 64KiB pack, max_tokens 8192)
  LLM-->>St: HTML
  St->>St: validate HTML; re-read deleted_at
  St->>Dh: POST /v1/files library=private relative_path=studio/{itemId}/...
  Dh-->>St: 202 {file, task}
  St->>St: item+job succeeded

  UI->>Next: GET /api/studio/items/{id}/content (bytes)
  Next->>St: GET /v1/studio/items/{id}/content
  St->>Dh: GET /v1/files/{id}/content?tree=inbox
  Dh-->>St: HTML bytes
  St-->>Next: bytes + Content-Type + CSP
  Next-->>UI: bytes; iframe srcDoc + sandbox allow-scripts
```

---

## 6. API / Interface Changes

Error envelope matches Dochub: `{ "error": "<code>", "message": "<text>" }`. Next also keeps `{ message }` for 401 via `unauthorized()` in `src/lib/knowledge/http.ts`. Prefer both `error` and `message` on Studio-originated 4xx. **409** includes `job` when known: `{error, message, job}`.

### 6.1 Studio origin (after nginx strip)

Base: `http://127.0.0.1:8788` internally; public `http://192.168.1.56/studio`.

All routes except `GET /health` require `X-User-Id`. Missing → 401 `{error:"unauthorized", message:"X-User-Id is required"}`. Job/item ids that exist for another user → 404 (do not leak).

#### `GET /health`

No auth on the Studio origin. Next’s proxy **does** require JWT (§6.3).

#### `POST /v1/studio/jobs`

Request:

```json
{
  "type": "infographic",
  "title": "Q3 controls one-pager",
  "pins": [
    { "library": "private", "path": "notes" },
    { "library": "public", "path": "spr" }
  ],
  "instruction": "Emphasize thresholds. English labels.",
  "previousItemId": null,
  "chatId": "2f1c…"
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `type` | yes | Phase 1 accepts only `infographic`. |
| `title` | no | Max 200 UTF-8 characters. |
| `pins` | yes | `{library, path}[]`, 1–5. |
| `instruction` | no | Max **4096 UTF-8 characters**. |
| `previousItemId` | no | 16 hex. Same `user_id` **and** `chat_id`. Presence means replace-after-success. |
| `chatId` | yes | Agent Knowledge chat id. |

There is **no** `replace` field.

Response **202**:

```json
{
  "job": {
    "id": "job_9f2a0c1b7d4e6a88",
    "type": "infographic",
    "status": "queued",
    "item_id": "a1b2c3d4e5f6g7h8",
    "chat_id": "2f1c…",
    "created_at": "2026-11-30T08:00:00Z"
  }
}
```

Next **must** preserve 202: `NextResponse.json(body, { status: 202 })`.

In-progress regenerate → **409**:

```json
{
  "error": "job_in_progress",
  "message": "This Studio item is already generating.",
  "job": {
    "id": "job_9f2a0c1b7d4e6a88",
    "type": "infographic",
    "status": "running",
    "item_id": "a1b2c3d4e5f6g7h8",
    "chat_id": "2f1c…",
    "created_at": "2026-11-30T08:00:00Z"
  }
}
```

#### `GET /v1/studio/jobs/:id`

Debug / optional tool. Not the UI poll path.

```json
{
  "job": {
    "id": "job_9f2a0c1b7d4e6a88",
    "type": "infographic",
    "status": "running",
    "stage": "generate",
    "item_id": "a1b2c3d4e5f6g7h8",
    "chat_id": "2f1c…",
    "created_at": "2026-11-30T08:00:00Z",
    "started_at": "2026-11-30T08:00:01Z",
    "finished_at": null,
    "last_error": null,
    "files_packed": 4,
    "files_total": 4
  },
  "item": null
}
```

`stage` (when `running`): `pack_sources` | `generate` | `validate` | `upload`.

#### `GET /v1/studio/items?chatId=`

**UI poll path.** `chatId` required. **400** without it.

```json
{
  "items": [
    {
      "id": "a1b2c3d4e5f6g7h8",
      "type": "infographic",
      "title": "Q3 controls one-pager",
      "status": "running",
      "stage": "generate",
      "job_id": "job_9f2a0c1b7d4e6a88",
      "chat_id": "2f1c…",
      "source_count": 2,
      "files_packed": 4,
      "files_total": 4,
      "pins": [
        { "library": "private", "path": "notes" },
        { "library": "public", "path": "spr" }
      ],
      "content_type": "text/html",
      "relative_path": "studio/a1b2c3d4e5f6g7h8/infographic.html",
      "created_at": "2026-11-30T08:00:00Z",
      "updated_at": "2026-11-30T08:02:11Z",
      "last_error": null
    }
  ]
}
```

**Omit `dochub_file_id` from this JSON** (Studio origin item HTTP object **and** Next `/api/studio/items`). The column stays on Studio SQLite for content GET. Next must strip the field if Studio origin still returns it. The browser never receives a Knowledge file-id handle.

| Field | Meaning |
|-------|---------|
| `source_count` | Pin count (UI: `2 sources`) |
| `files_packed` / `files_total` | Pack progress (may be null until `pack_sources`) |
| `job_id` / `stage` / `status` | Enough to render Queued / Generating / Ready / Failed after a refresh |

Order: `updated_at` desc. Exclude `deleted_at IS NOT NULL`. Cap 100.

#### `GET /v1/studio/items/:id`

Single item (same object). **404** if missing/deleted/wrong user.

#### `GET /v1/studio/items/:id/content`

**Byte stream.** Studio looks up `items.dochub_file_id` in SQLite (server-only) and reads Dochub `GET /v1/files/{dochub_file_id}/content?tree=inbox`, then pipes bytes. Next copies this with the `getFileContent` pattern (`src/lib/knowledge/dochubClient.ts` `getFileContent`): `arrayBuffer()`, **do not** JSON-parse.

Preview **always** uses this route (`GET /api/studio/items/:id/content`). Never `GET /api/knowledge/files/[id]/content` — that Knowledge route is write-reserved (K22) and must 400 `reserved` for studio files.

Headers Studio sets and Next **forwards** (or sets equivalently):

```
Content-Type: text/html; charset=utf-8
X-Content-Type-Options: nosniff
Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'
Cache-Control: private, no-store
```

CSP is copied from `htmlPageResponseHeaders()` (`src/lib/html/headers.ts`). It applies to **download and direct navigation**. It does **not** apply to `iframe srcDoc`. Embed control is `sandbox="allow-scripts"` (same as `HtmlPageEmbed`).

Query `download=1` adds `Content-Disposition: attachment; filename="<safe>.html"`. Sanitize: keep `[A-Za-z0-9._-]` from `title`, max 80 chars; fallback `infographic.html`. Never interpolate raw title.

#### `DELETE /v1/studio/items/:id`

200 `{ok:true, id}`. Soft-delete + cancel-if-running (§5.4) + Dochub folder delete. Idempotent.

### 6.2 Type enum (contract)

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

export const STUDIO_PHASE1_TYPES = ['infographic'] as const;
```

Phase 1 POST of any other value → 400 `unsupported_type`.

### 6.3 Next.js proxy

Keep the knowledge namespace for FILES/tree/search. Studio is a sibling API:

| Next route | Upstream |
|------------|----------|
| `GET /api/studio/health` | JWT required. If flag off / empty baseUrl → 503, **do not** call Studio. Else `GET /health`. |
| `POST /api/studio/jobs` | `createStudioJobForUser({ userId, chatId, body })`; return **202**. |
| `GET /api/studio/jobs/[id]` | `GET /v1/studio/jobs/:id` (debug/tool) |
| `GET /api/studio/items?chatId=` | Verify chat ownership; `GET /v1/studio/items?chatId=`; **strip `dochub_file_id`** before the browser JSON |
| `GET /api/studio/items/[id]` | `GET /v1/studio/items/:id`; **strip `dochub_file_id`** |
| `GET /api/studio/items/[id]/content` | Byte proxy; forward Content-Type / CSP / Content-Disposition / Cache-Control. Matcher **must** cover this path. Never Knowledge file-id. |
| `DELETE /api/studio/items/[id]` | `DELETE /v1/studio/items/:id` |

Browser paths include basePath: `/itms/ai/api/studio/...`. Middleware sees `/api/studio` (basePath stripped).

**401** without JWT (middleware) or without `x-user-id` (`userIdFrom`).  
**503** `{ message: "Studio is unavailable." }` when `studio.enabled` is false, `baseUrl` is empty, or fetch/timeout throws.  
**400** from Next pin / focusMode validation without calling Studio.  
**404** chat missing / wrong user.

Do not accept a client-supplied `X-User-Id` / `user_id` as override.

**Shared job helper** (`src/lib/studio/createStudioJobForUser.ts`), used by the route **and** `create_studio_artifact`:

```ts
export async function createStudioJobForUser(input: {
  userId: string;
  chatId: string;
  body: {
    type: string;
    title?: string;
    instruction?: string;
    pins?: KnowledgePin[];
    previousItemId?: string;
  };
}): Promise<{ job: StudioJob }>
```

Steps inside the helper (not in the tool): load `chats` row (`id` + `userId`); require `isKnowledgeFocusMode(focusMode)`; take `pins` from `body.pins` or `chats.knowledgeFolder`; run §5.5 validation; `studioClient.createStudioJob(userId, …)`; treat **202** as success.

`POST /api/studio/jobs`: `userIdFrom(req)`, `chatId` from body, then `createStudioJobForUser`. The optional chat tool fills `chatId` from `x-chat-id` and **calls this helper in-process**. The tool must **not** HTTP-fetch `/api/studio/jobs` (tool execute has no Bearer; middleware would re-verify). Do not call Studio origin from the tool (that would skip the chat-row check).

### 6.4 `studioClient.ts`

Mirror `dochubClient.ts` **JSON** helpers for job/item JSON. Content **must** follow `getFileContent`, not `send()`:

```ts
function userHeaders(userId: string, extra?: Record<string, string>): Headers {
  const headers = new Headers(extra);
  headers.set('X-User-Id', userId);
  headers.delete('Authorization');
  return headers;
}

async function send(userId: string, path: string, init: RequestInit, timeoutMs: number) {
  const url = `${config.baseUrl}${path}`; // http://192.168.1.56/studio + /v1/studio/jobs
  // JSON parse — jobs/items/health only
}

async function getStudioItemContent(userId: string, id: string, download?: boolean) {
  // Copy getFileContent: arrayBuffer(), return { bytes, contentType, headers }
}
```

| Method | Path |
|--------|------|
| `getStudioHealth()` | `GET /health` (still called **from Next after JWT**; no user header upstream) |
| `createStudioJob(userId, body)` | `POST /v1/studio/jobs` — treat **202** as success. Called only from `createStudioJobForUser`. |
| `getStudioJob(userId, id)` | `GET /v1/studio/jobs/:id` |
| `listStudioItems(userId, chatId)` | `GET /v1/studio/items?chatId=` |
| `getStudioItem(userId, id)` | `GET /v1/studio/items/:id` |
| `deleteStudioItem(userId, id)` | `DELETE /v1/studio/items/:id` |
| `getStudioItemContent(userId, id, download?)` | `GET /v1/studio/items/:id/content` **bytes** |

Map HTTP errors to `StudioError { status, code, message }` analogous to `DochubError`. Network/timeout → 503 `STUDIO_UNAVAILABLE_MESSAGE`.

### 6.5 Config

`data/config.json` (operator, restart Next after edit — `ConfigManager` loads once):

```json
{
  "studio": {
    "enabled": false,
    "baseUrl": "http://192.168.1.56/studio",
    "timeoutMs": 60000,
    "jobTimeoutMs": 900000
  }
}
```

| Field | Default | Notes |
|-------|---------|-------|
| `studio.enabled` | `false` | **Must stay false** until nginx `/studio/` is deployed and `GET http://192.168.1.56/studio/health` returns `{ok:true,service:"studio"}`. |
| `studio.baseUrl` | `http://192.168.1.56/studio` | Strip trailing slash. Empty → unconfigured. **No** `:8788` hatch. |
| `studio.timeoutMs` | `60000` | Per proxy request (202 create, poll, list). |
| `studio.jobTimeoutMs` | `900000` | UI poll cap (15 min) for Phase 1 infographic (queue + run). |

`getStudioConfig()` / `isStudioConfigured()` / `isStudioEnabled()` in `src/lib/studio/config.ts`, same parse helpers as `src/lib/knowledge/config.ts`.

Add `'studio'` to `SECRET_CONFIG_KEYS` in `src/lib/config/publicConfig.ts` (today: `adminUserIds`, `bypassPermissionCheck`, `dochub`, `knowledge`). `GET /api/config` omits it; `POST /api/config` rejects `studio` and `studio.*`.

`STUDIO_UNAVAILABLE_MESSAGE = 'Studio is unavailable.'`

**nginx (Mac), required for `enabled: true`:**

```nginx
location /studio/ {
    proxy_pass http://127.0.0.1:8788/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-User-Id $http_x_user_id;
    proxy_read_timeout 60s;
}
```

POST create returns 202 immediately; generation is not on that socket. Do not point Next at `127.0.0.1:8788` from Windows.

Live `data/config.json` still has `"dochub": { "baseUrl": "http://192.168.1.56:8787" }` (direct LAN). That is evidence **Dochub** is reachable on `:8787` today; it is **not** a reason to bind Studio on `0.0.0.0:8788` for UAT.

### 6.6 Middleware

`src/middleware.ts`:

- `PROTECTED_ROUTES` add `'/api/studio'`
- `matcher` add `'/api/studio/:path*'`

Both are mandatory. `PROTECTED_ROUTES` without a matcher entry never runs. Same JWT verify as `/api/knowledge`; sets `x-user-id`. Do not skip middleware on content GET.

### 6.7 Chat tool (later PR; specified now)

One tool. Do **not** add `generate_infographic`, `generate_slides`, etc.

```ts
// src/lib/search/shared/tools/studioArtifactTool.ts
name: 'create_studio_artifact'
label: 'Create Studio artifact'
description:
  'Start a Studio job from the currently pinned Knowledge folders. The artifact appears in the Studio panel. Types: infographic. Never pass user_id or pins.'
parameters: Type.Object({
  type: Type.String({ description: 'infographic' }),
  title: Type.Optional(Type.String()),
  instruction: Type.Optional(Type.String()),
})
```

Execute:

1. `getWritingTurnContext()`. No `userId` → `{ok:false, error:'No user bound'}`.
2. Pins = `writingTurnScopes(ctx)` mapped to `{library, path}`. Empty → `{ok:false, error:'Pin a Knowledge folder first.'}`.
3. `chatId` from `x-chat-id` (host). Missing → `{ok:false, error:'chatId is required'}`.
4. If `!isStudioEnabled()` → `{ok:false, error: STUDIO_UNAVAILABLE_MESSAGE}`; do not retry.
5. `await createStudioJobForUser({ userId, chatId, body: { type, title, instruction, pins } })`. Same helper as `POST /api/studio/jobs`. **Do not** `fetch('/itms/ai/api/studio/jobs')` (no Bearer in tool execute). **Do not** call Studio origin (would skip the chat-row check).
6. Return `{ ok:true, jobId, itemId, instruction: 'Tell the user the item will appear in Studio. Do not paste HTML.' }`.

Wrap execute in the writing ALS (`bindTurnStudioTool` / extend `bindTurnDochubTools`).

`writingToolsForTurn`: append `'create_studio_artifact'` only when `isStudioEnabled()`. Add the name to `writing-agent-template` **and** `writingToolsForTurn` in the same PR, then bump `SHARED_AGENT_CONTEXT_REV` (currently 21).

Friendly label in `src/lib/chat/agentProcess.ts` `TOOL_LABELS`: `create_studio_artifact: 'Create Studio artifact'`.

The model does not poll. `RightPanelProvider` polls `GET /api/studio/items?chatId=` while any item for this chat is non-terminal.

### 6.8 UI

Studio is **not** a second tab bar on `ChatRightPanel`. `ChatRightPanel` stays: `agentHtml` → `HtmlCanvas`, else `WritingPreviewPanel`.

Extend `PreviewTab` in `src/lib/chat/writingPreviewTabs.ts`:

```ts
export type PreviewTab = {
  id: string;
  label: string;
  kind: 'file' | 'html' | 'studio';
  source?: 'knowledge' | 'writing' | 'studio';
  fileId?: string;
  pageId?: string;
  studioItemId?: string;
};

export function studioTabId(): string {
  return 'studio';
}
```

**Health probe and tab bootstrap live on `RightPanelProvider`**, not on `StudioRail`. `RightPanelProvider` is already mounted in `src/app/layout.tsx` (inside `ChatProvider`) on every chat, including knowledge chats. `WritingPreviewPanel` only mounts `StudioRail` when `active.kind === 'studio'`, so a probe on the rail cannot run until the tab already exists.

Session state on `RightPanelProvider` (in-memory; not persisted):

| Ref | Meaning |
|-----|---------|
| `studioBootstrappedChatIds` | `Set<chatId>` already auto-inserted this page session (survives A→B→A) |
| `studioDismissedChatIds` | `Set<chatId>` whose Studio tab the user closed this session |
| `studioAvailable` | last health probe was ok (drives the FILES-rail Studio control) |

**Probe:** `useEffect` on `[focusMode, chatId]`. If `!isKnowledgeFocusMode(focusMode)` or no `chatId`, skip. Else `GET /itms/ai/api/studio/health` **once** for that chat (not on an interval). 503 / flag off → `studioAvailable=false`, do nothing (FILES preview stays as today). Ok → `studioAvailable=true`, then `openStudioTab({ reason: 'bootstrap' })` **once per chat**. Do **not** re-insert on every health poll.

`openStudioTab({ reason: 'bootstrap' | 'user' })` in `RightPanelContext.tsx`:

1. If `reason === 'bootstrap'` and `studioBootstrappedChatIds.has(chatId)`, **return** (already auto-inserted this session; user may have closed the tab). This gate does **not** apply to `reason === 'user'`.
2. If `previewTabs` has no `id === 'studio'`, insert `{ id: 'studio', kind: 'studio', label: 'Studio', source: 'studio' }` via `openPreviewTab`.
3. Select the Studio tab when `reason === 'user'`, or when there is no `activePreviewTabId`. Bootstrap must not steal an already-active file/html tab.
4. If `reason === 'bootstrap'`, add `chatId` to `studioBootstrappedChatIds`.
5. **`showPanel()`:**
   - `reason === 'user'` (FILES-rail Studio control): always `showPanel()`.
   - `reason === 'bootstrap'`: do **not** call `showPanel()` when the user persisted the panel closed (`RIGHT_PANEL_OPEN_STORAGE_KEY === '0'`) **and** `studioDismissedChatIds` already has this `chatId`. If the panel is persisted closed and this is the first insert (not dismissed), insert the tab **without** `showPanel()` so the chevron can reveal it. If the panel is not persisted closed, `showPanel()`.
6. Later health effects **must not** call `openStudioTab` again for a chat in `studioBootstrappedChatIds`.

The Studio tab **is closable** (`PreviewTabBar` close, same as file/html tabs). `closePreviewTab('studio')` adds `chatId` to `studioDismissedChatIds`. `shouldHidePanel` still means zero tabs (hides the panel and persists closed). Closing the tab does **not** re-run the health probe insert.

**Panel chevron** (`RightPanelToggle` / `RightPanelHideButton`) only `setOpen` / `persistOpen`. It hides the rail **without** destroying the Studio tab.

`defaultRightPanelOpen` stays true only for `agentHtml`.

**Recovery — FILES-rail Studio control:** in `WritingKnowledgeFiles.tsx`, inside `.writing-knowledge-files-header`, next to the existing FILES button and `.writing-knowledge-tree-actions` (expand/collapse). A button labeled `Studio`, `aria-label="Open Studio"`. Rendered only when `studioAvailable` is true (health ok). Click calls `openStudioTab({ reason: 'user' })` — inserts if missing, selects, **always** `showPanel()`. This is the re-open path after the user closed the tab. Do **not** re-insert on every health poll.

**Chat switch:** `previewTabs` is not keyed by `chatId` today (same as FILES file tabs). Studio tab id stays `'studio'`. Item poll always uses the current `chatId`. Phase 1 does not add a per-chat tab list.

`WritingPreviewPanel` render:

| `active.kind` | Body |
|---------------|------|
| `studio` | `StudioRail` (state machine below) |
| `html` + `pageId` | existing `HtmlPageEmbed` (legacy `poster_save`) |
| `file` + `fileId` | existing `WritingFileView` |
| none | existing empty copy |

**StudioRail states** (one tab, no nested tab bar):

| State | When | UI |
|-------|------|----|
| `empty-no-pins` | `parseKnowledgePins(knowledgeFolder)` empty | Copy: `I don't see any sources. Pin a folder from FILES first.` Type buttons disabled. |
| `list` | Has pins; no embed selected | Type buttons (implemented types only) + item list. |
| `generating` | Any item for this chat is `queued` or `running` | List with status badges; type button for that type disabled. Still `list` layout. |
| `html-embed` | User chose Open on a `succeeded` infographic | `StudioHtmlEmbed` (`srcDoc`, `sandbox="allow-scripts"`) + Back (returns to `list`) + Download. Do **not** open `kind: 'html'` (that is `data/html-pages`). |
| `failed` | Opened item or last job is `failed` | List row Failed (`title={last_error}`); optional inline error. |

`generating` is a list decoration, not a separate route. After Open, Back clears `studioItemId` on the tab.

**Type buttons:** Infographic only in Phase 1. Disabled in `empty-no-pins`.

**Item row:** title, type, `source_count` as `N sources`, relative time, status (`Queued` / `Generating` / `Ready` / `Failed`), overflow: Open / Download / Delete / Regenerate.

**Open:** `GET /api/studio/items/:id/content` with `getAuthHeaders()`, `res.text()` / bytes, `srcDoc`. Never point the iframe at Dochub, nginx `/studio`, or `/api/knowledge/files/[id]/content`.

**Download:** `?download=1` or client Blob (as `HtmlPageEmbed`).

**Delete:** confirm, `DELETE`, drop the row; if embed was that id, return to `list`.

**Regenerate:** `POST /api/studio/jobs` with current pins, `previousItemId`, same `chatId`. No `replace` field.

**Poll (chat-level, not `StudioRail`):** `RightPanelProvider` (or a `useStudioItems(chatId)` hook it calls) runs `GET /api/studio/items?chatId=` while **any** item for this `chatId` is `queued` or `running`, independent of which preview tab is active. Interval 1.5s. Stop when every item is terminal, after **15 minutes** (`jobTimeoutMs`), or when leaving the chat / knowledge mode. Also refresh on window focus. Do **not** poll `GET /api/studio/jobs/:id`. Do **not** bind the interval to `StudioRail` mount — switching to a FILES file tab unmounts the rail (`active.kind === 'file'`) and must **not** freeze Generating updates.

Expose `{ studioItems, studioItemsError, refreshStudioItems, studioAvailable, openStudioTab }` on `RightPanelContext`. `StudioRail` **reads** items from context; it does not start its own interval or health probe.

**Notifications banner:** out of scope.

**CSS:** `src/app/globals.css` `.studio-*`. Reuse `--wiki-border`, `--wiki-surface`, `--chat-topbar-height`. Default rail width is 560px (`RIGHT_PANEL_DEFAULT_WIDTH`); the 1080px poster uses `max-width:100%` (already in the template) inside the iframe.

**Components:**

| Path | Role |
|------|------|
| `src/components/RightPanelContext.tsx` | Health probe once per chat; `openStudioTab({ reason })`; chat-level item poll; `studioAvailable` |
| `src/components/WritingKnowledgeFiles.tsx` | Header **Studio** control (next to FILES) → `openStudioTab({ reason: 'user' })` |
| `src/components/studio/StudioRail.tsx` | State machine + list/embed UI. **No** health probe. **No** poll interval. |
| `src/components/studio/StudioTypeButtons.tsx` | Implemented types |
| `src/components/studio/StudioItemList.tsx` | Rows + overflow |
| `src/components/studio/StudioHtmlEmbed.tsx` | `srcDoc` + sandbox; clone of `HtmlPageEmbed` fetching **`/api/studio/items/:id/content`** |
| `src/components/WritingPreviewPanel.tsx` | `kind === 'studio'` branch |
| `src/lib/chat/writingPreviewTabs.ts` | `kind: 'studio'`; `openPreviewTab` also compares `studioItemId` |

Do **not** mount a parallel host from `ChatRightPanel.tsx`.

**Topbar:** no Share. Plus + Close X unchanged (`chatTopbar.test.ts`).

---

## 7. Data Model Changes

### 7.1 Studio SQLite

No Drizzle migration on Next. No new Postgres table. `chats.knowledgeFolder` remains the pin store; `chats.id` is `chatId`.

```sql
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL,          -- queued | running | succeeded | failed
  stage TEXT,
  last_error TEXT,
  instruction TEXT,
  previous_item_id TEXT,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  files_packed INTEGER,
  files_total INTEGER,
  pins_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);
CREATE INDEX jobs_user_chat ON jobs(user_id, chat_id, created_at);
CREATE INDEX jobs_item_status ON jobs(item_id, status);
CREATE INDEX jobs_user_queued ON jobs(user_id, status);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,          -- queued | running | succeeded | failed
  stage TEXT,
  job_id TEXT,
  source_count INTEGER NOT NULL, -- pin count
  files_packed INTEGER,
  files_total INTEGER,
  pins_json TEXT NOT NULL,
  dochub_file_id TEXT,           -- Studio-internal / Next server-only; omit from HTTP item JSON

  dochub_markdown_file_id TEXT,
  relative_path TEXT,
  content_type TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX items_user_chat ON items(user_id, chat_id, deleted_at, updated_at);
```

Do **not** add `jobs(user_id, id)` (PK already covers `id`). Worker writes `stage` / `files_packed` / `status` to **both** tables (item is the UI contract).

Jobs older than 7 days may be pruned; items stay. If SQLite is lost, Dochub still has `users/<id>/inbox/studio/{itemId}/`. Rebuild-from-tree is **not** Phase 1.

### 7.2 Dochub trees

```
users/<id>/inbox/studio/{itemId}/infographic.html
users/<id>/markdown/studio/{itemId}/infographic.md
```

Never public library. Never Next `data/html-pages`.

### 7.3 Reserved private root `studio` (hide + write-guard)

Add in `src/lib/knowledge/library.ts`:

```ts
export const HIDDEN_PRIVATE_FOLDERS = new Set(['studio']);

export function isHiddenPrivateFolder(path: string): boolean {
  const head = path.split('/').filter(Boolean)[0] || '';
  return HIDDEN_PRIVATE_FOLDERS.has(head);
}

export function pathHasStudioSegment(path: string): boolean {
  return path.split('/').filter(Boolean).some((seg) => seg === 'studio');
}

/** Public-library source check. Do **not** use on private pins. */
export function pathHasPublicSfcSegment(path: string): boolean {
  return path.split('/').filter(Boolean).some((seg) =>
    HIDDEN_PUBLIC_FOLDERS.has(seg),
  );
}

export function isReservedStudioSource(pin: {
  library: KnowledgeLibrary;
  path: string;
}): boolean {
  if (pathHasStudioSegment(pin.path)) return true;
  if (pin.library === 'public' && pathHasPublicSfcSegment(pin.path)) return true;
  return false;
}
```

Do **not** add a helper that 400s any `sfc` segment regardless of library. Private `sfc/testing2` is user data.

**Hide-on-read** (same idea as public `sfc`):

| Surface | Change |
|---------|--------|
| `GET /api/knowledge/tree` | `filterTree` private with `!isHiddenPrivateFolder` |
| `loadWritingTurnContext.ts` | Filter private tree |
| `writingPin.ts` `isPinableFolder` / flatten | Skip hidden private |
| `WritingKnowledgeAtMenu` / FILES | Tree already filtered |
| `createDochubTools` search/read/list | Drop hits under private `studio` **or** public `sfc`. Do **not** drop private `sfc/…` hits. |
| `POST /api/knowledge/search` | Filter **private** hits under `studio/` (public already uses `filterHiddenPublicHits`) |
| `parseKnowledgePins` / `uniqueKnowledgePins` | **Drop** persisted `private:studio` (and any pin whose first segment is `studio`). Next pin toggle persists the stripped list. |

**Write-reserve** (K22) — first path segment `studio`. Path-based routes 400 when the request path’s first segment is `studio`. **Id-based routes cannot use the hidden-filtered tree** (`GET /api/knowledge/tree` omits `studio/` after hide-on-read, so a tree walk on that response **fails open**).

**Id-based path resolve** (`src/lib/knowledge/resolveFilePathById.ts`), used before Knowledge delete/content-by-id:

1. Call Dochub `GET /v1/tree?library=private` (then `public` if needed) **without** `filterTree` / `isHiddenPrivateFolder`. Walk nodes for `node.file.id === fileId`. Use `node.path` (fallback `file.inbox_relpath` or `file.markdown_relpath` if `path` is empty).
2. Allowed alternative: Dochub `GET /v1/files/{id}` if it returns a path. That metadata GET is **unverified** in this repo (Appendix A) — do not invent the shape. Prefer the unfiltered tree walk until measured.
3. If path is **missing** **or** first segment is `studio` → 400 `{error:"reserved", message:"That folder name is reserved."}`. Do **not** call `deleteFileById` / `getFileContent`.

| Route | Behavior |
|-------|----------|
| `POST /api/knowledge/folders` | 400 `{error:"reserved", message:"That folder name is reserved."}` |
| `POST /api/knowledge/files` (`relative_path`) | 400 same |
| `POST /api/knowledge/folders/delete` when path first segment is `studio` | 400 same |
| `POST /api/knowledge/files/delete` with `{ path }` when first segment is `studio` | 400 same |
| `POST /api/knowledge/files/delete` with `{ id }` | Resolve via unfiltered lookup; missing path or first segment `studio` → 400 `reserved`. Do not delete. |
| `DELETE /api/knowledge/files/[id]` | Same unfiltered lookup; 400 `reserved`. Today this route calls `deleteFileById` with **no** path lookup. |
| `GET /api/knowledge/files/[id]/content` | Same unfiltered lookup; 400 `reserved`. Do not return Studio bytes. Preview uses `/api/studio/items/:id/content`. |

The Studio process is the only writer/deleter of `studio/{itemId}/`. Contract tests in PR 3 must cover **both** hide-on-read **and** id-based 400: tree hides `studio/` **and** `DELETE /api/knowledge/files/{id}` for a studio `file.id` still 400. Same for content GET.

### 7.4 Next disk

`savePosterHtml` / `data/html-pages/{userId}/{pageId}.html` remains for **legacy** `poster_save` only. New Studio items must not call `saveHtmlPage`.

---

## 8. Alternatives Considered

| Alternative | Verdict | Trade-off |
|-------------|---------|-----------|
| **1. Eight chat tools** (`generate_infographic`, `generate_slides`, …) | **Rejected** | Pollutes Q&A (already a risk with `poster_save`). One coarse tool + UI buttons share one job API. |
| **2. Studio as MCP on the Mac** | **Rejected** | Next is the only client. Async jobs are a poor fit for MCP tool-call latency. An MCP façade can wrap the same HTTP API later. |
| **3. Studio as routes inside Dochub** (`/v1/studio` in the qmd process) | **Rejected** | A video/LLM/OOM crash would take down ingest and search. Isolation is the §3.3 rules plus process split. Shared users/quota/tree is achieved by Studio calling Dochub over loopback. |
| **4. Next-in-process generation for all types** | **Rejected** | Fine for a single HTML poster; wrong for slides/audio/video. Dual-stores HTML on `data/html-pages`. |
| **5. LAN hatch `studio.baseUrl=http://192.168.1.56:8788`** | **Rejected** | Contradicts loopback bind. nginx `/studio/` is required instead. Debug `STUDIO_BIND=0.0.0.0` is env-only. |
| **6. Copy writing `infographic-poster` skill verbatim** | **Rejected** | Teaches `poster_save` + chat href. Fork a Studio skill (K23). |
| **7. SSE for job progress** | **Rejected for Phase 1** | Item-list poll is enough; matches Knowledge ingest. |
| **8. Postgres job metadata on Next** | **Rejected for Phase 1** | Studio SQLite + Dochub bytes. Next already has `chats` for `chatId` auth. |
| **9. Studio source inside this Next repo** (`services/studio` or submodule) | **Rejected (K26)** | User lock: sibling checkout `~/studio` next to Dochub. Python PRs stay on the Mac tree; this repo keeps the infographic skill + Next proxy. |

---

## 9. Security & Privacy Considerations

Threat model matches Dochub: **Next is the only trusted caller on the LAN. Studio trusts `X-User-Id`.**

| Threat | Mitigation | Severity if missed |
|--------|------------|--------------------|
| Browser calls Studio/Dochub directly | Bind `127.0.0.1`; nginx `/studio/` is not a first-party browser API. Browser only has `/itms/ai/api/studio`. | High |
| Client-supplied `user_id` / `X-User-Id` | Middleware overwrites `x-user-id` from verified JWT. **Matcher must include `/api/studio/:path*`** (miss = spoof). Tool schema has no `user_id`. | High |
| Invented `chatId` notebook | Next loads `chats` row (`id` + `userId`) and requires knowledge focusMode. | Medium |
| Pin escape (`../`, public `sfc`, `studio/`, nested `notes/studio`) | `isSafeRelativePath`, `isReservedStudioSource` (public `sfc` any segment + any `studio` segment) on Next **and** Studio; pack re-filters `studio` segments; Dochub scopes by `X-User-Id`. Private `sfc/…` pins stay valid. | High |
| User creates `studio/` in FILES | Write-reserve on folders/files/delete **and** id-based delete/content via unfiltered path resolve (K22). | High |
| Leaked `dochub_file_id` hits Knowledge file-id | Field omitted from browser item JSON. Knowledge `DELETE`/`GET …/content` by id 400 `reserved` after unfiltered lookup. Preview only `/api/studio/items/:id/content`. | High |
| Public library pollution | Uploads always `library=private`. | High |
| `studio.baseUrl` leaked on `GET /api/config` | `SECRET_CONFIG_KEYS` includes `studio`. | Medium |
| HTML XSS in preview | `sandbox="allow-scripts"` + `srcDoc`; `hasRemotePosterAsset`; CSP on download/direct nav. | Medium |
| Cross-user item guess | SQLite `user_id = X-User-Id`. Wrong user → 404. | High |
| JWT forwarded to Studio | `userHeaders` deletes `Authorization`. | Medium |
| Queue DoS | Concurrency 1 LLM; **2 queued jobs per user**; global FIFO still means one running job blocks the box. | Medium |
| Quota fill via Studio | Private 5 GiB cap; failed upload fails the job. | Low |
| Health queue depth | Visible to authenticated Next users only. Accepted. | Low |

Studio does not verify JWT. Compromised LAN + forged `X-User-Id` is the same residual risk as Dochub.

---

## 10. Observability

**Logs (structured JSON, one line per job transition):**

```json
{
  "service": "studio",
  "job_id": "job_…",
  "item_id": "…",
  "user_id": "1",
  "chat_id": "…",
  "type": "infographic",
  "status": "succeeded",
  "stage": "upload",
  "duration_ms": 14220,
  "files_packed": 4,
  "last_error": null
}
```

Do not log source markdown or HTML bodies.

**Health:** `queue.llm` / `queue.media`. Next `GET /api/studio/health` (JWT) is the operator probe.

**Failed jobs / items** keep `last_error` (`context overflow`, `truncated HTML`, `empty HTML`, Dochub message, `timed out after 180s`, `interrupted by restart`, `cancelled`, `No readable sources under the pinned folders.`). UI Failed badge `title={last_error}`.

**Metrics (optional Phase 1):** jobs_started, jobs_succeeded, jobs_failed, queue_wait_ms, generate_ms. No alerting spec in Phase 1.

---

## 11. Testing

Vitest `src/**/*.test.ts`. Contract tests via `readFileSync`. **No Playwright** unless the user later asks (`AGENTS.md`). PR 3 tests **must not** require a live Mac process (`enabled` false → 503).

### 11.1 Next contract (`src/lib/studio/*.test.ts` and knowledge tests)

| Case | Expect |
|------|--------|
| Routes exist | health, jobs, jobs/[id], items, items/[id], items/[id]/content |
| Middleware | **both** `PROTECTED_ROUTES` and `matcher` include `/api/studio` (restate: matcher miss = spoof) |
| JWT / x-user-id | 401 without `x-user-id`; does not call Studio |
| Health | Next `/api/studio/health` 401 without JWT; 503 when flag off |
| Forwards `X-User-Id` | `studioClient` sets `X-User-Id`, deletes `Authorization` |
| 202 create | `NextResponse` status 202; client treats 202 as success |
| Content | `getStudioItemContent` uses `arrayBuffer`, not JSON parse; forwards Content-Type |
| Empty pins | 400, no upstream |
| Pin `public:sfc` / public path with any `sfc` segment | 400 |
| Pin `private:sfc/testing2` | accepted (not 400) |
| Pin path `..` | 400 |
| Pin `private:studio` / `private:notes/studio/x` | 400 |
| Chat missing / wrong user | 404 |
| Non-knowledge `focusMode` | 400 |
| `studio.enabled` false | 503 even if baseUrl set |
| Empty `baseUrl` | 503 |
| `SECRET_CONFIG_KEYS` | omits `studio`; `isForbiddenConfigKey('studio.baseUrl')` |
| Hide `studio` | private tree, `@`, pins, search hits, dochubTools |
| Write-reserve path | folders POST `studio`, files `relative_path` `studio/…`, path-delete under `studio/` → 400 |
| Write-reserve id | Unfiltered lookup (not hidden tree). Missing path or first segment `studio` → 400. `DELETE /api/knowledge/files/{id}` for a studio `file.id` 400 **and** tree still hides `studio/`. Same for `POST …/files/delete` `{id}` and `GET …/files/{id}/content`. |
| Item JSON | Browser `GET /api/studio/items` has **no** `dochub_file_id` |
| Drop persisted pins | `parseKnowledgePins('private:studio')` → `[]` |
| Topbar | Plus present, Share absent |
| Knowledge tools | writing template still has `poster_save` until the tool PR |
| Preview tab | `writingPreviewTabs` accepts `kind: 'studio'` |
| Bootstrap | `RightPanelProvider` (not `StudioRail`) calls `openStudioTab` once per chat; health is not re-insert |
| FILES Studio control | `WritingKnowledgeFiles` header button calls `openStudioTab({ reason: 'user' })` |
| Poll owner | Item poll lives in `RightPanelProvider` / `useStudioItems`, not `StudioRail` |
| Job helper | `createStudioJobForUser` used by POST jobs route; tool execute has no `fetch('/api/studio/jobs')` |

### 11.2 Studio service (Mac repo)

| Case | Expect |
|------|--------|
| Pin validation | empty; `public:sfc`; public path with `sfc` segment; `private:studio`; nested `notes/studio`; `..`; bad library; **`private:sfc/testing2` accepted** |
| Pack | only `markdown_relpath`; skip failed gets; 9th file dropped; each file ≤ 8 KiB; total ≤ 64 KiB; any `studio` segment dropped; public `sfc` dropped; private `sfc` kept |
| HTML remote-asset reject | same fixtures as `savePoster.test.ts` |
| Empty / truncated HTML | job failed |
| Upload `library=private` and `relative_path` prefix `studio/{itemId}/` | fake Dochub |
| Stub upload (PR 2) | no-op HTML lands in fake Dochub so content GET works |
| Wrong `X-User-Id` | 404 |
| Boot | `queued` requeued; `running` → `interrupted by restart` |
| DELETE while running | skip upload |
| Replace | previous SQLite row `deleted_at`; same chat_id required |
| Queue cap | 3rd queued → 429 |
| Concurrency | second LLM job stays `queued` |
| Health `service === "studio"` | |

### 11.3 Manual (not a gate)

nginx `/studio/health` ok → set `enabled` true → pin a folder → Infographic → Studio tab Generating then Ready → Open `srcDoc` → Download → Delete. Close the Studio tab → FILES header **Studio** re-opens it. Switch to a FILES file tab while Generating → badges still advance. Second user id does not see the item. Kill Studio → Knowledge search still works. FILES cannot create `studio`. `DELETE /api/knowledge/files/{studioFileId}` → 400.

---

## 12. Rollout Plan

1. **Flag off by default.** Next can merge PR 3 without the Mac process.
2. Deploy Mac `studio` (launchd) + **nginx `/studio/`** + loopback Dochub. Confirm `GET http://192.168.1.56/studio/health` → `{ok:true,service:"studio"}`.
3. Set `studio.baseUrl` `http://192.168.1.56/studio`, restart Next, set `enabled: true` on UAT **only after step 2**.
4. Phase 1: infographic job + Studio tab. Writing `poster_save` remains.
5. After infographic is proven: PR 6 tool; later drop `poster_save`.
6. Phase 2 slides, Phase 3 audio/video.

**Rollback:**

- `studio.enabled` false (or empty `baseUrl`) → 503, no Studio tab, FILES header Studio control hidden. Chat Q&A unchanged. `poster_save` still works.
- Stop the Mac `studio` process. Dochub/qmd keep running.
- Artifacts remain in private `studio/` on Dochub.

**Feature flag matrix:**

| `enabled` | `baseUrl` | nginx `/studio/` | Behavior |
|-----------|-----------|------------------|----------|
| false | any | any | 503, no upstream |
| true | `""` | any | 503, no upstream |
| true | `http://192.168.1.56/studio` | **required** | proxy |
| true | `http://192.168.1.56:8788` | n/a | **Not supported.** Do not document. |

---

## 13. Open Questions

None. K26 locks the Mac Studio checkout as a sibling directory next to Dochub (`~/studio`). nginx `/studio/` is locked (K25). Qwen context length is **unverified** (Appendix A); Phase 1 still locks `max_tokens` 8192 and a 64 KiB source pack.

---

## 14. Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| LLM/OOM kills Studio | High | Separate process from Dochub; launchd restart; concurrency 1; boot marks `running` failed. |
| Infographic quality worse than `poster_save` | Medium | Keep `poster_save` until proven; same HTML rules + template; Studio skill without tool steps. |
| 8×8 KiB pack misses the “right” file | Medium | Pins are the chosen scope; wiki-first on structured public folders; instruction can name a file. |
| Private root pin includes huge libraries | Medium | 8-file / 64 KiB cap; skip failed gets; job fails if zero files. |
| SQLite lost on Mac disk | Low | Files remain under Dochub `studio/`. |
| nginx missing while `enabled: true` | High | K25: do not flip the flag until `/studio/health` works. |
| User-created `studio/` before write-guard | Medium | Ship hide **and** write-reserve in PR 3 (flag off). |
| DELETE racing upload | Medium | Re-read `deleted_at` before `POST /v1/files`. |
| Phase 2 slides (30 min) block infographic | Medium | LLM lane; call out when designing Phase 2. Not a Phase 1 defect. |
| Matcher omit `/api/studio/:path*` | High | Contract test both arrays. |
| Agent PPT Docker still on Windows for slides | Medium | Phase 1 does not ship slides. |

---

## 15. References

- `docs/superpowers/specs/2026-11-20-agent-knowledge-design.md`
- `docs/superpowers/specs/2026-11-20-writing-knowledge-files-design.md`
- `src/lib/knowledge/dochubClient.ts` — `userHeaders`, `send`, `getFileContent` (byte path), `uploadFile`, `getHealth`
- `src/lib/knowledge/config.ts` — `DEFAULT_DOCHUB_BASE_URL` `http://192.168.1.56:8787`, `DOCHUB_UNAVAILABLE_MESSAGE`
- `src/lib/knowledge/library.ts` — `KnowledgePin`, `HIDDEN_PUBLIC_FOLDERS`, `MAX_KNOWLEDGE_PINS`
- `src/lib/knowledge/http.ts` — `userIdFrom`, `unauthorized`
- `src/lib/knowledge/paths.ts` — `isSafeRelativePath`
- `src/lib/knowledge/dochubGet.ts` — `DOCHUB_MAX_BYTES` 200 KiB, `DOCHUB_READ_CHAR_BUDGET` 100_000
- `src/lib/knowledge/writingPin.ts` — `isPinableFolder`, `pathInsidePin`
- `src/lib/knowledge/tree.ts` — `listKnowledgeFiles`, `isStructuredKnowledgeNode`
- `src/lib/knowledge/publicAccess.ts` — curator allow-list (not used for Studio writes)
- `src/lib/search/shared/tools/dochubTools.ts` — `createDochubTools`
- `src/lib/search/shared/agent/getSharedAgentContext.ts` — writing tools, `SHARED_AGENT_CONTEXT_REV = 21`
- `src/lib/html/savePoster.ts` — `POSTER_HTML_MAX_CHARS`, `hasRemotePosterAsset`
- `src/lib/html/headers.ts` — `htmlPageResponseHeaders` CSP
- `src/components/HtmlPageEmbed.tsx` — `sandbox="allow-scripts"` + `srcDoc`
- `src/components/WritingPreviewPanel.tsx` / `src/lib/chat/writingPreviewTabs.ts` — `kind: 'file' \| 'html'` today
- `src/components/RightPanelContext.tsx` — `showPanel` always `persistOpen(true)`; knowledge `shouldHidePanel` closes when zero tabs
- `src/components/WritingKnowledgeFiles.tsx` — FILES header + expand/collapse
- `src/app/api/knowledge/files/[id]/route.ts` — `deleteFileById` with no path lookup today
- `src/middleware.ts` — `PROTECTED_ROUTES` + `matcher` (knowledge today; studio must match both)
- `src/lib/config/publicConfig.ts` — `SECRET_CONFIG_KEYS`
- `src/lib/db/schema.ts` — `chats.id`, `chats.userId`, `chats.focusMode`, `chats.knowledgeFolder`
- `skills/infographic-poster/SKILL.md` — writing path only
- Agent PPT (other branch): `ppt.baseUrl` `http://192.168.1.56:8003/v1`

---

## 16. PR Plan

Each PR is independently reviewable. Do not mix Mac runtime and Next UI in one PR. PR 3 tests must not require a live Mac.

| PR | Title | Files / components | Depends on | Description |
|----|-------|--------------------|------------|-------------|
| **1** | Spec: Knowledge Studio | `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md` | — | This document. |
| **2** | Mac Studio process skeleton | New repo/checkout `~/studio` (sibling to Dochub, **not** this Next tree). FastAPI app; `GET /health`; SQLite; pin validation; **full** `POST/GET /v1/studio/jobs`, `GET /v1/studio/items`, `GET /v1/studio/items/:id`, `GET /v1/studio/items/:id/content`, `DELETE /v1/studio/items/:id`; in-process queue; boot recovery; cancel-on-delete; per-user queued cap; **no-op infographic that uploads stub HTML to Dochub** `studio/{itemId}/` (fake Dochub in tests, real Dochub in UAT). Pack unit tests (markdown_relpath, 8×8 KiB, reserved segments). | PR 1 | Content GET and Next PR 5 preview can run against the stub. Python PRs land in `~/studio`. |
| **3** | Next proxy + reserved `studio/` + tests (flag off) | `src/lib/studio/*` including **`createStudioJobForUser.ts`**, `src/app/api/studio/**`, config, `publicConfig.ts`, **both** middleware arrays, chat-row auth on POST/GET items, byte content proxy that **omits `dochub_file_id`**, 202 preserve. Hide+reserve: `library.ts`, `tree/route.ts`, `folders/route.ts`, `files/route.ts`, delete routes, **`files/[id]` + `files/[id]/content` unfiltered path resolve**, `search/route.ts`, `writingPin.ts`, `loadWritingTurnContext.ts`, `dochubTools.ts`, `parseKnowledgePins`, `resolveFilePathById.ts`. Vitest for every surface including tree-hides-studio **and** DELETE-by-id still 400. | PR 1 (can land before PR 2 is deployed) | `enabled` false → 503. No UI. No live Mac required. |
| **4** | Infographic worker + Studio skill + token pack | `src/lib/studio/skills/infographic/SKILL.md` + template (no `poster_save`); Mac LLM client `max_tokens` 8192; overflow/empty/truncated fail; replace-after-success transaction; real pack algorithm. | PR 2 | Turns the stub into a real poster. |
| **5** | Studio tab in `WritingPreviewPanel` | `kind: 'studio'`; **`RightPanelProvider` health probe once per chat + chat-level item poll**; `openStudioTab({ reason })`; FILES-rail Studio control in `WritingKnowledgeFiles` header; `StudioRail` state machine **without** probe/poll; type buttons; item list; `StudioHtmlEmbed` `srcDoc` from `/api/studio/items/:id/content`. **Requires nginx `/studio/` before `enabled: true`.** Can be developed against PR 2 stub **or** PR 4 worker. | PR 3 + (PR 2 stub or PR 4) | Infographic only. No Playwright. Tab is closable. |
| **6** | Optional `create_studio_artifact` tool | `studioArtifactTool.ts` calls **`createStudioJobForUser` in-process** (no HTTP fetch), `writingToolsForTurn`, template, ALS bind, `TOOL_LABELS`, `SHARED_AGENT_CONTEXT_REV` | PR 5 | Same helper as POST jobs; host injects pins + userId + chatId. |
| **7+** | Later | `mind_map` / `quiz`; Phase 2 `slides`; Phase 3 audio/video; retire `poster_save` | PR 5/6 proven | Not Phase 1. |

---

## 17. Files (expected touch list, not this spec PR)

| Path | Change |
|------|--------|
| `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md` | This spec |
| Mac `~/studio` (sibling to Dochub) | New Python process. Not a folder in this Next repo. |
| `src/lib/studio/config.ts` | `getStudioConfig`, defaults, unavailable message |
| `src/lib/studio/studioClient.ts` | JSON client + byte `getStudioItemContent` |
| `src/lib/studio/pins.ts` | Shared pin validation (`isReservedStudioSource`) |
| `src/lib/studio/createStudioJobForUser.ts` | Shared helper for POST jobs **and** the chat tool |
| `src/lib/studio/types.ts` | Job/item types |
| `src/lib/studio/skills/infographic/*` | Studio skill + template (PR 4) |
| `src/lib/studio/*.test.ts` | Contract tests |
| `src/app/api/studio/**/route.ts` | Proxy routes |
| `src/middleware.ts` | `PROTECTED_ROUTES` **and** `matcher` |
| `src/lib/config/publicConfig.ts` | Secret `studio` |
| `src/lib/knowledge/library.ts` | `HIDDEN_PRIVATE_FOLDERS`, `pathHasStudioSegment`, `isReservedStudioSource`, pin parse drop |
| `src/lib/knowledge/resolveFilePathById.ts` | Unfiltered Dochub tree walk for id-based reserve |
| `src/app/api/knowledge/tree/route.ts` | Filter private `studio` |
| `src/app/api/knowledge/folders/route.ts` | Reject reserved root |
| `src/app/api/knowledge/files/route.ts` | Reject reserved `relative_path` |
| `src/app/api/knowledge/files/delete/route.ts` / `folders/delete` / `files/[id]` / `files/[id]/content` | Reject reserved delete **and** content-by-id after unfiltered path resolve |
| `src/app/api/knowledge/search/route.ts` | Filter private `studio` hits |
| `src/lib/knowledge/writingPin.ts` | Not pinable |
| `src/lib/search/shared/runtime/loadWritingTurnContext.ts` | Filter tree |
| `src/lib/search/shared/tools/dochubTools.ts` | Drop reserved-segment hits |
| `src/lib/chat/writingPreviewTabs.ts` | `kind: 'studio'` |
| `src/components/WritingPreviewPanel.tsx` | Studio branch |
| `src/components/RightPanelContext.tsx` | Health probe, `openStudioTab`, chat-level item poll |
| `src/components/WritingKnowledgeFiles.tsx` | Header Studio control |
| `src/components/studio/*` | Rail UI (no probe, no poll interval) |
| `src/app/globals.css` | `.studio-*` |
| `src/lib/search/shared/tools/studioArtifactTool.ts` | PR 6 |
| `src/lib/search/shared/agent/getSharedAgentContext.ts` | Tool list / rev bump (PR 6) |
| `data/config.json` | Operator `studio` section (local; do not commit secrets) |

No Drizzle migration. No iTMS permission row. Do not restore Share.

---

## Appendix A — Ops facts: in-repo vs unverified

Do **not** invent probe results. Implementers must measure Mac bind/nginx before flipping `studio.enabled`.

**Probed in this workspace (`D:\Projects\new-ai-agent`):**

- basePath `/itms/ai`
- `PROTECTED_ROUTES` / `matcher` include `/api/knowledge`, **not** `/api/studio`
- `SECRET_CONFIG_KEYS`: `adminUserIds`, `bypassPermissionCheck`, `dochub`, `knowledge`
- `HIDDEN_PUBLIC_FOLDERS = sfc`; `MAX_KNOWLEDGE_PINS = 5`
- `DEFAULT_DOCHUB_BASE_URL` and live `data/config.json` `dochub.baseUrl` = `http://192.168.1.56:8787`
- Live `base.baseURL` = `http://192.168.1.56:8003/v1`; `base.modelId` = `Qwen3.8-Flash-Next-oQ4e-mtp`
- `userHeaders` strips `Authorization`; `uploadFile` treats HTTP 202 as success; `getFileContent` returns bytes
- `POSTER_HTML_MAX_CHARS` 200_000; `hasRemotePosterAsset`; `htmlPageResponseHeaders` CSP string; `HtmlPageEmbed` `srcDoc` + `sandbox="allow-scripts"`
- `savePosterHtml` writes `data/html-pages/{userId}/{pageId}.html`; `newHtmlPageId()` is 16 hex
- `SHARED_AGENT_CONTEXT_REV = 21`; writing tools `search, read, list, read_skill, poster_save`
- `usesRightPanel('agentKnowledge')`; `defaultRightPanelOpen` only `agentHtml`; `PreviewTab.kind` is `'file' \| 'html'`
- `RightPanelProvider` is in `src/app/layout.tsx` inside `ChatProvider`; it already calls `useChat()` (has `chatId`)
- `WritingKnowledgeFiles` header is FILES + expand/collapse only (no Studio control yet)
- `DELETE /api/knowledge/files/[id]` calls `deleteFileById` with **no** path lookup; `GET …/files/[id]/content` calls `getFileContent` with **no** path lookup
- `knowledgeRoutes.test.ts` creates private `sfc/testing2/child` (allowed)
- ConfigManager reads `data/config.json` once at process start
- No `src/lib/ppt` on this tree; no nginx config files in this repo
- `DEFAULT_MAX_USER_BYTES` 5 GiB; `DOCHUB_MAX_BYTES` 200 KiB

**Not in this workspace (unverified — do not treat as measured):**

- Dochub’s real listen address (loopback vs `0.0.0.0:8787`)
- Whether UAT nginx already has `location /dochub/` or `/studio/`
- launchd unit name for Dochub
- Whether `:8003` is the same Mac as Dochub
- Qwen context window (Phase 1 still locks `max_tokens` 8192 and 64 KiB source)
- Whether Dochub itself enforces `maxUserBytes`
- Exact `GET /v1/tree?path=` file-node shape (pack requires `markdown_relpath`; if missing, skip)
- Dochub `GET /v1/files/:id` metadata (not content). Id-based reserve prefers an unfiltered tree walk until this is measured.
- A document titled “Knowledge P0–P2” (isolation is §3.3, from this repo’s code)
