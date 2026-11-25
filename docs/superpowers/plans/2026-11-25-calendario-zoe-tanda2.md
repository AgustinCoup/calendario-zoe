# Calendario Zoe — Tanda 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace priorities with colour folders, tint days by their tasks' colours (tone by folders, body by load, sharpness by proximity), add hour-aware 1–3 week views, stepped vertical scrolling, a burn-to-ash delete animation, and post-it fixes (read-only outside annotate mode, drag from anywhere, harmless click-away).

**Architecture:** Incremental phases on the existing engine (React 19 + Vite + TS, localStorage, dnd-kit, `motion`). Data v2 (`folders`, `order`, `start`, `durationMin`) first, then colour, folder strip, burn animation, post-it fixes, vertical month scroll, week views, hour drag, week scroll. Every phase leaves the app usable with all tests green.

**Execution order:** 19, 20, 21, 22, 23, **28**, 24, 25, 26, 27. Task 28 was added after execution started (Task 19 already committed); it is numbered 28 so `task-brief` extracts it cleanly, and it runs before Task 24 because Task 24 relies on the wheel passing through post-its outside annotate mode.

**Tech Stack:** unchanged (React, Vite, TypeScript, zod v4, date-fns, `motion`, `@dnd-kit/core`, Vitest, Testing Library, Playwright).

**Spec:** `docs/superpowers/specs/2026-11-25-tanda2-design.md` (binding; §3 folders, §4 colour, §5 hours, §6 views, §7 data, §11 details incl. §11.12 filter, §12b burn, §12c post-its). Base spec: `docs/superpowers/specs/2026-11-24-calendario-design.md`. Base plan (done): `docs/superpowers/plans/2026-11-24-calendario-zoe.md`.

## Global Constraints
- Spanish UI copy with tildes; names/identifiers in English. Commits `<type>: <desc>` ending with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; never commit `.superpowers/`, `ideasynotas.md` or Playwright output.
- WCAG AA (4.5:1 text) on every cell/block colour combination, tests parse real tokens; one Tab stop for the grid (roving) and one for the folder strip; `prefers-reduced-motion` + the in-app motion switch (`prefersReducedMotion()` from `src/prefs/motion.ts`) honoured by every new animation.
- Data safety: never overwrite corrupt data; migrations back up first and never overwrite an existing backup; unknown fields preserved (`looseObject`); documents with `version > 2` are treated as corrupt (already so).
- Esc layering and focus rules unchanged: form > popover > day panel; scroll steps disabled while any layer, dialog or annotate mode is open.
- Coverage ≥ 80 % (global), e2e deterministic (fixed clock, 1 worker), files < ~300 lines, named constants, immutability, no `console`, no `innerHTML`.
- Palette: closed set of 12 folder colours verified AA against parchment + text; free colour accepted (text colour chosen by contrast).

## Review Focus
1. A v1 document (priorities, odd `time` like `9:5`, unknown fields, `version: 1` with 5 000 items) migrates without losing a task; the v1 backup is never overwritten; a failed backup blocks migration and shows the banner.
2. Deleting a folder with tasks (move vs delete-all) never loses tasks on "move", requires the second confirmation on "delete", "General" can never be deleted, and a filter on a deleted folder is cleared.
3. Same-day tasks with equal hours, overlapping blocks, 24:00 boundaries, a DST-change Sunday (wall-clock timeline must not show 23/25-hour artefacts), 00:00 tasks and 15-minute steps at day edges.
4. Wheel/trackpad/PageDown while a day is expanded, a popover/form/dialog is open, annotate mode is on, or a drag is active must not scroll or lose state; month step during the 320 ms reveal.
5. Free folder colours at the AA extremes (pure white/black/yellow) on cells and blocks; a day with 1 vs 20 pending tasks of mixed folders stays legible.
6. Post-its: outside annotate mode nothing edits, moves, resizes, recolours or deletes them (pointer AND keyboard) and a click on one never opens the day below; in annotate mode a drag from the text (unfocused) moves it while a drag in the focused text selects text; the click that leaves an editing post-it neither draws, erases, opens nor drags, but top-bar/toolbar buttons still act on that first click.

---

### Task 19: Data model v2 and migration

**Files:**
- Modify: `src/domain/types.ts`, `src/storage/itemStorage.ts`, `src/state/useItems.ts`, `src/state/itemsReducer.ts`, `src/domain/validateTitle.ts` (if time validation lives there)
- Create: `src/domain/folders.ts`, `src/storage/migrate.ts`
- Test: `src/domain/folders.test.ts`, `src/storage/migrate.test.ts`, `src/storage/itemStorage.test.ts`, `src/state/itemsReducer.test.ts`

**Interfaces:**
- Produces (exact):
  - `interface Folder { id: string; name: string; color: string; createdAt: number }`
  - `const GENERAL_FOLDER_ID = 'general'`, `const GENERAL_FOLDER: Folder` (name `General`, neutral colour), `const FOLDER_PALETTE: readonly string[]` (12 colours), `isValidFolderColor(c: string): boolean` (`#rrggbb`), `validateFolderName(raw: string): string | null`
  - `Item` loses `priority`; gains `folderId: string`, `order?: number`, `start?: string` (`'HH:MM'`, replaces `time`), `durationMin?: number`, `legacyTime?: string` (preserved text).
  - `migrateV1(raw: unknown): { items: Item[]; folders: Folder[] }`; `STORAGE_KEY_V2 = 'calendario-zoe:items:v2'` (v1 key kept for backup/migration source); `ItemStorage.load(): LoadResult` now returns `{status:'ok'; items; folders}`.
  - Reducer actions: add `addFolder`, `updateFolder` (`{id, patch: {name?, color?}}`), `deleteFolder` (`{id, mode: 'move' | 'remove'}`); `ItemDraft` carries `folderId`. `createItem` assigns `order = max(order of that day's untimed tasks)+1`. `deleteFolder` on `general` returns the same state.
- Consumes: Task 4/13 `safeStorage` helpers (`LoadResult`, corrupt backup, quota).

- [ ] **Step 1: Write failing tests** — `migrateV1`: priorities → `folderId 'general'` and `priority` dropped; `time '9:5'` → `start '09:05'`, `time 'tarde'` → `legacyTime 'tarde'`; unknown fields preserved; empty doc; invalid doc → corrupt (never partially migrated). `itemStorage`: load v1 key → writes v2 only after a successful `migration-backup-v1` copy (existing backup not overwritten, timestamped suffix used instead); backup failure → status `corrupt-like` banner path and NOTHING written; `version: 3` → corrupt. Reducer: `deleteFolder` move/remove/general, tasks never orphaned (`folderId` always exists), `addFolder` dedupes names case-insensitively, `createItem` order. Folder name/colour validation edge cases (empty, 40+ chars, invisible-only).
- [ ] **Step 2: Run** `npx vitest run src/domain src/storage src/state` → FAIL.
- [ ] **Step 3: Implement** the types, folders module, migration and schema (zod `looseObject`, `version: z.literal(2)` for the new key); update every compile error caused by removing `priority` with MINIMAL temporary shims only where later tasks replace the code (`priorityPalette`, `heat`, `order`, `resolveDrop`, forms) — the app must still build and pass its tests after this task, with all tasks shown in the General folder neutral colour and the priority selector hidden (not yet removed visually is acceptable; DO remove the field from the data).
- [ ] **Step 4: Run** `npx vitest run` + `npx tsc -b` + `npm run build` + `npx playwright test` → PASS (update affected tests; list which and why in the report).
- [ ] **Step 5: Commit** `feat: add folders, order and hour fields with a backed-up v2 migration`.

### Task 20: Folders replace priority across the UI and ordering

**Files:**
- Modify: `src/ui/ItemForm.tsx`, `TaskBlock.tsx`, `TaskPopover.tsx`, `DayExpanded.tsx`, `DayCell.tsx`, `src/domain/order.ts`, `src/dnd/{resolveDrop,dropScope,announcements,DragPreview,DndShell,keyboardCoordinates}.ts(x)`, `src/ui/priorityPalette.ts` (delete), `src/ui/useCreateHotkey.ts`, `src/domain/heat.ts` (keep load count helper only), README keyboard rows
- Test: matching test files + `e2e/drag.spec.ts`, `e2e/flows.spec.ts`

**Interfaces:**
- Consumes: Task 19 types/actions.
- Produces: `sortItems(items: Item[]): Item[]` = timed (by `start`, ties `createdAt`) then untimed by `order` (ties `createdAt`), done items last within each group; `reorderInDay(items, dateKey, movedId, beforeId | null): Action` producing dense `order`; drop ids `day:YYYY-MM-DD` and `tray` unchanged, `priority:*` removed, new `folder:<id>` (drop on a folder tab changes folder, keeps date; Task 22 renders the tabs); `folderColorOf(item, folders): string`.

- [ ] **Step 1: Write failing tests** — `sortItems` (timed before untimed, equal times by `createdAt`, done last, manual order); form has folder selector (default General or active filter) and start time + duration fields with strict `HH:MM`/15-min-multiple validation (invalid keeps the form open, focuses the first invalid field); blocks/popover/day panel use the folder colour with AA-chosen text; `M`+arrows drag reorders only untimed tasks inside a day (keyboard and pointer) and moving a task to another day appends it (`order=max+1`); no `priority` string left anywhere in non-test `src` (grep test).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement**: replace the priority selector and drop targets, delete `priorityPalette.ts`, month cells show `HH:MM` before the title for timed tasks, popover shows start/duration, remove the priority change shortcut and update `announcements.ts` copy (folder name instead of priority), README + spec §9 text.
- [ ] **Step 4: Run** vitest, `tsc`, build, ALL Playwright specs → PASS.
- [ ] **Step 5: Commit** `feat: replace priorities with folders in forms, ordering and drag and drop`.

### Task 21: Cell colour — tone by folders, body by load, sharpness by proximity

**Files:**
- Modify: `src/domain/heat.ts` (→ `loadBody`), `src/ui/heatColors.ts`, `DayCell.tsx`, `MonthGrid.tsx`, `src/ui/contrast.ts` (OKLab helpers if absent), `theme.css`
- Create: `src/domain/colorMix.ts`
- Test: `src/domain/colorMix.test.ts`, `src/ui/heatColors.test.ts`, `src/ui/DayCell.test.tsx`, `e2e/proximity.spec.ts`

**Interfaces:**
- Produces: `loadBody(pendingCount: number): number` ∈ [0,1] monotone (1 ≈ 0.25, 2 ≈ 0.45, 4 ≈ 0.7, ≥ 6 = 1; constants named); `blendTone(colors: string[]): string` (equal-weight OKLab average; `[]` → parchment); `cellColors(tone: string, body: number, proximity: number): CellColors` (`{background, gradientTo, text, …}` same shape as today's `heatColors`) with sharpness = chroma scaling by `proximity`; `dimColors` unchanged for other-month cells; the existing `proximity()` is reused.
- Consumes: Task 19–20 (`folderColorOf`), existing `proximity`.

- [ ] **Step 1: Write failing tests** — `blendTone` (single colour exact, two complementary colours not muddy beyond a lightness floor, order independent); `loadBody` monotone; `cellColors` monotone in body and proximity (more body never lighter-toward-parchment; more proximity never less chroma); AA sweep over body × proximity × (palette ∪ {#000, #fff, #ffff00, #0000ff}) including the 14 % lightened gradient and dim path; a day with 1 vs 4 green tasks (e2e) differs in body, with proximity near vs far differing in chroma; days with only done tasks are parchment; aria name includes "N tareas pendientes" plus the existing due text.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the pure functions and wire `DayCell`; remove the red heat entirely (no red token usage left for load/proximity), keep size-by-load in `computeLayout` untouched; README "colores del día" section and spec cross-check.
- [ ] **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: tint days with a blend of their folder colours`.

### Task 22: Folder strip (bottom tray) with filter and management

**Files:**
- Modify: `src/ui/Tray.tsx` (becomes `FolderStrip.tsx`; keep `Tray` export for “Sin fecha” content or rename consistently), `src/styles/tray.css`, `App.tsx`, `MonthGrid.tsx`, `DayExpanded.tsx`, `src/dnd/*`
- Create: `src/ui/FolderDialog.tsx`, `src/ui/FolderDeleteDialog.tsx`, `src/state/useFolderFilter.ts`
- Test: matching tests + `e2e/folders.spec.ts`

**Interfaces:**
- Produces: `useFolderFilter(): { activeFolderId: string | null; setFilter(id | null): void }` (cleared when the folder is deleted; Esc in the strip clears it); a derived `visibleItems = items.filter(...)` used by grid, layout, colours, day panel and "Sin fecha"; strip roving tabindex (←/→/Home/End), Enter toggles filter; drop on `folder:<id>` tab dispatches `updateItem{folderId}` keeping the date, drop on "Sin fecha" clears the date; delete dialog buttons exactly *«Mover N tareas a General»*, *«Eliminar la carpeta y sus N tareas»* (second confirm repeating N), *Cancelar*; creating/renaming/recolouring via an inline popover (palette of 12 + free `#rrggbb` input validated).
- Consumes: Tasks 19–21.

- [ ] **Step 1: Write failing tests** — strip shows one tab per folder (colour, count) + "Sin fecha" (26px height kept); filter hides other folders' tasks and the grid recalculates (layout/colour from visible only); filter applies to expanded day and "Sin fecha"; deleting the filtered folder clears the filter; `deleteFolder` dialog both paths (move keeps every task; remove needs the second confirmation and removes exactly N); "General" has no delete action; keyboard drag of a chip onto a tab; roving Tab (one stop); AA for every tab label colour; e2e creating a folder, recolouring it, moving a task by drag, filtering, deleting with both paths.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** within the existing visual language (brass/parchment); strip stays 26px; overflow scrolls horizontally with the wheel mechanism already used by the tray.
- [ ] **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: turn the tray into a folder strip with filtering and management`.

### Task 23: Burn-to-ash delete animation

**Files:**
- Create: `src/ui/burn/BurnGhost.tsx`, `src/ui/burn/burnTimeline.ts`, `src/ui/burn/useBurnQueue.ts`, `src/styles/burn.css`
- Modify: `TaskPopover.tsx` / delete flow in `App.tsx`, `FolderDeleteDialog.tsx`, `src/ui/embers.ts` (reuse particles), motion tests
- Test: `src/ui/burn/*.test.ts(x)`, `e2e/burn.spec.ts`

**Interfaces:**
- Produces: `startBurn(rect: DOMRect, snapshot: BurnSnapshot): void` (`BurnSnapshot = { title: string; color: string; textColor: string }`); constants `BURN_MS = 600`, `ASH_MS = 500`, `MAX_BURN_GHOSTS = 6`, `MAX_PARTICLES = 60`; ghost is a portal child of `document.body`, `aria-hidden`, `pointer-events: none`, removed on animation end/unmount; the live region text `Tarea eliminada` (polite).
- Consumes: Task 22 delete flows; `prefersReducedMotion()`.

- [ ] **Step 1: Write failing tests** — with reduced motion no ghost is mounted; otherwise ghost mounts at the old rect and unmounts after `BURN_MS + ASH_MS` (fake timers); the task is already gone from state/storage when the ghost starts; unmount mid-animation leaves no listeners/particles; > 6 deletions animate only 6; live region announces; e2e (Chromium, animations on) ghost appears then disappears, and with the switch off never appears.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the ghost (clone of the block's look: title + colour), burn front via animated mask/gradient, charring, then ≤ 60 ash particles falling and fading; no new dependencies.
- [ ] **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: burn deleted tasks to ash`.

### Task 28: Post-its — read-only outside annotate mode, drag from anywhere, harmless click-away (run after Task 23, before Task 24)

**Files:**
- Modify: `src/annotations/PostItNote.tsx`, `src/annotations/usePostItGesture.ts`, `src/annotations/usePostItKeys.ts`, `src/annotations/AnnotationLayer.tsx`, `src/ui/App.tsx` (pass the mode down if needed), `src/styles/postits.css`, README (post-it section and the keyboard table rows for `Tab` and post-it keys)
- Create: `src/annotations/useOutsideClickGuard.ts`
- Test: `src/annotations/PostItNote.test.tsx`, `src/annotations/AnnotationLayer.postits.test.tsx`, `src/annotations/usePostItGesture.test.tsx`, `src/annotations/useOutsideClickGuard.test.tsx`, `e2e/annotate-postit.spec.ts`, `e2e/keyboard-stops.spec.ts`

**Interfaces:**
- Consumes: spec §12c; the existing post-it gesture/keys/text hooks; annotate `mode` from `AnnotationLayer` (today passed to `PostItNote` only as `flushKey`).
- Produces:
  - `PostItNote` gains `editable: boolean` (= annotate mode). When `false`: textarea `readOnly` and `tabIndex={-1}`, frame not focusable (no `tabIndex`), no handle, no resize corner, no colour/delete controls, `usePostItKeys` inert (arrows, `Alt`+arrows, `[` `]`, `Supr`/`Retroceso` do nothing), text overflow hidden with a bottom fade, `cursor: default`; a pointer press on the post-it does nothing and does not reach the cell below; wheel events are NOT stopped (they reach the calendar). The frame keeps `role="group"` and its "Post-it N de M" name.
  - `usePostItGesture`: the move handlers go on the whole frame; `POSTIT_DRAG_THRESHOLD_PX = 4`; a press becomes a move only after the threshold (below it the release is a click: nothing is committed). Presses on the resize corner resize; presses on `button`s and on the textarea that already has focus start nothing (native selection). A press on the unfocused textarea that turns into a move must not leave a text selection or a focused textarea behind; a press without movement focuses the textarea with the caret (technique is the builder's choice, e.g. `preventDefault` on pointer-down plus manual focus on click; document it in the report). One gesture = one `updatePostIt` = one undo step (unchanged).
  - `useOutsideClickGuard({ active: boolean; root: RefObject<HTMLElement | null>; allowSelector: string; onDismiss(): void })`: while `active` (the post-it textarea has focus and `editable`), a capture-phase `pointerdown` listener on `document` whose target is outside `root` and does not match `allowSelector` calls `preventDefault()` + `stopPropagation()`, runs `onDismiss` (commits the text through the existing blur path and blurs) and swallows the matching `click` once; targets matching `allowSelector` (top bar and brush toolbar; use the real class names) proceed normally after the text is committed. Listeners are removed when inactive or unmounted.
  - CSS: in annotate mode `cursor: grab` on the post-it, `cursor: text` on the focused textarea, `touch-action: none` on the whole post-it.

- [ ] **Step 1: Write failing tests** —
  - Read-only outside mode: no handle/resize/controls rendered; textarea `readOnly` and not focusable; typing changes nothing; arrow/`Alt`+arrow/`[`/`]`/`Supr` dispatch nothing; a pointer drag on the frame dispatches nothing; a click on a post-it does not expand the day below (App-level test); `Tab` from the grid goes straight to the tray with post-its present (update `e2e/keyboard-stops.spec.ts` and the README rows that say post-its add Tab stops outside annotate mode); entering annotate mode restores every control and stop.
  - Drag from anywhere (annotate mode): a drag from the unfocused text moves the post-it by the pointer delta and leaves no text selection; a drag from the frame padding moves it; a press without movement (< 4 px) moves nothing and focuses the text; a drag inside the focused text does not move the post-it; the resize corner still resizes; colour and delete buttons still act; one gesture = one undo step.
  - Click-away: with the text focused, a click on the annotation canvas with the brush adds no stroke and with the eraser removes none, and the text is committed (stored); the next click draws normally; "Salir" / "Nuevo post-it" / undo in the toolbar act on the first click and the text is committed first; with the frame (not the text) focused the click is not swallowed; exiting annotate mode (`A`, `Esc`, button) while editing commits the text and opens nothing; no listeners remain after unmount.
  - e2e (Chromium): read-only outside mode (clicking a post-it opens no day, typing does nothing); drag from the text moves it; click-away draws nothing and the second click draws.
- [ ] **Step 2: Run** `npx vitest run src/annotations` → FAIL.
- [ ] **Step 3: Implement** the `editable` prop, the thresholded whole-frame gesture, the guard hook and the CSS; keep every existing post-it behaviour in annotate mode (keyboard moves/resizes, `Esc` leaving annotate mode from a post-it, IME composition, the 500-char limit, focus after delete, flush on mode change, cross-tab sync). Update README.
- [ ] **Step 4: Run** vitest, `tsc -b`, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `fix: make post-its read-only outside annotate mode, draggable from anywhere and safe to click away from`.

### Task 24: Stepped vertical scrolling for months

**Files:**
- Modify: `src/ui/MonthGrid.tsx`, `App.tsx`, `TopBar.tsx`, `src/ui/gridNav.ts`, `src/styles/base.css`
- Create: `src/ui/useStepScroll.ts`, `src/ui/MonthPager.tsx`
- Test: `src/ui/useStepScroll.test.tsx`, `MonthPager.test.tsx`, `e2e/month-scroll.spec.ts`

**Interfaces:**
- Produces: `useStepScroll({ enabled: boolean; onStep(direction: 1 | -1): void; stepMs: number }): { handlers }` (wheel with accumulated delta threshold + cooldown during the animation, touchpad inertia absorbed, PageUp/PageDown from the grid, top-bar ↑/↓ buttons); `MonthPager` renders the visible month plus off-screen neighbours (annotations drawn only for the settled visible month); focus after a step keeps the same day number clamped.
- Consumes: spec §11 items 5–7.

- [ ] **Step 1: Write failing tests** — one wheel gesture = exactly one step (inertial tail ignored); `enabled=false` with day panel/popover/form/dialog/annotate/drag open → no step and no `preventDefault` on text fields; PageUp/PageDown keep working in the grid; a wheel gesture over a post-it outside annotate mode steps the month (Task 28 lets it through); animation skipped under reduced motion; after a step the layout engine for the new month produces 42 cells with no overlap (existing e2e invariant); annotation layers: only the settled month editable; focus/`aria-live` announces the new month.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with a controlled transform (or scroll-snap, builder's choice documented in the report), virtualised to ≤ 3 mounted months.
- [ ] **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: scroll the month view vertically one month at a time`.

### Task 25: Week views (1, 2 and 3 weeks) with day timelines

**Files:**
- Create: `src/ui/weeks/WeekGrid.tsx`, `WeekDayCell.tsx`, `DayTimeline.tsx`, `timelineLayout.ts`, `src/prefs/viewPref.ts`, `src/ui/ViewSwitcher.tsx`, `src/styles/weeks.css`
- Modify: `TopBar.tsx`, `App.tsx`, `src/ui/useCreateHotkey.ts` (shared hotkey guard), annotate gating, README
- Test: matching tests + `e2e/weeks.spec.ts`

**Interfaces:**
- Produces: `type ViewMode = 'month' | 'weeks1' | 'weeks2' | 'weeks3'`; `loadViewPref/saveViewPref` (`calendario-zoe:prefs:v1` extended, zod, never throws); `weeksFrom(anchor: DateKey, count: 1 | 2 | 3): DateKey[][]` (Mon–Sun rows, first row = week containing `anchor`); `layoutTimeline(tasks: Item[], range: {startMin: number; endMin: number}): { id: string; top: number; height: number; column: number; columns: number }[]` (overlaps share columns, durations default 60, clamps to range); `ViewSwitcher` with `aria-pressed` buttons `Mes | 1 sem | 2 sem | 3 sem` (≥ 24px) and hotkeys `1`–`4` with the same guard as `N`/`A`; annotate button/`A` disabled in week views with an explanatory title; annotations from the visible months drawn read-only (≤ 2 layers).
- Consumes: Tasks 19–24; spec §6, §11 items 4, 7.

- [ ] **Step 1: Write failing tests** — `weeksFrom` (week containing today, month/year rollover, Monday start); `layoutTimeline` (non-overlapping, 3-way overlap columns, task ending at 24:00, 00:00 start, duration clamp, DST Sunday 2026-03-29 and 2026-10-25 do not change positions); all-day strip shows untimed tasks; cells scroll internally when content exceeds height; hotkeys `1`–`4` ignored in inputs/with layers/annotate; view pref persists; Mes → Semanas anchors to today, Semanas → Mes to the month of the first visible row; top-bar label follows the first row; roving grid navigation works across weeks; AA for blocks; 320×480 does not overflow (switcher shrinks, month label hides below 560px like the annotate strip).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with rows of equal height (NOT the month weight engine), blocks coloured by folder with AA text, no "+N más".
- [ ] **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: add one, two and three week views with day timelines`.

### Task 26: Drag between days and hours

**Files:**
- Modify: `src/ui/weeks/*`, `src/dnd/{DndShell,resolveDrop,keyboardCoordinates,announcements}.ts(x)`, `src/state/itemsReducer.ts`
- Create: `src/dnd/timeDrop.ts`, `src/ui/weeks/useResizeBlock.ts`
- Test: `src/dnd/timeDrop.test.ts`, `useResizeBlock.test.tsx`, `e2e/weeks-drag.spec.ts`

**Interfaces:**
- Produces: `resolveTimeDrop(pointerY: number, cellRect: {top: number; height: number}, range): { start: string }` snapping to 15 min and clamping inside the day; new action `scheduleItem { id; date: DateKey; start?: string; durationMin?: number }` (dropping on the all-day strip clears `start`); bottom-edge resize handle (pointer) and key `R` (↑/↓ ±15 min, Enter accepts, Esc cancels); keyboard drag in weeks: `M` lifts, ↑/↓ ±15 min (Shift ±60), ←/→ day, crossing 00:00/24:00 moves to the neighbouring day at 23:45/00:00 (spec §11.8), Enter drops, Esc cancels; announcements in Spanish with day and time.
- Consumes: Tasks 20, 25.

- [ ] **Step 1: Write failing tests** — `resolveTimeDrop` boundaries (top, bottom, between snaps); `scheduleItem` reducer (clears/sets start, clamps `durationMin` so end ≤ 24:00, order untouched); pointer drop onto another day and hour persists; all-day strip drop clears the hour; resize min 15 / max to 24:00; keyboard drag crossing midnight; Esc cancels leaving state unchanged; e2e pointer drag between days AND hours and a reload keeps it.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** reusing the existing dnd-kit shell and sensors; the drag preview shows the target time.
- [ ] **Step 4: Run** vitest, tsc, build, ALL Playwright → PASS.
- [ ] **Step 5: Commit** `feat: drag and resize tasks across days and hours`.

### Task 27: Week stepping, integration and documentation

**Files:**
- Modify: `src/ui/weeks/WeekGrid.tsx`, `useStepScroll.ts` (reuse), `README.md`, `docs/superpowers/specs/*` (mark §12 decisions as built), `e2e/*`
- Test: `e2e/week-scroll.spec.ts`, `e2e/tanda2-flows.spec.ts`

**Interfaces:**
- Consumes: `useStepScroll` (Task 24), `weeksFrom` (Task 25). Produces: in week views the scroll advances exactly one week per step (rows shift, infinite in both directions), disabled under the same layer rules.

- [ ] **Step 1: Write failing tests** — one wheel gesture = one week; PageUp/PageDown = one week; layers/annotate/drag disable it; top-bar label follows; folder filter, colours, burn and drag keep working after stepping; end-to-end journey: create folder, tasks with hours, a post-it edited in annotate mode and read-only outside it, week view, drag across hours, step weeks, switch to month, delete with burn, reload.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** week stepping; update README (folders, colours, hours, views, scroll, burn, post-its editable only in annotate mode, shortcuts `1`–`4`, `R`), remove obsolete priority text, update the ledger/spec statuses.
- [ ] **Step 4: Run** `npx vitest run`, `npx playwright test`, `npm run test:cov` (≥ 80 %), `npx tsc -b`, `npm run build` → PASS.
- [ ] **Step 5: Commit** `feat: step week views one week at a time and document tanda 2`.
