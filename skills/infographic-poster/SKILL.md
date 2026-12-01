---
name: infographic-poster
description: Use when the user explicitly asks for an infographic, poster, one-pager, knowledge card, or visual explainer built from supplied text. Do not use for slide decks, dashboards, or ordinary prose answers.
---

# Infographic poster (HTML)

Build a text-dense infographic as one self-contained HTML page so every label stays exact and editable. The host displays that page in chat. Do not export PNG or PDF.

## When to use

The user asked for an infographic, poster, one-pager, knowledge card, or visual explainer from supplied text.

Do not load this skill for an ordinary question or a prose answer.

## Workflow

1. Extract claims, numbers, names, and thresholds from the brief. Copy them exactly. Mark inferences separately.
2. Pick a visual form per block (do not force one layout on every block):
   - Sequence / cause and effect → numbered horizontal steps with arrows
   - Hierarchy → nested containers
   - Cycle / staged process → HTML stepper, never a ring
   - Ordered scale with a threshold → gradient bar with a labelled marker
   - Repeated cases → table plus status pills
   - Binary condition → decision branch with TRUE/FALSE labels
   - Definition + old/new contrast → text card plus two-row contrast pair
   - Final recap → bordered "In short" paragraph
3. Write one complete HTML document. Start from the skeleton returned with this skill (copy it, replace every `REPLACE:` string, delete unused blocks).
4. Call `poster_save` with the full HTML string. Do not hand the user raw HTML in the chat reply.
5. If the tool returns an error, fix the HTML and call `poster_save` again (at most twice).
6. Reply in 2–3 sentences. State which lines came from the source and which were inferred. End with a markdown link whose target is the `href` from the tool result.

## HTML rules

- One file: inline CSS only. No remote fonts, no CDN, no Chart.js, no mermaid, no external images or scripts. The page CSP blocks them.
- Width 1080px with `max-width:100%`. Light surfaces, dark text. CSS variables for the palette (one accent plus green/red/amber).
- Put `@page{margin:0}` in print CSS and do not set `@page size`.
- Decision-branch connector columns at least 88px wide.
- Threshold markers: `left:<percent>%; transform:translateX(-50%)`; keep the label inside the bar.
- Keep a source footer. If none is given, write `Source: supplied brief`.
- Include a short "In short" summary.

Do not call any renderer, Chrome, or shell. `poster_save` is the only output tool.
