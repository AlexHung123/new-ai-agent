---
name: infographic
description: Use when generating a Studio infographic from pinned Knowledge sources. Build one self-contained HTML page. Do not export PNG or PDF.
---

# Infographic (Studio)

Build a text-dense infographic as one self-contained HTML page so every label stays exact and editable.

## When to use

The user asked for an infographic, poster, one-pager, knowledge card, or visual explainer from pinned Knowledge sources.

## Workflow

1. Extract claims, numbers, names, and thresholds from the source pack. Copy them exactly. Mark inferences separately.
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

## HTML rules

- One file: inline CSS only. No remote fonts, no CDN, no Chart.js, no mermaid, no external images or scripts. The page CSP blocks them.
- Width 1080px with `max-width:100%`. Light surfaces, dark text. CSS variables for the palette (one accent plus green/red/amber).
- Put `@page{margin:0}` in print CSS and do not set `@page size`.
- Decision-branch connector columns at least 88px wide.
- Threshold markers: `left:<percent>%; transform:translateX(-50%)`; keep the label inside the bar.
- Keep a source footer. If none is given, write `Source: supplied brief`.
- Include a short "In short" summary.

Do not call any renderer, Chrome, or shell. Return the self-contained HTML document as the artifact.
