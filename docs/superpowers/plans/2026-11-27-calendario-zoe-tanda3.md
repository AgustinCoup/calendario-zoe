# Calendario Zoe — Tanda 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Free-minute durations with an end-time field and a scroll-free form; hover and post-it polish; two new colour themes (dark, light blue) and a font picker; week views that never scroll, with load-weighted rows and columns, always-on elastic hours, a Fixed/Fit hour range and per-view drag precision; and fluid animations across the page.

**Architecture:** Incremental phases on the existing engine (React 19 + Vite + TS, localStorage, dnd-kit, `motion`). Data first (minutes), then polish, then theme tokens (so the new week view is born on tokens), fonts, the elastic week engine (pure `scale`/`unscale` functions per week row), and animations last (they animate the final sizes and positions). Every task leaves the app usable with all tests green.

**Execution order:** 29 → 43 in numeric order.

**Tech Stack:** unchanged (React, Vite, TypeScript, zod v4, date-fns, `motion`, `@dnd-kit/core`, Vitest, Testing Library, Playwright) + `@fontsource/literata`, `@fontsource/atkinson-hyperlegible` (Task 36, the only new dependencies).

**Spec:** `docs/superpowers/specs/2026-11-27-tanda3-design.md` (binding; §3 minutes/form, §4 polish, §5 themes, §6 weeks, §7 fonts, §8 data/prefs, §9 animations). Earlier specs still binding where not replaced: `2026-11-25-tanda2-design.md`, `2026-11-24-calendario-design.md`. Previous plan (done): `docs/superpowers/plans/2026-11-25-calendario-zoe-tanda2.md`.

## Global Constraints
- Spanish UI copy with tildes; identifiers in English. Commits `<type>: <desc>` ending with the `Co-Authored-By:` line of the model doing the work (this session: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`). Git has no identity configured in this repo: commit as the author of the previous commits, `git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit …`. Never commit `.superpowers/`, `ideasynotas.md` or Playwright output; never `--no-verify`.
- Run vitest from the uppercase-drive cwd `C:/Users/AGUSTIN/Proyectos/calendario-zoe` (a lowercase `c:/` cwd produces ~280 bogus failures).
- Durations: integer minutes, `DURATION_MIN_MIN = 5` ≤ `durationMin` ≤ 1440, `start + durationMin ≤ 1440`; items document stays `version: 2` (schema only loosened, no migration).
- Drag precision per view, fixed (spec §6.6): 1 semana 5 min, 2 semanas 15 min, 3 semanas 60 min; Shift+↑/↓ = 60 min; snapping on the absolute clock grid.
- No scroll anywhere in a week cell (timeline, all-day strip) in 1, 2 and 3 weeks; no vertical or horizontal scroll in the item form.
- WCAG AA (4.5:1 text; focus rings ≥ 3:1) in ALL three themes for every combination, tests parse real tokens per theme; one Tab stop per grid (roving) and per folder strip; every new animation honours `prefersReducedMotion()` (`src/prefs/motion.ts`) and the in-app switch — off means instant.
- Data safety: never overwrite corrupt data; unknown fields preserved; `prefs` keys validated with zod with a default on absence/error, never throwing. Theme and font never change stored item/folder/annotation data.
- Coverage ≥ 80 % global, e2e deterministic (fixed clock, 1 worker; no stale `vite preview` on 4173), files < ~300 lines, named constants, immutability, no `console`, no `innerHTML`.
- The code may have drifted from names in this plan: read the real code and record any difference in the task report instead of assuming.

## Review Focus
1. Edge times: a start in 23:55–23:59 (no room for 5 min), a start without end (assumed 60 min) after 23:00, end "00:00" meaning 24:00, off-grid stored values (10:07, 37 min) that must not change by opening, clicking or a cancelled drag. → tests in Tasks 29, 30, 37.
2. The tightest form: small viewport + every error shown + note at its limit + the widest font (Atkinson) must still show no scroll in either axis. → Tasks 30, 36.
3. A crowded week at 3 weeks on the small viewport: 30 overlapping tasks in one hour of one day plus 8 all-day tasks must not overflow the cell or create a scrollbar; titles ellipsise; the DST-change Sunday has no 23/25-hour artefacts. → Tasks 38, 39.
4. Fit range extremes: no timed task in the visible weeks (falls back to the Fixed preset), a single 5-minute task (6-hour window), tasks at 00:00 and 23:55 (whole day), a task outside the Fixed preset. → Task 37.
5. Theme or font changed while a popover, form, day panel, drag or annotate mode is active, and free folder colours at the extremes (`#ffffff`, `#000000`, `#ffff00`) in the dark theme keep AA. → Tasks 34, 35.

---

### Task 29: Durations in free minutes (data and domain)

**Files:**
- Modify: `src/domain/duration.ts`, `src/storage/itemStorage.ts:44`, `src/state/itemsReducer.ts` (`schedule`), `src/ui/weeks/useResizeBlock.ts`, `src/dnd/timeDrop.ts`
- Test: `src/domain/duration.test.ts`, `src/storage/itemStorage.v2schema.test.ts`, `src/state/itemsReducer.schedule.test.ts`, `src/ui/weeks/useResizeBlock.test.tsx`

**Interfaces:**
- Produces: `DURATION_MIN_MIN = 5`; `clampDuration(startMin: number, durationMin: number): number` now = `max(5, min(round(durationMin), 1440 − startMin))` (no 15-min rounding; a start with < 5 min left still gets 5, callers move such a start back); `latestStartMin = 1435` (23:55). `DURATION_STEP_MIN = 15` survives only as the TEMPORARY drag/resize step (Task 37 replaces it with per-view steps): `useResizeBlock` and `resolveTimeDrop`/`stepCursor` round to it themselves before clamping, so week behaviour is unchanged in this task.
- Schema: `durationMin: z.number().int().min(5).max(1440).optional()`.

- [ ] **Step 1: Write failing tests** — `clampDuration(600, 37) === 37`, `clampDuration(1430, 60) === 10`, `clampDuration(1438, 5) === 5`, `clampDuration(600, 2) === 5`; schema accepts `durationMin: 37` and `5`, rejects `4`, `1441`, `12.5` (a document with them reads as corrupt, exactly as invalid values do today); a v2 document with only 15-min multiples loads unchanged; `scheduleItem` with `start: '23:58'` moves the start to `23:55`; resize by keyboard/pointer still steps 15 min (unchanged behaviour); a stored `start: '10:07', durationMin: 37` survives load → save byte-equal.
- [ ] **Step 2: Run** `npx vitest run src/domain src/storage src/state src/ui/weeks` → FAIL.
- [ ] **Step 3: Implement** the constants, `clampDuration`, schema and reducer change; move the 15-min rounding into the resize hook and time-drop helpers.
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc -b`, `npm run build`, `npx playwright test` → PASS.
- [ ] **Step 5: Commit** `feat: store task durations in free minutes (at least 5)`.

### Task 30: Item form with an end time and no scroll

**Files:**
- Modify: `src/ui/ItemForm.tsx`, `src/styles/base.css` (`.item-form`, `.form-row`)
- Create: `src/ui/endTime.ts` (pure helpers, keeps the form < 300 lines)
- Test: `src/ui/endTime.test.ts`, `src/ui/ItemForm.test.tsx`, `e2e/form-fit.spec.ts` (new)

**Interfaces:**
- Consumes: Task 29 (`DURATION_MIN_MIN`, `toMinutes`, `formatMinutes`).
- Produces (`src/ui/endTime.ts`): `endFieldOf(start: string, durationMin: number): string` (`'HH:MM'`, 24:00 → `'00:00'`); `durationFromEnd(start: string, end: string): number | null` (`'00:00'` = 1440; null when end ≤ start otherwise); `shiftEnd(oldStart: string, newStart: string, end: string): string` (keeps the duration, capped at 24:00 → `'00:00'`); `endError(start: string, end: string): string | null` with the exact copy: no start → `'La hora de fin necesita una hora de inicio.'` (shown on the start field), end ≤ start → `'La hora de fin debe ser posterior al inicio.'`, under 5 min → `'La tarea dura al menos 5 minutos.'`.
- Form fields in order: Título, Nota, Carpeta, Fecha (own row), then one `.form-row` with "Hora de inicio" and "Hora de fin" (`type="time"`), errors, buttons. Empty end + start ⇒ submit without `durationMin` (60 assumed, as today). Hint under the end field: `'00:00 = medianoche'`.

- [ ] **Step 1: Write failing tests** — helpers: `endFieldOf('23:00', 60) === '00:00'`, `durationFromEnd('10:07', '10:44') === 37`, `durationFromEnd('22:00', '00:00') === 120`, `durationFromEnd('10:00', '09:00') === null`, `shiftEnd('10:00', '11:30', '11:00') === '12:30'`, `shiftEnd('10:00', '23:30', '11:00') === '00:00'`; form: editing a task `{start:'10:07', durationMin:37}` shows end `10:44`; changing the start with an end set moves the end; each error keeps the form open and focuses the first invalid field (start for "necesita inicio"); start `23:58` + end `00:00` → "al menos 5 minutos"; no "Duración (min)" label remains. e2e `form-fit.spec.ts` at 1280×720 and at the small viewport of `small-viewport.spec.ts`, with the note at its limit and every error visible: `scrollHeight ≤ clientHeight` and `scrollWidth ≤ clientWidth` on `.item-form` and on every control's row; nothing of the form outside the viewport.
- [ ] **Step 2: Run** `npx vitest run src/ui/endTime.test.ts src/ui/ItemForm.test.tsx` and `npx playwright test e2e/form-fit.spec.ts` → FAIL.
- [ ] **Step 3: Implement** the helpers and form; CSS: remove `overflow-y: auto` from `.item-form`, `min-width: 0; max-width: 100%` on controls and `.form-row > div`, `max-height: calc(100vh - 16px)` with the textarea as the only shrinking element (`flex: 1 1 auto; min-height` = 2 lines).
- [ ] **Step 4: Run** vitest, `tsc -b`, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: pick an end time in the task form, which never scrolls`.

### Task 31: Hovered tasks stay inside their container

**Files:**
- Modify: `src/styles/base.css:184-196` (`.task`), `src/styles/day.css` (`.day-item`), `src/styles/weeks.css` (all-day strip), `src/styles/tray.css` (chips, if they shift)
- Test: `src/ui/TaskBlock.test.tsx` (CSS rule via `readStyle`), `e2e/hover-fit.spec.ts` (new)

**Interfaces:** Produces a named token `--hover-shift: 2px` in `theme.css`, used by the hover `translateX(var(--hover-shift))` and by the reserved right margin (`width: calc(100% - var(--hover-shift))`) everywhere the shift applies. Timed week blocks keep `transform: none`.

- [ ] **Step 1: Write failing tests** — CSS test: every rule with a hover `translateX` uses `--hover-shift` and its element reserves it; e2e: hover a task in a month cell, in the day panel, in a week all-day strip → its bounding box right edge ≤ its container's right edge − border.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest + Playwright → PASS.
- [ ] **Step 5: Commit** `fix: keep a hovered task inside its cell`.

### Task 32: Post-its can be moved outside annotate mode

**Files:**
- Modify: `src/annotations/PostItNote.tsx` (frame handlers), `src/annotations/AnnotationLayer.tsx`, `src/annotations/usePostItGesture.ts` (a `moveOnly` option), `src/styles/postits.css`
- Test: `src/annotations/PostItNote.modes.test.tsx`, `src/annotations/usePostItGesture.test.tsx`, `src/annotations/useAnnotations.test.tsx`, `e2e/annotate-postit.spec.ts`

**Interfaces:**
- Produces: `PostItNote` prop `movable: boolean` (true in the month view outside annotate mode; `editable` keeps its meaning); `usePostItGesture({ …, moveOnly?: boolean })` — `moveOnly` ignores the resize corner and the text (every press is a move candidate), never calls `onPress`. A read-only move dispatches the same `updatePostIt` action, so it lands in that month's undo history (undo/redo stay annotate-only). The week view's read-only layer passes `movable={false}`.
- Replaces tanda-2 §12c only for moving: no text edit, resize, recolour, delete, Tab stop or keyboard outside annotate mode; a click without movement still does nothing and opens nothing; the wheel still passes to the calendar.

- [ ] **Step 1: Write failing tests** — outside annotate: press + 5 px move + release → `updatePostIt` once with the new x/y; press + 3 px → no dispatch and no `click` reaches the day cell below; no resize corner/handle/buttons rendered; keys (arrows, `Supr`, `[`/`]`) inert; the move does not start a dnd-kit task drag; cursor rule `grab` in `postits.css`; entering annotate mode then Ctrl+Z restores the position. e2e: move a post-it outside annotate mode, reload, it stays moved; in a week view it cannot be moved.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: move post-its outside annotate mode`.

### Task 33: Theme tokens and a theme model (no visual change)

**Files:**
- Create: `src/theme/themes.ts`, `src/theme/ThemeContext.tsx`
- Modify: `src/styles/theme.css` and every CSS file with literal colours (`base.css`, `day.css`, `tray.css`, `annotations.css`, `postits.css`, `focus.css`, `burn.css`, `weeks.css`, `folders.css`), `src/ui/heatColors.ts`, `src/ui/contrast.ts`, `src/domain/colorMix.ts` (`PARCHMENT` re-exported from the theme), `src/ui/folderColors.ts`, `src/ui/DayCell.tsx` (`baseColors`), `src/ui/weeks/WeekDayCell.tsx`, `src/ui/FolderDialog.tsx`, `src/ui/FolderStrip.tsx`, `src/ui/App.tsx` (provider), `src/test-utils/tokens.ts`
- Test: `src/theme/themes.test.ts`, `src/styles/noLiteralColors.test.ts` (new), existing `heatColors.test.ts`, `contrast.test.ts`, `folderColors.test.ts`

**Interfaces:**
- Produces: `type ThemeName = 'forest' | 'dark' | 'blue'`; `interface ThemeColors { parch: string; empty: string; dimTarget: string; inkText: string; creamText: string; general: string; palette: Readonly<Record<string, string>> }` (`palette` maps each `FOLDER_PALETTE` hex to its themed hex; forest = identity); `THEMES: Readonly<Record<ThemeName, ThemeColors>>` (only `forest` filled in this task, `dark`/`blue` = copies of forest until Task 34); `DEFAULT_THEME: ThemeName = 'forest'`; `themedFolderColor(color: string, theme: ThemeColors): string` (palette and `GENERAL_FOLDER.color` → variant; any other hex unchanged); `ThemeContext`, `useThemeColors(): ThemeColors`.
- Every colour function takes the theme as its last parameter defaulting to `THEMES.forest`: `cellColors(tone, body, proximity, theme)`, `tintColor(…, theme)`, `dimColors(background, theme)`, `textColorOn(background, theme)`, `folderColorOf(item, folders, theme)`, `folderSurface(…, theme)`, `taskStyle(…, theme)`, `baseColors(…, theme)`. Components read `useThemeColors()`.
- Test helper: `tokensFor(theme: ThemeName): Record<string, string>` = `:root` tokens overlaid with `:root[data-theme="<name>"]`; `tokens` stays the forest set.

- [ ] **Step 1: Write failing tests** — no `#rgb`/`#rrggbb` literal in any CSS file except `theme.css` (comments ignored); `THEMES.forest` values equal the forest tokens (`--parch`, `--empty`, `--forest-hi` for `dimTarget`, ink/cream, General colour); `themedFolderColor` identity on forest and pass-through for a free colour; every existing AA and colour test still passes unchanged (snapshot of `cellColors` over the old sweep equal before/after).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (pure refactor: the app must look pixel-identical; run the existing e2e screenshots if any). **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `refactor: route every colour through theme tokens`.

### Task 34: Dark and light-blue themes with per-theme palettes and AA

**Files:**
- Modify: `src/styles/theme.css` (`:root[data-theme="dark"]`, `:root[data-theme="blue"]` blocks: every token incl. post-it fills, brush colours, focus, scrim, panel, forest backdrop), `src/theme/themes.ts`
- Test: `src/theme/themeAA.test.ts` (new), `src/theme/themes.test.ts`

**Interfaces:**
- Consumes: Task 33. Produces: filled `THEMES.dark` (warm charcoal cells, near-black green backdrop, cream text) and `THEMES.blue` (pale greyish-blue cells, slate-blue backdrop, dark blue ink text), each with a 12-colour palette variant keeping the same accessible names (`FOLDER_COLOR_NAMES`) and perceived hue (OKLab hue within ±15° of the forest colour) and a General variant. Exact values are the builder's, verified by the tests below.

- [ ] **Step 1: Write failing tests** — for each theme (read with `tokensFor`): CSS tokens equal `THEMES[name]` values; AA sweep of `cellColors` over body ∈ {0, .25, .45, .7, 1} × proximity ∈ {0, .35, .75, 1} × the theme palette + General + free colours `#ffffff`, `#000000`, `#ffff00`, `#808080` (text vs base and vs lightened stop ≥ 4.5); `dimColors` of every result ≥ 4.5; task surfaces (`folderSurface`) ≥ 4.5; panel text, `--ink-soft`, `.form-error` colour, buttons (`--on-hi`/`--on-ok` on their fills), top bar, tray, post-it text on each post-it fill ≥ 4.5; focus ring colour vs adjacent surfaces ≥ 3; brush colours vs the theme's `--parch` ≥ 3; burn ghost char and ember colours (`burn.css` tokens) vs `--parch` ≥ 3; "hoy" border/glow vs the cell ≥ 3; palette hue check.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the values (iterate until the sweep passes; never weaken a threshold). **Step 4: Run** vitest → PASS.
- [ ] **Step 5: Commit** `feat: add dark and light-blue themes with AA-verified palettes`.

### Task 35: Appearance panel (theme) and preferences

**Files:**
- Create: `src/prefs/appearancePref.ts`, `src/ui/AppearancePanel.tsx`, `src/styles/appearance.css`
- Modify: `src/ui/TopBar.tsx`, `src/ui/App.tsx`, `src/main.tsx` (apply before mount), `src/styles/base.css` import list if needed, `README.md` (shortcut/feature rows)
- Test: `src/prefs/appearancePref.test.ts`, `src/ui/AppearancePanel.test.tsx`, `src/ui/TopBar.test.tsx`, `e2e/themes.spec.ts` (new)

**Interfaces:**
- Produces: `loadTheme(storage?): ThemeName`, `saveTheme(theme, storage?)`, `type FontName = 'lora' | 'literata' | 'atkinson'`, `loadFont(storage?): FontName`, `saveFont(font, storage?)` (prefs keys `theme`, `font`; invalid/absent → `forest`/`lora`); `applyAppearance(theme: ThemeName, font: FontName, root: HTMLElement = document.documentElement): void` (sets `data-theme`, `data-font`); `AppearancePanel` props `{ theme; font; onTheme(t); onFont(f); onClose() }` — a non-modal dialog (`role="dialog"`, `aria-label="Apariencia"`, focus trapped, Esc closes and returns focus to the button) with a radio group "Tema" (Bosque / Oscuro / Azulado claro); the "Fuente" group is added by Task 36. Top-bar button `aria-label="Apariencia"`, ≥ 24 px, hidden in annotate mode (the brush strip owns the bar). Esc layering: the panel counts as a layer (scroll steps disabled while open).

- [ ] **Step 1: Write failing tests** — prefs round-trip and invalid values; `applyAppearance` sets attributes; `main.tsx` applies the saved theme before `createRoot().render` (source test); panel: radios checked state, arrow keys move within the group, choosing applies at once and persists, Esc closes and restores focus, closes when annotate mode starts; theme change while a popover/form/day panel is open keeps it open and readable; e2e: each theme in Mes and 2 semanas → screenshot attached + computed `--parch` matches the theme; reload keeps the theme with no flash of the forest theme (check `data-theme` on the first `DOMContentLoaded`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: choose a colour theme in the appearance panel`.

### Task 36: Font picker (Lora, Literata, Atkinson Hyperlegible)

**Files:**
- Modify: `package.json` (`npm install @fontsource/literata @fontsource/atkinson-hyperlegible`), `src/main.tsx` (imports), `src/styles/theme.css` (`:root[data-font="literata"]`, `[data-font="atkinson"]` set `--font-body`), `src/ui/AppearancePanel.tsx` (group "Fuente")
- Test: `src/styles/fonts.test.ts`, `src/ui/AppearancePanel.test.tsx`, `e2e/form-fit.spec.ts`, `e2e/themes.spec.ts`

**Interfaces:**
- Consumes: Task 35 (`FontName`, `loadFont`/`saveFont`, panel). Font stacks: `'Lora', Georgia, serif` / `'Literata', Georgia, serif` / `'Atkinson Hyperlegible', Verdana, sans-serif`. `--font-display` (IM Fell English) untouched. Weights 400, 500, 600 + italic 400 where the family has them, otherwise the nearest (Atkinson: 400, 700, 400-italic); subsets latin + latin-ext; `font-display: swap` (fontsource default).

- [ ] **Step 1: Write failing tests** — `fonts.test.ts`: the three families named only in `theme.css`, each loaded in `main.tsx` for latin and latin-ext; panel radio group "Fuente" independent of "Tema" (changing one never changes the other); e2e `form-fit.spec.ts` repeats its no-scroll checks for each font (Review Focus 2); task titles in a month cell and a week block do not overflow their element (`scrollWidth ≤ clientWidth` or ellipsis) with each font; `npm run build` output: record total font bytes in the report.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (eager imports; switch to on-demand loading only if the build shows a clear cost, and document it). **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: pick the body font independently of the theme`.

### Task 37: Hour range (Fixed presets / Fit) and per-view drag precision

**Files:**
- Create: `src/dnd/dragStep.ts`, `src/ui/weeks/timelineRange.ts`
- Modify: `src/prefs/viewPref.ts`, `src/ui/useCalendarView.ts`, `src/ui/ViewSwitcher.tsx`, `src/ui/weeks/timelineLayout.ts` (`TIMELINE_RANGES.work`), `src/ui/CalendarViews.tsx`, `src/dnd/timeDrop.ts`, `src/dnd/weekDrag.ts`, `src/dnd/weekKeyboard.ts`, `src/dnd/WeekDragContext.ts`, `src/dnd/DndShell.tsx`, `src/ui/weeks/useResizeBlock.ts`, `src/dnd/announcements.ts`
- Test: `src/dnd/dragStep.test.ts`, `src/ui/weeks/timelineRange.test.ts`, `src/prefs/viewPref.test.ts`, `src/ui/ViewSwitcher.test.tsx`, `src/dnd/timeDrop.test.ts`, `src/dnd/weekKeyboard.test.ts`, `src/ui/weeks/useResizeBlock.test.tsx`, `e2e/weeks-drag.spec.ts`

**Interfaces:**
- Consumes: Task 29. Produces:
  - `DRAG_STEP_MIN: Readonly<Record<1 | 2 | 3, number>> = { 1: 5, 2: 15, 3: 60 }`; `snapToStep(minutes: number, step: number): number` (round to the clock grid); `stepFrom(minutes: number, step: number, direction: 1 | -1): number` (off-grid → nearest grid point in that direction, e.g. `stepFrom(607, 5, 1) === 610`, `stepFrom(607, 5, -1) === 605`; on-grid → ± step); `snapEnd(startMin: number, rawEndMin: number, step: number): number` (end on the grid, at least the first grid point ≥ `startMin + 5`, at most 1440).
  - `resolveTimeDrop(pointerY, cellRect, range, step)` and `stepCursor(cursor, code, isShift, range, step)` (wrap: past the range end → next day at `range.startMin`; before the start → previous day at `range.endMin − step`). `DURATION_STEP_MIN` is removed from drag/resize code.
  - `WeekDragValue` gains `stepMin: number`; `CalendarViews` derives it from the view (`weeks1/2/3`).
  - Prefs: `TimelineRangeName = 'day' | 'full' | 'work'` (`work` = 08:00–20:00); `type TimelineFit = 'fixed' | 'fit'`, `loadTimelineFit`, `saveTimelineFit` (key `timelineFit`, default `fixed`); `useCalendarView` returns `fit`, `changeFit`.
  - `fitRange(timed: readonly Item[], fixed: TimelineRange): TimelineRange` (first start to last end of the timed tasks of ALL visible weeks, rounded out to the hour, `FIT_MARGIN_MIN = 60` each side, `FIT_MIN_WINDOW_MIN = 360` centred and kept inside 0–1440; no timed task → `fixed`); `unionRange(a, b): TimelineRange`. While a drag (pointer or keyboard) is active in Fit, the range used is `unionRange(fit, fixed)`; it returns to `fit` on drop/cancel.
  - `ViewSwitcher`: two independent controls shown in week views — a preset group `06–24 | 00–24 | 08–20` (`aria-pressed`) and a toggle `Ajustar a tareas` (`aria-pressed`); the preset stays selectable while Fit is on. Each ≥ 24 px.
  - Announcements: times with minutes (`10:05`), unchanged phrasing.

- [ ] **Step 1: Write failing tests** — `snapToStep`/`stepFrom`/`snapEnd` grids for 5/15/60 (`snapEnd(637, 650, 60) === 660`, `snapEnd(1430, 1500, 5) === 1440`, `snapEnd(600, 601, 5) === 605`); `fitRange` Review Focus 4 cases (none → fixed; one 10:00–10:05 → a 6-hour window containing it; 00:00 and 23:55 → 0–1440; a 05:00 task with the `day` preset → range starts ≤ 04:00); `stepCursor` with step 5 from 10:07 ↑ → 10:05, ↓ → 10:10, Shift → ±60, wrap at both ends with step 60; pointer drop in 1/2/3 weeks lands on 5/15/60 grids; resize by pointer and `R` uses the view step and never yields < 5 min; a stored `10:07`/37 task is untouched by opening, clicking, starting and cancelling a drag; ViewSwitcher controls and prefs persistence; in Fit, starting a drag widens the range to the union and cancel restores it (unit on the hook/state owner + e2e).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: fixed or fitted hour ranges and per-view drag precision`.

### Task 38: Elastic hours and week cells without scroll

**Files:**
- Create: `src/ui/weeks/elasticScale.ts`, `src/ui/useElementHeight.ts`
- Modify: `src/ui/weeks/timelineLayout.ts`, `src/ui/weeks/DayTimeline.tsx`, `src/ui/weeks/WeekDayCell.tsx`, `src/ui/weeks/WeekGrid.tsx`, `src/ui/weeks/WeekStepper.tsx` (drop the Shift+wheel timeline scroll), `src/ui/TaskBlock.tsx` + `useResizeBlock.ts` (live height through the scale), `src/dnd/weekDrag.ts` (no `.week-scroll`; use the scale), `src/dnd/weekKeyboard.ts` (preview fraction from the scale), `src/styles/weeks.css`
- Test: `src/ui/weeks/elasticScale.test.ts`, `src/ui/weeks/timelineLayout.test.ts`, `src/ui/weeks/WeekGrid.test.tsx`, `src/dnd/weekDrag.test.ts`, `src/dnd/DndShell.weeks.test.tsx`, `e2e/weeks.spec.ts`, `e2e/weeks-drag.spec.ts`, `e2e/week-scroll.spec.ts`

**Interfaces:**
- Consumes: Task 37 (`stepMin`, range). Produces:
  - `interface ElasticScale { range: TimelineRange; /** cumulative fraction at each segment boundary */ stops: readonly number[]; segmentMin: number }`; `linearScale(range: TimelineRange): ElasticScale`; `buildElasticScale(timed: readonly Item[], range: TimelineRange, heightPx: number): ElasticScale`; `scaleAt(scale: ElasticScale, minute: number): number` (0..1, clamped); `unscaleAt(scale: ElasticScale, fraction: number): number` (minute, unrounded). Both monotone; `unscaleAt(s, scaleAt(s, m)) ≈ m`.
  - Algorithm (constants named: `SEGMENT_MIN = 5`, `MIN_BLOCK_PX = 16`): each visible block (the spans of `layoutTimeline`) asks `MIN_BLOCK_PX / durationMin` px per minute over its span; a segment's need = the largest ask covering it × `SEGMENT_MIN`; if the needs sum to more than `heightPx`, all needs shrink by the same factor; otherwise the leftover is spread over all segments in proportion to their minutes. `heightPx ≤ 0` or no tasks → `linearScale`.
  - One scale per WEEK ROW, built from the timed tasks of its 7 days, shared by those days (same hour at the same height across the row). The row's timeline height comes from `useElementHeight(ref): number` (ResizeObserver; 0 in jsdom → linear).
  - `layoutTimeline(tasks, range, scale = linearScale(range))`: `top`/`height` go through the scale; columns unchanged. Ticks: an hour label is drawn only if it is ≥ `TICK_MIN_PX = 12` below the previous drawn label.
  - Week drop data: `WeekDropData = { week: TimeRange; scale: ElasticScale }`; `resolveTimeDrop(pointerY, cellRect, range, step, scale = linearScale(range))` maps through `unscaleAt` then `snapToStep`; the keyboard preview parks at `scaleAt(scale, minutes)`; the resize handle converts the pointer through the same scale.
  - No scroll: `.week-scroll` and the auto-scroll to the first task, the Shift+wheel timeline scroll and `revealGhost` are removed; cells, timelines and strips have `overflow: hidden` with no scrollable descendant.
  - All-day strip: its height is shared by the row (so the timelines of a row share one height): `allDayLinesOf(days: readonly (readonly Item[])[]): number` in `timelineLayout.ts` = min(largest all-day count among the row's days, `ALLDAY_MAX_LINES = 3`); a day with more shows `ALLDAY_MAX_LINES − 1` chips and a `+N más` button that opens the day panel (same label, a11y and behaviour as the month's "+N más").

- [ ] **Step 1: Write failing tests** — `buildElasticScale`: linear with no tasks; a 15-min task on a 200 px row gets ≥ 16 px; empty stretches shrink but keep order; over-demand (30 overlapping 5-min tasks in one hour on a 180 px row) fits exactly (`stops` end at 1) with no NaN; monotone and invertible; DST Sunday identical to any day (pure minutes). DOM: in 1, 2 and 3 weeks no element inside `.week-cell` has `scrollHeight > clientHeight` or `scrollWidth > clientWidth` with a scrollable overflow (Review Focus 3 data set, small viewport); the same hour sits at the same `top` in all 7 cells of a row; pointer drop at the drawn 14:00 line lands at 14:00 (step 15) in an elastic row; keyboard drag preview moves every step; "+N más" opens the day panel; the wheel over a cell always steps a week.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS (update `week-scroll.spec.ts` expectations that relied on inner scroll; list them in the report).
- [ ] **Step 5: Commit** `feat: elastic hours so a week cell never scrolls`.

### Task 39: Week rows and day columns sized by need

**Files:**
- Create: `src/ui/weeks/weekLayout.ts`
- Modify: `src/ui/weeks/WeekGrid.tsx`, `src/styles/weeks.css`
- Test: `src/ui/weeks/weekLayout.test.ts`, `src/ui/weeks/WeekGrid.test.tsx`, `e2e/weeks.spec.ts`

**Interfaces:**
- Consumes: Task 38 (`layoutTimeline` columns, `allDayLinesOf`). Produces: `computeWeekLayout(weeks: DateKey[][], byDay: ReadonlyMap<DateKey, readonly Item[]>, range: TimelineRange): { rowWeights: number[]; colWeights: number[] }`. Row need = the most demanding day of the row: its timed blocks (each one line) + its all-day lines; empty row → `EMPTY_ROW_WEIGHT`. Column need (per weekday, across ALL visible rows) = largest overlap column count and title length of that weekday (`COL_WEIGHT_EMPTY = 1`, capped at `COL_WEIGHT_MAX`). Weights feed `grid-template-rows: var(--dow-h) <rows as fr>` and `grid-template-columns: <cols as minmax(0, Nfr)>`. Same spirit and constant style as `src/domain/layout.ts` (month), separate module. With one week visible, the row weight is moot; columns still adapt.

- [ ] **Step 1: Write failing tests** — a week with a 6-task day gets a larger row weight than an empty week; a weekday with 3 overlapping columns gets a wider column than an empty weekday, capped; equal loads → equal weights; the folder filter recomputes weights (only visible tasks count); DOM: rendered rows/columns follow the weights; Review Focus 3 data set still shows no scroll and no overflow.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: size week rows and day columns by their load`.

### Task 40: Carousel scrolling for weeks and months, following the trackpad

**Files:**
- Create: `src/ui/wheelKind.ts`
- Modify: `src/ui/useStepScroll.ts`, `src/ui/weeks/WeekStepper.tsx` (a sliding track like `MonthPager`), `src/ui/MonthPager.tsx`
- Test: `src/ui/wheelKind.test.ts`, `src/ui/useStepScroll.test.tsx`, `src/ui/weeks/WeekStepper.test.tsx`, `src/ui/MonthPager.test.tsx`, `e2e/week-scroll.spec.ts`, `e2e/month-scroll.spec.ts`

**Interfaces:**
- Produces: `isTrackpadWheel(e: WheelEvent, previous?: WheelEvent): boolean` (heuristic: pixel mode, small or fractional deltas, dense events; anything unsure → false = mouse wheel); `useStepScroll` options gain `onFollow?: (offsetPx: number) => void` and `followLimitPx?: () => number` — for a trackpad gesture the content follows (`offset` clamped to ±limit) and on the quiet gap (`WHEEL_QUIET_MS`) it steps once if `|offset| ≥ FOLLOW_COMMIT_FRACTION (0.25) × limit`, else springs back (`onFollow(0)` animated); at most ONE step per gesture; mouse wheel and keys behave as today. `WeekStepper` mounts the outgoing rows next to the incoming ones in a track and slides by one pane (`WEEK_STEP_MS`), like `MonthPager`; editable annotations only on the settled month; Fit range and elastic weights recompute when the step settles.
- [ ] **Step 1: Write failing tests** — classification on synthetic sequences (mouse notches 100/120 px, Firefox lines, trackpad bursts of 1–8 px); a trackpad gesture past 25 % steps exactly once, under 25 % returns to 0 with no step; a long swipe still steps once; animations off → instant step, no follow; both panes mounted only during the slide; e2e: week step shows outgoing and incoming rows during the slide (animations on) and only the new rows after it.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: slide weeks and months like a carousel that follows the trackpad`.

### Task 41: Animated layout changes and drops

**Files:**
- Create: `src/ui/useFlip.ts`
- Modify: `src/styles/weeks.css` (transitions of grid tracks and of block `top`/`height`, ticks), `src/styles/base.css`, `src/ui/MonthGrid.tsx`, `src/ui/weeks/DayTimeline.tsx`, `src/ui/DayExpanded.tsx`, `src/dnd/DndShell.tsx` (drop animation)
- Test: `src/ui/useFlip.test.tsx`, `src/ui/reducedMotion.test.tsx`, `e2e/animations.spec.ts`

**Interfaces:**
- Produces: `useFlip(container: RefObject<HTMLElement | null>, deps: readonly unknown[], selector = '[data-item-id]'): void` — measures elements before a commit and plays the inverse transform after it (Web Animations, `FLIP_MS`), nothing when animations are off; a dropped task glides from the drop point to its final place (FLIP or dnd-kit `dropAnimation`, builder's choice) and neighbours that move glide too. Week grid tracks and elastic block `top`/`height` transition (`LAYOUT_MS`); month already transitions its tracks.
- [ ] **Step 1: Write failing tests** — `useFlip` plays one animation per moved element, none for unmoved ones, none with motion off, cancels on unmount; `reducedMotion.test.tsx` asserts the new transitions are removed by `motion.css`; e2e (animations on): after a drop a running animation exists on the moved block and the final position is correct; with the switch off, no animation.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: animate layout changes and task drops`.

### Task 42: View-switch and theme transitions, closing animations

**Files:**
- Create: `src/ui/viewTransition.ts`, `src/ui/usePresence.ts`
- Modify: `src/ui/useCalendarView.ts` (`changeView`), `src/ui/App.tsx` (theme change, layers), `src/ui/TaskPopover.tsx`, `src/ui/DayExpanded.tsx`, `src/ui/ItemForm.tsx` (exit), `src/ui/useGrowFrom.ts` (reverse), `src/styles/motion.css`
- Test: `src/ui/viewTransition.test.ts`, `src/ui/usePresence.test.tsx`, `src/ui/TaskPopover.test.tsx`, `e2e/animations.spec.ts`

**Interfaces:**
- Produces: `withViewTransition(update: () => void): void` — `document.startViewTransition(update)` (with `flushSync` inside) when available and animations are on, else `update()` directly; used for view switches (Mes ↔ semanas, 1/2/3, keys 1–4) with a short fade + slight scale (`VIEW_SWITCH_MS`) and for theme changes (colour cross-fade). `usePresence<T>(value: T | null, exitMs: number): { shown: T | null; isClosing: boolean }` keeps the last value mounted while the exit plays; the closing layer is `inert` and `aria-hidden`, focus returns at the START of the close; Esc layering unchanged; a new open during an exit replaces it at once.
- [ ] **Step 1: Write failing tests** — `withViewTransition` calls `update` exactly once with or without the API and never uses it with motion off; `usePresence` timeline (open → close keeps `shown` for `exitMs`, reopen cancels); popover/day panel/form: focus is back on the opener immediately on close, the closing element is inert; e2e (animations on): a view switch and a theme change run a view transition; with the switch off they are instant.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** vitest, tsc, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: animate view and theme switches and closing panels`.

### Task 43: Integration, documentation and status

**Files:**
- Modify: `README.md` (minutes and end time, post-its movable, themes, fonts, Fixed/Fit range, precision per view, no scroll in weeks, animations), `docs/superpowers/specs/2026-11-27-tanda3-design.md` (status: built), `e2e/tanda3-flows.spec.ts` (new)
- Test: `e2e/tanda3-flows.spec.ts`

- [ ] **Step 1: Write the failing journey** — create a task 10:07–10:44 in the form (no scroll), switch to 1 semana and drag it (lands on a 5-min grid), to 3 semanas (60-min grid), toggle Fit and see the range shrink, drag outside it (range opens), move a post-it outside annotate mode in Mes, switch to the dark theme and Atkinson font, step weeks with the wheel, reload: theme, font, range, fit and every change persist.
- [ ] **Step 2: Run** → FAIL where docs/flows are missing; **Step 3: Implement** the docs and any glue found missing (record it).
- [ ] **Step 4: Run** `npx vitest run`, `npx playwright test`, `npm run test:cov` (≥ 80 %), `npx tsc -b`, `npm run build` → PASS.
- [ ] **Step 5: Commit** `docs: document tanda 3 and add its end-to-end journey`.
