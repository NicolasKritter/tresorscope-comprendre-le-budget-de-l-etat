# DESIGN.md

Design rules for TrésorScope. Tokens live in `src/styles.css` (`@theme`); change them there, not per template.

## Direction

- **Product:** an interactive cockpit for citizens to read France's State budget and test how changes move the deficit.
- **Character:** exact, sober, civic. Crisp light editorial fintech: white surfaces, hairline dividers, headings in slate-900 (never accent blue), one big mono figure per card.
- **World:** a printed budget document, ink on paper. The surfaces stay graphite.
- **Moments:** the waterfall and donut charts, and the deficit figure.
- **Signature:** figures set in mono, like a ledger total.

## Tokens

### Type
- Interface: Geist. Figures, codes, years and meta: Geist Mono (`font-mono tabular-nums`).
- Weights: 400 body, 500 labels and nav, 600 for rare emphasis (`font-bold` is mapped to 600). Never 700 or above.
- Sentence case everywhere. No `uppercase`, no wide tracking, no italics for emphasis.
- Minimum text size is 12px (`text-xs`). Letter spacing is near zero.
- One number format per screen, via `shared/ui/formatters.ts`.

### Color
- Neutrals: the graphite ramp, remapped onto `slate-*`. The page is `slate-200`, cards are white, inner wells are `slate-50`.
- Text roles: primary `slate-900`, secondary `slate-600`, muted `slate-500`.
- Accent: one accent, the French blue (`blue-*`, mainly 700 = `#000091`). Use it for the selection, the primary link and one key figure.
- Semantic: one red (`red-600`, `#DC2626`, tint `red-50`) for a negative balance or an error. A positive balance or a good change is neutral (dark text or the bar color), never green. Emerald stays only for success feedback such as correct quiz answers and valid imports.
- Charts: see the Charts section.
- Flow colors (teal for Recettes, blue for Dépenses, graphite for Doublons) and amber for warnings appear in charts, flow cards and alerts only, not in the rest of the chrome. See the flow colors below.
- No gradients, glows, colored shadows or color washes.

### Color rules for the cockpit
Color is quiet by default. Each rule says what a color means, so a colored element always carries information.

1. **Ink first.** Text, figures and labels are graphite: `slate-900` for the main figure and headings, `slate-600` for body, `slate-500` for meta. A figure is not blue because it is important; its size and mono type already say so.
2. **Blue means "you chose this" or "go here".** `blue-700` is for the selected year, filter or row, the primary link and at most one key figure per card. Never for headings, labels or every total. `blue-400` is for chart marks only, not for text.
3. **Red means loss.** `red-600` text for a deficit or error, `red-50` as its only tint. A surplus or an improvement stays in ink, never green.
4. **Selection is a tint, not a color change.** A selected row uses `blue-50` (at most `/50`) as its background and keeps its text in ink. Hover uses `slate-50`.
5. **Wells are neutral.** Inner panels are `slate-50`, or `slate-100` when nested one level deeper. A panel is never tinted to mark its topic, with one exception: the flow cards (Recettes, Dépenses, Doublons) below.
6. **Warnings are text, not blocks.** Missing data (for example PIB not set) is `amber-700` text on the surface it sits on. A full `amber-50` well is reserved for a blocking state such as an empty required input.
7. **Series colors stay in charts.** A donut or stacked segment color is used only when a legend ties it to the segment. Teal means Recettes and nothing else, so social protection is never teal. In chrome, such as a pill or a link, a topic is shown with a `slate` tone or a mono code.
8. **One tint per element.** Do not combine a colored background, a colored text and a colored border. Pick one, and keep the other two neutral.
9. **Contrast floor.** Text on a white or `slate-50` surface is `slate-600` or darker (4.5:1). `slate-400` and `slate-500` are for meta of 12px and up only, and never for a figure.
10. **State by opacity, not by new hues.** Disabled is `opacity-50`; a secondary or comparison value is `slate-500`; a deduction on a bar is `slate-300`.

#### Flow colors: Recettes, Dépenses, Doublons
Three flows, three tones of the same family, so they read as one system next to the red deficit. The color is carried by a bar, a segment or a whole card background. The label and the figure stay in ink.

| Flow | Color | Why |
|---|---|---|
| Recettes | `teal-600` | Money in. Teal stays clear of the blue used for Dépenses and for selection. |
| Dépenses | `blue-400` (`#0055A4`) | Money out. This is already the default chart bar color. A second Dépenses series, such as social protection, is `blue-300`. |
| Doublons | `slate-300` (`#D4D4D8`) | A deduction. It is a pale graphite because it is removed from the total, and it never competes with a real flow. |
| Déficit | `red-600` | Unchanged. The only warm color. |

- Recettes and Dépenses side by side (waterfall, consolidated bar): teal against blue, two hues with different lightness.
- Doublons is always the lightest mark of the set. When it sits on a bar, add a `-` sign on its figure, since pale color alone is not enough.
- The selected item inside a flow switches to `blue-700`, as in the rest of the app.
- On a card, the flow shows as a tinted background on the whole card: Recettes `teal-50`, Dépenses `blue-50`, Doublons `slate-100`. Text stays in ink. No dots, pills or tinted labels.

### Charts
- Bars use one color, `blue-400` (`#0055A4`, the lighter French blue). Exception: a bar that shows Recettes is `teal-600`, so it matches the Recettes cards. The one bar that matters, such as the selected one, is `blue-700` (`#000091`). A deduction (Doublons, PSR) is a pale graphite (`slate-300`, `#D4D4D8`). A negative value is red.
- Color on a bar must carry data. Do not color each bar by item, and do not add a colored swatch to a row when no chart shows that color.
- Donuts and stacked bars may use distinct segment colors, because the color links a segment to its legend. Add a legend whenever you do.
- Grid lines are dashed hairlines with muted mono labels. A chart's total or deficit figure is set in mono.

### Radius
| Role | Class | Value |
|---|---|---|
| Card, panel, modal | `rounded-xl` | 8px |
| Control: button, input, tab group | `rounded-lg` | 6px |
| Item inside a control | `rounded-md` | 4px |
| Tag, progress and share bar | `rounded-xs` | 2px |

An inner radius is the outer radius minus the padding. `rounded-full` is for status dots only.

### Spacing
- 4px grid. Cards use `p-5`, filter bars `p-4`, page gutters 16 / 24 / 32, vertical rhythm `space-y-6` between sections.
- Equal things share equal sizes. Space inside a group is smaller than space between groups.

### Borders and depth
- No border on a surface whose background already differs from its parent, such as a white card on the page.
- Hairlines (`--color-hairline`, set as the default border color) are for dividers only: `border-t` and `border-b` between rows or sections on the same surface.
- Cards and panels use `shadow-lg` over a `slate-200` page so they stand out without borders. Nested wells and rows stay flat.
- The sticky top bar floats above the cards with `shadow-md`: a softer, tighter shadow suits a full-width edge-attached layer, and it still reads as higher than the page without a border.

### Icons
- Material Icons, 18px by default (set in the base layer), in the text color of their role. Icons never carry their own colors, except the red and green semantic ones.
- Keep an icon only when it adds meaning. Use a dot for categories that need color.
- Never resize a `mat-icon` with `text-[Npx]!` / `leading-none!` overrides: Material fixes the icon box, so a smaller glyph ends up off-centre. Use the 18px default, or change the size in the base layer of `src/styles.css` (width, height, font-size and line-height together).

### Motion
- Transition color, background, opacity and transform only, 120 to 180ms, with `--ease-out-soft`.
- No looping animation except the loading skeleton. No hover scaling on cards.

## Copy
- French, plain and specific. No exclamation marks, no hype words, no emoji or decorative glyphs.
- Short labels, and no trailing period on labels, headings or buttons.
- A change says what it compares to.

## Structure

The app shell is a top bar plus one centered column (`max-w-[1440px]`). The top bar's `routerLink` links switch between four lazy-loaded routes rendered in `<router-outlet>`.

| View | Content |
|---|---|
| Cockpit | filter bar, 4 KPI cards, consolidated budget, balance and receipts charts, expense ranking, multi-year comparison |
| Explorer | search, then expense, receipt and social-protection trees with donuts |
| Challenges | rank and badges, quiz, budget simulator |
| Sources | dataset list and CSV import |

Each page is one card stack, and a card is a white `rounded-xl` surface with `p-5`. A page has one main chart that is clearly the largest block, and anything else is a list or a table.

Code layout follows `CLAUDE.md`: components use external `templateUrl` files, and cockpit children are attribute selectors on an existing element.

## Checklist for a new screen
- [ ] Only theme tokens, with no one-off hex values or `[13px]` spacing.
- [ ] No border on a card or a well.
- [ ] Labels in sentence case, with weights of 600 or less.
- [ ] Colors used only for a series or a meaning, and bars use `blue-400` (`teal-600` for Recettes, `blue-400` for Dépenses, `slate-300` for Doublons), with no per-item rainbow.
- [ ] Figures in mono with `tabular-nums`.
- [ ] A focus-visible outline on every interactive element.
