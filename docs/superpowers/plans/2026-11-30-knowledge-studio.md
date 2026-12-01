# Knowledge Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> This file is the **sequencer**. Bite-sized TDD tasks live in the two subsystem plans. Do not implement from this file alone.

**Goal:** Ship Phase 1 Knowledge Studio: a Mac HTTP job process that generates infographic HTML from pinned Knowledge sources, and a Next.js JWT proxy plus Studio tab that creates, lists, previews, and deletes those artifacts.

**Architecture:** Studio is an independent FastAPI process on the Mac (`~/studio`, sibling to Dochub, bind `127.0.0.1:8788`, nginx `/studio/`). Next.js (`/itms/ai/api/studio/*`) authenticates JWT, sets `x-user-id`, strips `Authorization`, and forwards `X-User-Id`. Artifacts land in the caller's private Dochub tree at `studio/{itemId}/`. The primary UX is a `kind: 'studio'` tab in `WritingPreviewPanel`, not eight chat tools and not MCP.

**Tech Stack:** Next.js 15 (basePath `/itms/ai`), Vitest, existing `dochubClient` patterns; Mac Python 3.12 + FastAPI + uvicorn + aiosqlite + pytest.

**Spec:** `docs/superpowers/specs/2026-11-30-knowledge-studio-design.md`

## Subsystem plans

| Plan | Repo | What it ships alone |
|------|------|---------------------|
| [`2026-11-30-knowledge-studio-next.md`](./2026-11-30-knowledge-studio-next.md) | `D:\Projects\new-ai-agent` | Flag-off proxy, reserved `studio/` isolation, Studio tab. Tests must not need a live Mac. |
| [`2026-11-30-knowledge-studio-mac.md`](./2026-11-30-knowledge-studio-mac.md) | Mac checkout `~/studio` (K26) | FastAPI job API, SQLite, stub then real infographic worker, Dochub upload. Tests use a fake Dochub. |

## Sequence

Next Tasks 1–8 (config, client, routes, isolation) and Mac Tasks 1–6 (health, jobs, stub upload) are **independent** and can run in parallel.

```
Mac T1–T6 (stub HTML in Dochub)     Next T1–T8 (flag off, 503, isolation)
              \                       /
               nginx /studio/ + enabled=true (ops, not a code PR)
              /                       \
Mac T7–T8 (pack + real LLM)     Next T9 (Studio tab UI)
                                        Next T10 (optional chat tool)
```

Do **not** set `studio.enabled: true` until `GET http://192.168.1.56/studio/health` returns `{ok:true,service:"studio"}`.

## Global Constraints

Copied from the spec. Every task in both subsystem plans inherits these.

- Browser never fetches Studio (`:8788` or nginx `/studio`) or Dochub; only `/itms/ai/api/studio/*` and existing `/itms/ai/api/knowledge/*` with Bearer JWT.
- Studio and Dochub see `X-User-Id` (JWT user id string, e.g. `"1"`). Ignore client-supplied `user_id` / `X-User-Id`.
- `matcher` miss on `/api/studio/:path*` = `x-user-id` spoof. Both `PROTECTED_ROUTES` and `matcher` must include `/api/studio`.
- Phase 1 type is `infographic` only. Other `STUDIO_TYPES` values → 400 `unsupported_type`.
- Artifacts always `library=private` at `studio/{itemId}/`. Public pins are sources only.
- `studio` is a reserved private root: hide on read **and** reject user create/upload/delete (path and id).
- Omit `dochub_file_id` from browser JSON. Preview only `GET /api/studio/items/:id/content`.
- `poster_save` stays on `writing-agent-template` until a follow-up after Studio infographic is proven.
- `studio.enabled` default **false**. Empty `baseUrl` or flag off → 503 `{ message: "Studio is unavailable." }`.
- nginx `/studio/` is required before enabling. No `http://192.168.1.56:8788` hatch.
- Mac source is `~/studio`, not `services/studio` inside this Next repo (K26).
- No MCP, no eight `generate_*` tools, no Playwright, no Share restore, no new iTMS permission, no Drizzle migration.
- Tests: Next `npx vitest run <file>`; Mac `pytest`. On Windows PowerShell, commit messages UTF-8 **without BOM**:

```powershell
$msg = Join-Path $env:TEMP "commit-msg.txt"
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($msg, "feat: short subject`n", $utf8)
git add <files>
git commit -F $msg
Remove-Item $msg
```

## Review Focus

Failure modes the spec implies. Each is pinned to a task in a subsystem plan.

1. `DELETE /api/knowledge/files/{id}` for a Studio file id after the tree hides `studio/` still returns 400 `reserved` (must not fail open). Next Task 8.
2. Client sends `x-user-id: 1` without JWT on `/api/studio/items/x/content`: 401, Studio origin not called. Next Task 4.
3. `create_studio_artifact` execute does not `fetch('/api/studio/jobs')` (no Bearer in tool). Next Task 10.
4. Switching the preview tab from Studio to a FILES file while a job is `running` does not freeze status (poll lives on `RightPanelProvider`). Next Task 9.
5. Mac process restart: `running` jobs become `failed` `interrupted by restart`; they do not resume a half-upload. Mac Task 6.

## What Phase 1 does **not** ship

mind_map / quiz UI, slides, audio/video, notifications, SSE, Postgres job tables, rebuilding SQLite from Dochub, retiring `poster_save`.
