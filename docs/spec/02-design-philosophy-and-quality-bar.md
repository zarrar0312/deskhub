---
file: 02-design-philosophy-and-quality-bar.md
purpose: Encodes the owner's taste as rules, lists anti-patterns, and defines the pixel QA protocol.
depends_on: [00, 03, 04, 05]
last_updated: 2026-12-29
---

# 02. Design Philosophy and Quality Bar

## 1. Objective
Make every surface feel like a product from a top-tier design team: Linear, Vercel, OpenAI Codex, Docker Desktop, Gmail, Apple. Professional precision is the source of premium feel.

## 2. Owner principles [LOCKED]
P1. Clean and minimal. Minimal means deciding what matters and removing the rest, not removing features.
P2. Premium comes from professionalism, not decoration.
P3. Atom-level detail: font size, font color, exact width, exact height, exact center placement. The owner will find a one-pixel error.
P4. No over-designing, no over-creating, no cheap-looking design, no "vibe-coded" look.
P5. Techish but not GitHub-raw: refined, calm, confident.
P6. One component at a time, designed as if it were the only component in the product.

## 3. Rules that follow from the principles [PROPOSED unless marked]
R1. Every value comes from a token. A raw value in component CSS is a defect.
R2. One typeface (Inter), one icon set (Phosphor), one accent (#3B9EFF [LOCKED]).
R3. Depth comes from 1px borders and surface steps, not heavy shadows. No decorative gradients.
R4. Every interactive element has all of: default, hover, pressed, focus-visible, disabled (where applicable).
R5. Color means something: accent = interactive or active; red = unread or destructive; everything else is neutral.
R6. Motion is short, purposeful, and never blocks input (file 07).
R7. Copy is short and plain. No exclamation marks in UI labels. Sentence case.
R8. Alignment: optical centers must equal geometric centers to the pixel. Icons sit on whole pixels.
R9. Consistency beats novelty: the same pattern solves the same problem everywhere.

## 4. Anti-patterns (each is a defect if found)
- Gradient backgrounds on banners or cards (the current hero banner has one).
- Soft, large, low-opacity "floating card" shadows used for decoration.
- Mixed icon styles (brand marks beside outline glyphs inside the same row).
- Cards in one grid with different heights or misaligned status rows.
- Text sizes or weights outside the scale (04). Bold 700.
- Duplicate content on one screen (for example the same platforms in two rows).
- Controls competing for hierarchy on one line.
- Any element that shifts neighbors when it changes state (layout shift).
- Placeholder or lorem text, emoji as icons, random avatar colors.

## 5. Pixel QA protocol (run before every report)
1. Run the app at 100%, 125%, and 150% Windows display scaling (the owner's laptop is a Windows laptop; fractional scaling is where blurry 1px lines appear).
2. For each element, read computed styles from DevTools or Playwright: width, height, padding, margin, gap, border, radius, font-size, font-weight, line-height, color, background.
3. Compare each value to the spec row. Quote both numbers in the report.
4. Check centers: for icon buttons, `iconBox.center == buttonBox.center` within 0px at 100%, and within 0.5px at fractional scales.
5. Check light and dark.
6. Check hover, pressed, focus-visible, disabled, and loading states.
7. Check long text, empty data, many items.
8. Take a screenshot per theme per state and save to `docs/qa/<task>/` (create only after approval).

## 6. Reference URLs (verify before citing)
- Vercel Web Interface Guidelines: https://vercel.com/design/guidelines
- Vercel Geist design system intro: https://vercel.com/geist/introduction
- Linear: https://linear.app (visual reference only)
- Apple Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines/
- Docker Desktop: https://www.docker.com/products/docker-desktop/ (visual reference only)

## 7. Acceptance criteria
- Zero raw hex, raw font-size, or off-scale spacing values in new or edited component CSS (command in 17 section 4).
- Every in-scope component passes the pixel QA protocol in all matrix cells.
- No anti-pattern from section 4 is introduced.

## 8. Boundaries
Always: measure, quote numbers, use tokens.
Ask first: any visual idea not in these files (new gradient, shadow, illustration, animation).
Never: copy a product's brand assets, logos, or proprietary icons; "improve" a locked value; add decoration.

## 9. Out of scope
Brand identity, logo, marketing visuals.
