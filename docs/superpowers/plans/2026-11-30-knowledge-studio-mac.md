# Knowledge Studio (Mac `~/studio`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> Sequencer: `docs/superpowers/plans/2026-11-30-knowledge-studio.md`. Spec: `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md`. Next plan: `docs/superpowers/plans/2026-11-30-knowledge-studio-next.md`.
>
> **Checkout (K26):** all files in this plan live in a **sibling directory next to Dochub**, e.g. `~/studio`. Do **not** create `services/studio` inside `D:\Projects\new-ai-agent`. Python PRs happen in that Mac repo. Copy this plan into the Mac repo if helpful; the canonical copy stays in the Next docs tree.

**Goal:** Run a FastAPI job service that accepts Studio jobs, packs pin-scoped markdown from Dochub, generates infographic HTML with the local LLM, and uploads artifacts to private `studio/{itemId}/`.

**Architecture:** Process `studio` binds `127.0.0.1:8788`. Auth is `X-User-Id` only (no JWT). SQLite holds jobs/items; artifact bytes go to Dochub over loopback. Phase 1 worker is an in-process coroutine on an LLM semaphore of 1. UI polls **items**, not jobs.

**Tech Stack:** Python 3.12, FastAPI, uvicorn, aiosqlite, httpx, pytest, pytest-asyncio.

**Spec:** `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md` (K1–K2, K5–K6, K9–K10, K15, K17–K21, K23–K26, §5.4–5.9, §6.1, §7.1–7.2, §11.2, PR 2/4).

## Global Constraints

Follow the sequencer. Additional Mac-only rules:

- Bind `127.0.0.1:8788` in UAT. `STUDIO_BIND=0.0.0.0` is debug-only.
- Dochub from Studio: `http://127.0.0.1:8787` (or `http://127.0.0.1/dochub` if nginx fronts it on loopback). Always send `X-User-Id`; never `Authorization`.
- LLM: `http://127.0.0.1:8003/v1`, model `Qwen3.8-Flash-Next-oQ4e-mtp`, `max_tokens` **8192**, `temperature` 0.3.
- Uploads always `library=private`, `relative_path` prefix `studio/{itemId}/`.
- Job states: `queued | running | succeeded | failed`. Stages: `pack_sources | generate | validate | upload`.
- Per-user cap: 2 jobs with `status=queued`. Third POST → 429 `queue_full`.
- Infographic running timeout 180s (not including queue wait).
- `GET /health` has no auth. Every other route requires `X-User-Id` or 401 `{error:"unauthorized", message:"X-User-Id is required"}`.
- Wrong user's job/item id → 404 (do not leak).
- Canonical infographic skill is copied from the Next repo `src/lib/studio/skills/infographic/` into `$STUDIO_DATA/skills/infographic/`. Log SHA at boot. The skill must not mention `poster_save`.
- Tests use a **fake Dochub** ASGI/httpx app. Do not require the live Mac LLM until Task 8's unit tests mock Chat Completions.
- `pytest -q`. Commit in the Mac repo.

## Review Focus

1. Restart while `running` → `failed` `interrupted by restart`, no resume. Task 6.
2. DELETE during generate skips Dochub upload. Task 5.
3. Pack keeps `markdown_relpath` only; skips inbox/PDF; drops `studio` segments; keeps private `sfc`. Task 7.
4. Replace-after-success: previous SQLite row `deleted_at`; failed regen leaves previous listed. Task 8.
5. HTML with remote `src=` fails validation. Task 8.

## File map (`~/studio`)

| File | Responsibility |
|------|----------------|
| `pyproject.toml` | Package `studio`, pytest, ruff optional |
| `studio/__init__.py` | Version |
| `studio/app.py` | FastAPI app, health, routes |
| `studio/config.py` | Env: bind, data dir, Dochub URL, LLM |
| `studio/auth.py` | `X-User-Id` dependency |
| `studio/db.py` | aiosqlite schema + helpers |
| `studio/pins.py` | Same rules as Next `src/lib/studio/pins.ts` |
| `studio/models.py` | Pydantic job/item payloads |
| `studio/queue.py` | In-process queue, semaphores, boot recovery |
| `studio/dochub.py` | Tree, documents, upload, folder delete |
| `studio/pack.py` | 8×8 KiB markdown_relpath pack |
| `studio/html_validate.py` | HTMLISH, remote assets, truncated |
| `studio/worker_infographic.py` | LLM + validate + upload |
| `studio/skills/infographic/` | Copied skill + template |
| `tests/conftest.py` | TestClient, fake Dochub, tmp SQLite |
| `tests/test_health.py` | Health |
| `tests/test_pins.py` | Pin validation |
| `tests/test_jobs.py` | POST/GET jobs/items |
| `tests/test_queue.py` | Cap, cancel, boot |
| `tests/test_pack.py` | Source pack |
| `tests/test_infographic.py` | Worker + replace |
| `README.md` | launchd, nginx snippet, env |

Default data dir `$STUDIO_DATA` = `~/studio-data/`. SQLite `$STUDIO_DATA/studio.sqlite`.

---

### Task 1: FastAPI skeleton + health

**Files:**
- Create: `~/studio/pyproject.toml`
- Create: `~/studio/studio/__init__.py`
- Create: `~/studio/studio/config.py`
- Create: `~/studio/studio/app.py`
- Test: `~/studio/tests/test_health.py`
- Test: `~/studio/tests/conftest.py`

**Interfaces:**
- Consumes: nothing
- Produces: `create_app() -> FastAPI`; `GET /health` → 200 `{ok:true, service:"studio", queue:{llm:0, media:0}, llm_busy:false, media_busy:false}`

- [ ] **Step 1: Write the failing test**

`tests/test_health.py`:

```python
from fastapi.testclient import TestClient
from studio.app import create_app

def test_health_ok():
    client = TestClient(create_app())
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["service"] == "studio"
    assert body["queue"] == {"llm": 0, "media": 0}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_health.py -q`
Expected: FAIL — `studio.app` missing.

- [ ] **Step 3: Write minimal implementation**

`pyproject.toml`:

```toml
[project]
name = "studio"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
  "fastapi>=0.115",
  "uvicorn[standard]>=0.32",
  "aiosqlite>=0.20",
  "httpx>=0.27",
  "pydantic>=2",
]

[project.optional-dependencies]
dev = ["pytest>=8", "pytest-asyncio>=0.24"]

[tool.pytest.ini_options]
asyncio_mode = "auto"
```

`create_app()` returns FastAPI with the health route. Default bind documented in README: `uvicorn studio.app:app --host 127.0.0.1 --port 8788`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_health.py -q`
Expected: PASS

- [ ] **Step 5: Commit** (in `~/studio`)

```
feat: add Studio health endpoint
```

---

### Task 2: SQLite schema + pin validation + auth

**Files:**
- Create: `~/studio/studio/db.py`
- Create: `~/studio/studio/pins.py`
- Create: `~/studio/studio/auth.py`
- Create: `~/studio/studio/models.py`
- Test: `~/studio/tests/test_pins.py`
- Modify: `~/studio/tests/conftest.py` (tmp sqlite via env `STUDIO_DATA`)

**Interfaces:**
- Consumes: Task 1 app
- Produces:
  - `require_user_id` FastAPI dependency: missing header → 401 `{error:"unauthorized", message:"X-User-Id is required"}`
  - `init_db(path)` creates `jobs` and `items` tables exactly as spec §7.1 (including `dochub_file_id` column on items, indexes `jobs_user_chat`, `jobs_item_status`, `jobs_user_queued`, `items_user_chat`)
  - `validate_pins(pins) -> list[dict] | raises HTTPException` matching Next messages:
    - empty → 400 `bad_request` `Pin a Knowledge folder first.`
    - public any `sfc` segment → 400 `bad_path` `Invalid path`
    - any `studio` segment → 400 `bad_path` `Studio artifacts cannot be used as sources.`
    - private `sfc/testing2` **allowed**
    - `..` → 400 `bad_path` `Invalid path`
    - library not private/public → 400
    - more than 5 → 400 `You can pin up to 5 folders or files.`
  - `new_item_id() -> str` 16 lowercase hex

- [ ] **Step 1: Write the failing tests**

```python
from studio.pins import validate_pins
from fastapi import HTTPException
import pytest

def test_empty_pins():
    with pytest.raises(HTTPException) as ei:
        validate_pins([])
    assert ei.value.status_code == 400
    assert ei.value.detail["error"] == "bad_request"
    assert ei.value.detail["message"] == "Pin a Knowledge folder first."

def test_public_sfc_rejected_private_sfc_ok():
    with pytest.raises(HTTPException):
        validate_pins([{"library": "public", "path": "sfc"}])
    assert validate_pins([{"library": "private", "path": "sfc/testing2"}])

def test_studio_segment_rejected():
    with pytest.raises(HTTPException) as ei:
        validate_pins([{"library": "private", "path": "notes/studio/x"}])
    assert ei.value.detail["error"] == "bad_path"
```

Auth: `GET /v1/studio/items` without header → 401 (add a stub route or wait until Task 3; if no route yet, unit-test the dependency).

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_pins.py -q`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

SQL from spec §7.1 verbatim. Path safety: reject empty, `\`, leading `/`, `.` / `..` segments, length > 500.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_pins.py tests/test_health.py -q`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat: add sqlite schema, pin validation, and X-User-Id auth
```

---

### Task 3: Job and item HTTP API (enqueue only)

**Files:**
- Modify: `~/studio/studio/app.py`
- Modify: `~/studio/studio/db.py` (insert job+item)
- Create: `~/studio/studio/queue.py` (enqueue; worker can be no-op until Task 4)
- Test: `~/studio/tests/test_jobs.py`

**Interfaces:**
- Consumes: `validate_pins`, `require_user_id`, db
- Produces:
  - `POST /v1/studio/jobs` → **202** `{ job: { id, type, status: "queued", item_id, chat_id, created_at } }`
  - Required body: `type`, `pins`, `chatId`. Phase 1 `type` must be `infographic` else 400 `unsupported_type` `Studio type is not available.`
  - Missing `chatId` → 400 `chatId is required.`
  - `GET /v1/studio/jobs/{id}` (same user)
  - `GET /v1/studio/items?chatId=` required; 400 without; order `updated_at` desc; exclude `deleted_at`; cap 100
  - `GET /v1/studio/items/{id}`
  - Item JSON **omits `dochub_file_id`**
  - `source_count` = pin count
  - Item row stores `job_id`, `stage`, `status` immediately (`queued`)
  - Per-user 2 queued cap → 429 `{error:"queue_full", message:"You already have 2 Studio jobs waiting."}`
  - `previousItemId` for another chat/user → 404
  - In-progress regenerate (`previousItemId` whose job is queued/running) → 409 `{error:"job_in_progress", message:"This Studio item is already generating.", job: {...}}`
  - No `replace` field

- [ ] **Step 1: Write the failing tests**

```python
def test_create_job_202(client):
    res = client.post(
        "/v1/studio/jobs",
        headers={"X-User-Id": "1"},
        json={
            "type": "infographic",
            "chatId": "chat-1",
            "pins": [{"library": "private", "path": "notes"}],
        },
    )
    assert res.status_code == 202
    job = res.json()["job"]
    assert job["status"] == "queued"
    assert job["item_id"]
    listed = client.get(
        "/v1/studio/items",
        params={"chatId": "chat-1"},
        headers={"X-User-Id": "1"},
    )
    assert listed.status_code == 200
    item = listed.json()["items"][0]
    assert "dochub_file_id" not in item
    assert item["source_count"] == 1
    assert item["job_id"] == job["id"]

def test_wrong_user_404(client):
    created = client.post(
        "/v1/studio/jobs",
        headers={"X-User-Id": "1"},
        json={
            "type": "infographic",
            "chatId": "chat-1",
            "pins": [{"library": "private", "path": "notes"}],
        },
    )
    item_id = created.json()["job"]["item_id"]
    res = client.get(f"/v1/studio/items/{item_id}", headers={"X-User-Id": "2"})
    assert res.status_code == 404

def test_queue_cap_429(client):
    body = {
        "type": "infographic",
        "chatId": "chat-1",
        "pins": [{"library": "private", "path": "notes"}],
    }
    assert client.post("/v1/studio/jobs", headers={"X-User-Id": "1"}, json=body).status_code == 202
    assert client.post("/v1/studio/jobs", headers={"X-User-Id": "1"}, json=body).status_code == 202
    third = client.post("/v1/studio/jobs", headers={"X-User-Id": "1"}, json=body)
    assert third.status_code == 429
    assert third.json()["error"] == "queue_full"

def test_unsupported_type(client):
    res = client.post(
        "/v1/studio/jobs",
        headers={"X-User-Id": "1"},
        json={
            "type": "quiz",
            "chatId": "chat-1",
            "pins": [{"library": "private", "path": "notes"}],
        },
    )
    assert res.status_code == 400
    assert res.json()["error"] == "unsupported_type"
```

For queue cap tests, keep the worker **not** draining the queue (or pause it) so jobs stay `queued`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_jobs.py -q`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Insert job + item in one transaction. `instruction` max 4096 UTF-8 chars; `title` max 200; default title `Infographic · {first pin path}`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_jobs.py tests/test_pins.py tests/test_health.py -q`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat: add studio job and item HTTP API
```

---

### Task 4: Stub infographic worker + fake Dochub upload

**Files:**
- Create: `~/studio/studio/dochub.py`
- Modify: `~/studio/studio/queue.py` (LLM semaphore = 1; run stub coroutine)
- Create: `~/studio/studio/worker_infographic.py` (stub: skip LLM, write fixed HTML)
- Modify: `~/studio/tests/conftest.py` (fake Dochub: tree, documents, POST files 202, content GET)
- Test: `~/studio/tests/test_jobs.py` (wait until succeeded)

**Interfaces:**
- Consumes: job row
- Produces: stub HTML `<html><body><h1>stub</h1></body></html>` uploaded via `POST /v1/files` multipart:
  - `file` = HTML bytes, name `infographic.html`
  - `markdown` = sidecar with YAML `studio_item_id`, `studio_type`, `chat_id`, `title`
  - `relative_path` = `studio/{itemId}/infographic.html`
  - `library` = `private`
- On Dochub 202: store `items.dochub_file_id` from `file.id`; set job **and item** `succeeded`
- Re-read `deleted_at` / `cancel_requested` **immediately before** upload; if set, skip upload, job `failed` `cancelled`
- Content route (Task 5 can land in the same PR if small): `GET /v1/studio/items/{id}/content` reads Dochub inbox bytes, sets headers from spec §6.1 (CSP string from Next `htmlPageResponseHeaders`)

Fake Dochub in tests:
- In-memory map `files[file_id] = bytes`
- `POST /v1/files` → 202 `{file:{id}, task:{id}}`
- `GET /v1/files/{id}/content?tree=inbox` → bytes
- `POST /v1/folders/delete` removes prefix
- `GET /v1/tree` / `GET /v1/documents` used in Task 7; return empty until then

- [ ] **Step 1: Write the failing test**

```python
def test_stub_job_uploads_private_studio_html(client, fake_dochub):
    res = client.post(
        "/v1/studio/jobs",
        headers={"X-User-Id": "1"},
        json={
            "type": "infographic",
            "chatId": "chat-1",
            "pins": [{"library": "private", "path": "notes"}],
        },
    )
    item_id = res.json()["job"]["item_id"]
    # poll
    for _ in range(50):
        listed = client.get(
            "/v1/studio/items",
            params={"chatId": "chat-1"},
            headers={"X-User-Id": "1"},
        )
        item = listed.json()["items"][0]
        if item["status"] in {"succeeded", "failed"}:
            break
    assert item["status"] == "succeeded"
    assert item["relative_path"] == f"studio/{item_id}/infographic.html"
    uploaded = fake_dochub.files_by_path[f"private:studio/{item_id}/infographic.html"]
    assert b"<html" in uploaded
    content = client.get(
        f"/v1/studio/items/{item_id}/content",
        headers={"X-User-Id": "1"},
    )
    assert content.status_code == 200
    assert "text/html" in content.headers["content-type"]
    assert b"<html" in content.content
```

Also assert fake Dochub saw `library=private` and `X-User-Id: 1`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/test_jobs.py::test_stub_job_uploads_private_studio_html -q`
Expected: FAIL — items stay queued

- [ ] **Step 3: Write minimal implementation**

Start a background asyncio task from `create_app` lifespan that drains `queue.llm` with `asyncio.Semaphore(1)`. Stub worker does not call LLM.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_jobs.py tests/test_health.py -q`
Expected: PASS. Queue-cap test must pause the worker or count only `queued` before the stub finishes — if the stub is fast, create three jobs with worker held: expose `app.state.hold_workers = True` in that test.

- [ ] **Step 5: Commit**

```
feat: stub infographic worker uploads HTML to Dochub
```

---

### Task 5: DELETE, cancel, content download filename

**Files:**
- Modify: `~/studio/studio/app.py`
- Modify: `~/studio/studio/queue.py` / worker
- Test: `~/studio/tests/test_queue.py`

**Interfaces:**
- Consumes: item id
- Produces:
  - `DELETE /v1/studio/items/{id}` → 200 `{ok:true, id}` even if running (do **not** 409)
  - Soft-delete `deleted_at=now`, `cancel_requested=1` on job
  - Worker skips upload; `last_error` `cancelled`
  - Best-effort Dochub `POST /v1/folders/delete` `{path: "studio/{itemId}", library: "private"}`
  - Idempotent second DELETE → 200
  - `GET .../content?download=1` adds `Content-Disposition: attachment; filename="<safe>.html"` where safe is `[A-Za-z0-9._-]` from title, max 80, fallback `infographic.html`

- [ ] **Step 1: Write the failing tests**

Hold worker before upload. POST job, DELETE, release worker. Assert fake Dochub has **no** file for that itemId. Item list excludes it.

Download filename: title `Q3 controls!` → `Q3-controls.html` or stripped equivalent matching the sanitize rule (keep `[A-Za-z0-9._-]`, spaces can become empty so fallback or replace — spec says keep those chars from title; `Q3controls.html` is fine). Implement: filter chars, if empty `infographic.html`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_queue.py -q`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_queue.py tests/test_jobs.py -q`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat: cancel running studio jobs and sanitize download names
```

---

### Task 6: Boot recovery + concurrency

**Files:**
- Modify: `~/studio/studio/queue.py`
- Test: `~/studio/tests/test_queue.py`

**Interfaces:**
- Consumes: SQLite on startup
- Produces:
  - `queued` rows re-enqueued FIFO by `created_at`
  - `running` rows (job **and** item) → `failed`, `last_error` `interrupted by restart`; best-effort folder delete; **do not** resume generate/upload
  - Second LLM job stays `queued` while first holds `llm_sem`

- [ ] **Step 1: Write the failing tests**

Insert a `running` job+item directly into SQLite, then `create_app()` / lifespan. GET item → `failed` / `interrupted by restart`.

Insert two `queued` jobs; after start, first becomes `running` or `succeeded`, second not `running` until first done (or stays queued while hold is on).

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_queue.py -q`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_queue.py -q`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat: recover studio queue on boot without resuming running jobs
```

---

### Task 7: Source pack

**Files:**
- Create: `~/studio/studio/pack.py`
- Test: `~/studio/tests/test_pack.py`
- Modify: fake Dochub tree/documents in `conftest.py`

**Interfaces:**
- Consumes: pins, `X-User-Id`, Dochub GET tree + documents
- Produces: `pack_sources(user_id, pins) -> PackResult(files: list[{label, text}], files_total, files_packed)`

Algorithm (spec §5.6) — implement exactly:
1. For each pin in order (max 5): GET tree `library`+`path`. File node kept only if `file.markdown_relpath` set. Dir: if structured wiki (`wiki` flag or child `wiki/index.md`) DFS **only** `wiki/`; else DFS all.
2. Drop if any segment of `path` or `markdown_relpath` is `studio`. Drop if pin library public and any segment `sfc`. Keep private `sfc`.
3. Dedupe `(library, markdown_relpath)`.
4. First **8** files.
5. GET each with `max_bytes=8192`. Skip failed/empty. Do **not** truncate to fill 64 KiB; skip empty body.
6. Zero files → raise pack error `No readable sources under the pinned folders.`
7. Prompt blocks:

```
[Source 1] private:notes/q3.md
<markdown>
```

- [ ] **Step 1: Write the failing tests**

- File with only `inbox_relpath` (PDF) is skipped
- 9 markdown files → only 8 packed
- Nested `notes/studio/x.md` dropped
- Public `sfc/...` dropped, private `sfc/a.md` kept
- Failed GET skipped, not inserted as error text
- Zero readable → error message exact

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_pack.py -q`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_pack.py -q`
Expected: PASS

- [ ] **Step 5: Commit**

```
feat: pack pin markdown with 8x8KiB budget
```

---

### Task 8: Real infographic worker, skill, replace-after-success

**Files:**
- Create: `~/studio/studio/html_validate.py`
- Modify: `~/studio/studio/worker_infographic.py`
- Copy skill from Next `src/lib/studio/skills/infographic/` into `~/studio/studio/skills/infographic/` (and into `$STUDIO_DATA` at boot)
- Test: `~/studio/tests/test_infographic.py`
- Create: `~/studio/README.md` (nginx snippet from spec §6.5, launchd, env, SHA log)

**Interfaces:**
- Consumes: pack, LLM Chat Completions, html validate
- Produces: stages `pack_sources → generate → validate → upload`

Validate (mirror `savePoster.ts`):
- non-empty
- HTMLISH regex (same as Next)
- no remote `src`/`href`/`url()` (`https:` or `//`)
- length ≤ 200_000
- fail if `finish_reason=length`, or `<html` without `</html>`, or body `< 200` chars → `truncated HTML` / `empty HTML`
- remote/HTMLISH: retry **once**; overflow/empty/truncated: **no** retry
- LLM context overflow → `last_error` `context overflow`

Replace (spec K20):
- `previousItemId` same user **and** chat
- always new `itemId`
- on new upload 202: one SQLite transaction new `succeeded` + previous `deleted_at`; then Dochub delete old folder
- if new job fails, previous stays listed

LLM client: OpenAI-compatible POST `{model, temperature: 0.3, max_tokens: 8192, messages:[{role:system, content: skill}, {role:user, content: title+instruction+pack+skeleton}]}`.

Tests mock httpx to the LLM URL.

- [ ] **Step 1: Write the failing tests**

- Mock LLM returns complete HTML with `</html>` → succeeded
- Mock LLM `finish_reason=length` → failed `truncated HTML`
- HTML `<img src="https://evil">` → failed after one retry
- `previousItemId` success hides previous in list
- `previousItemId` with failing LLM leaves previous `succeeded`

Skill file assertion: `poster_save` not in `studio/skills/infographic/SKILL.md`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_infographic.py -q`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Log structured JSON per job transition (spec §10). Do not log source markdown or HTML bodies.

README must include:

```nginx
location /studio/ {
    proxy_pass http://127.0.0.1:8788/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-User-Id $http_x_user_id;
    proxy_read_timeout 60s;
}
```

And: do not set Next `studio.enabled: true` until `GET http://192.168.1.56/studio/health` returns `{ok:true,service:"studio"}`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest -q`
Expected: PASS whole suite

- [ ] **Step 5: Commit**

```
feat: generate infographic HTML and replace-after-success
```
