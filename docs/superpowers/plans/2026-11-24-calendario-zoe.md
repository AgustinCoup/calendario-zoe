# Calendario Zoe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una web de calendario mensual a pantalla completa, con tareas/eventos que se crean, finalizan, mueven y ordenan por prioridad, con una estética sombría-realista de bosque y pergamino.

**Architecture:** SPA estática React. Un núcleo de dominio puro (fechas, orden, calor, layout) cubierto por pruebas unitarias; un store con reducer y una capa de almacenamiento intercambiable; componentes que solo pintan lo que el dominio calcula. El reparto de espacio es CSS grid con pesos `fr` calculados en JS.

**Tech Stack:** React, Vite, TypeScript, `motion`, `@dnd-kit/core`, `date-fns` (locale `es`), `zod`, `@fontsource/im-fell-english`, `@fontsource/cormorant-garamond`, Vitest + Testing Library, Playwright. Versiones: las estables vigentes al ejecutar.

**Spec:** `docs/superpowers/specs/2026-11-24-calendario-design.md` (la referencia visual y de comportamiento es `docs/superpowers/specs/reference/prototype-v3-throwaway.html`; es desechable: se lee, no se reutiliza su código).

## Global Constraints

- Semana empieza en **lunes**; textos y fechas en español (`es`). Rejilla siempre **6 filas × 7 columnas**.
- Alturas fijas: barra superior **28 px**, fila de nombres de día **14 px**, bandeja inferior **26 px**; márgenes del app **5 px**; sin scroll en la pantalla ni dentro de celdas.
- Orden dentro de un día: prioridad (alta → media → baja) → hora (sin hora al final) → `createdAt`; los finalizados siempre al final.
- Calor: pesos alta **1,4** / media **1** / baja **0,7**; `calor = min(1, carga/3,4)`; los finalizados no cuentan; sobre **0,55** el texto pasa a crema.
- Layout: descripción larga **> 70** caracteres; una celda se extiende solo a la derecha, hasta **2** días vacíos extra, evaluando de izquierda a derecha; tarea = `1,1 + líneas·0,75`; líneas = `ceil(len / (30·span))`; fila = `0,5 + necesidad·0,45` (fila sin items `0,45`); columna `1,45fr` si tiene items, si no `1fr`; transición de pesos ~0,5 s.
- Paleta: pergamino `#e2d4ad`, rojo terroso `#b24a38`, vacío `#d3c59f`; prioridad alta `#9a3329`, media `#d9a23c`, baja `#5f8446`; latón `#c9a85c`/`#ecd391`; hoy `#f0a73a`; tinta `#2b2114`; crema `#f6ecd0`.
- Tipografía: *IM Fell English* (títulos, números) y *Cormorant Garamond* (texto), servidas localmente (sin CDN).
- Movimiento: 200–500 ms con easing suave; respetar `prefers-reduced-motion`.
- Persistencia solo en `localStorage` tras la interfaz `ItemStorage`. Sin servicios externos, sin secretos. Desktop-first sin romperse en pantallas pequeñas.
- Contraste de texto AA en todas las combinaciones de prioridad y calor. Todo operable con teclado.
- Cobertura mínima **80 %**. Commits convencionales (`feat:`, `test:`, `chore:`…).

## Review Focus

Cada línea tiene su prueba en la tarea indicada.

1. **Fechas locales, no UTC** (a las 23:30 locales "hoy" sigue siendo hoy; cambio de horario): Task 2.
2. **Títulos hostiles**: vacío/solo espacios (rechazado), 300 caracteres sin espacios, emojis y `<img onerror>` (se muestra como texto): Task 7.
3. **Almacenamiento roto**: JSON corrupto, `localStorage` no disponible o lleno, datos de versión desconocida; no se pierde nada en silencio: Task 4.
4. **Día con 20 items**: no desborda la celda, muestra "+N más": Task 5.
5. **Ventana muy pequeña / redimensionada**: sin excepciones ni solapes entre días: Task 11.

## Estructura de archivos

```
src/
  domain/    types.ts  dates.ts  order.ts  heat.ts  layout.ts      (puro, sin React)
  storage/   itemStorage.ts                                         (zod + localStorage)
  state/     itemsReducer.ts  useItems.ts
  ui/        App.tsx TopBar.tsx MonthGrid.tsx DayCell.tsx TaskBlock.tsx
             TaskPopover.tsx ItemForm.tsx DayExpanded.tsx Tray.tsx StorageBanner.tsx
  dnd/       resolveDrop.ts  DndShell.tsx
  styles/    theme.css  base.css
e2e/         *.spec.ts
```

---

### Task 1: Andamiaje y tema

**Files:**
- Create: `package.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`, `src/styles/theme.css`, `src/styles/base.css`, `src/ui/App.test.tsx`, `.gitignore`
- Conserva `docs/` y `.git`.

**Interfaces:**
- Produces: variables CSS en `theme.css` (`--parch`, `--warm`, `--empty`, `--hi`, `--md`, `--lo`, `--brass`, `--brass2`, `--today`, `--ink`, `--cream`, `--font-display`, `--font-text`, `--bar-h: 28px`, `--dow-h: 14px`, `--tray-h: 26px`); componente `App`; scripts `test`, `test:cov`, `e2e`, `build`.

- [ ] **Step 1: Test que falla** — `App.test.tsx`: `renders the month title and the tray strip` (afirma que aparece el texto "Pendientes" y un elemento con rol `grid`).
- [ ] **Step 2: Ejecutar** `npx vitest run` → FAIL (no existe `App`).
- [ ] **Step 3: Crear el proyecto** con la plantilla Vite `react-ts` en la raíz (sin tocar `docs/`), instalar dependencias del stack, configurar Vitest (`jsdom`, cobertura v8, umbral 80 %), Playwright (`webServer` = `vite preview`), `base: './'`. `theme.css` con los valores de la sección *Global Constraints*; importar las fuentes `@fontsource` en `main.tsx`. `App` renderiza por ahora barra, `role="grid"` vacío y bandeja.
- [ ] **Step 4: Ejecutar** `npx vitest run` y `npm run build` → PASS.
- [ ] **Step 5: Commit** `chore: scaffold vite react-ts app with theme tokens`.

### Task 2: Dominio de fechas, orden y calor

**Files:**
- Create: `src/domain/types.ts`, `src/domain/dates.ts`, `src/domain/order.ts`, `src/domain/heat.ts`
- Test: `src/domain/dates.test.ts`, `order.test.ts`, `heat.test.ts`

**Interfaces:**
- Produces:
  - `type Priority = 'high'|'medium'|'low'`; `type DateKey = string` (`YYYY-MM-DD`);
    `interface Item { id: string; title: string; note?: string; date: DateKey|null; time?: string; priority: Priority; done: boolean; createdAt: number }`
  - `monthGrid(year: number, monthIndex: number): DateKey[]` (42 claves, empieza en lunes)
  - `isInMonth(key: DateKey, year: number, monthIndex: number): boolean`
  - `toDateKey(d: Date): DateKey` y `todayKey(now?: Date): DateKey` (siempre fecha **local**)
  - `shiftMonth(m: {year:number; monthIndex:number}, delta: number): {year:number; monthIndex:number}`
  - `sortItems(items: Item[]): Item[]` (no muta)
  - `PRIORITY_WEIGHT: Record<Priority, number>` y `heatOf(items: Item[]): number`

- [ ] **Step 1: Tests que fallan** (nombres y aserciones):
  - `monthGrid(2026, 10)` tiene longitud 42, `[0] === '2026-10-26'` y contiene `'2026-11-30'`.
  - `monthGrid(2024, 1)` incluye `'2024-02-29'`.
  - `todayKey(new Date(2026, 10, 24, 23, 30))` es `'2026-11-24'` (Review Focus 1); `toDateKey(new Date(2026, 2, 29, 0, 30))` es `'2026-03-29'`.
  - `shiftMonth({year:2026, monthIndex:11}, 1)` → `{year:2027, monthIndex:0}`.
  - `sortItems`: alta antes que media; misma prioridad ordena por hora, sin hora al final, luego `createdAt`; un item `done` alta va después de uno media no finalizado; el array original no cambia.
  - `heatOf([])` = 0; una alta = `1.4/3.4`; tres altas = 1 (tope); un finalizado aporta 0.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** las funciones con `date-fns` solo para formateo; las claves se construyen con `getFullYear/getMonth/getDate` locales, nunca con `toISOString`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add date, ordering and heat domain logic`.

### Task 3: Motor de layout

**Files:**
- Create: `src/domain/layout.ts`
- Test: `src/domain/layout.test.ts`

**Interfaces:**
- Consumes: `Item` (Task 2).
- Produces:
  - `estimateLines(note: string|undefined, span: number): number` (`ceil(len/(30·span))`, mínimo 1 si hay nota, 0 si no)
  - `interface Layout { rowWeights: number[]; colWeights: number[]; spans: number[]; hidden: boolean[] }` (los arrays `spans`/`hidden` tienen una entrada por celda)
  - `computeLayout(cells: Item[][], cols = 7): Layout` — `cells` son los items de cada celda en orden de rejilla.

- [ ] **Step 1: Tests que fallan:**
  - rejilla vacía → todas las filas `0.45`, columnas `1`, spans `1`, nada oculto.
  - celda con nota de 71 caracteres y dos vecinas vacías a la derecha → `spans[i] === 3`, `hidden[i+1] === hidden[i+2] === true`.
  - la celda siguiente tiene un item → no se extiende (`spans[i] === 1`).
  - no cruza de fila (celda en la columna 6 con nota larga → `spans === 1`).
  - dos celdas largas separadas por un solo vacío: la izquierda lo reclama, la derecha no se extiende.
  - nota de exactamente 70 caracteres → no se extiende.
  - una celda con un item finalizado cuenta como no vacía.
  - peso de fila con dos items de nota corta > peso de fila con uno; columna con items `1.45`, sin items `1`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `computeLayout`** siguiendo la sección *Reglas de detalle* del spec y las constantes de *Global Constraints* (extensión izquierda→derecha, máximo 2 vacíos extra, líneas calculadas con el `span` ya resuelto).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add space-allocation layout engine`.

### Task 4: Almacenamiento y store

**Files:**
- Create: `src/storage/itemStorage.ts`, `src/state/itemsReducer.ts`, `src/state/useItems.ts`, `src/ui/StorageBanner.tsx`
- Test: `src/storage/itemStorage.test.ts`, `src/state/itemsReducer.test.ts`, `src/state/useItems.test.tsx`

**Interfaces:**
- Consumes: `Item` (Task 2).
- Produces:
  - `type LoadResult = {status:'ok'; items: Item[]} | {status:'empty'} | {status:'corrupt'; raw: string} | {status:'unavailable'}`
  - `interface ItemStorage { load(): LoadResult; save(items: Item[]): {ok:true}|{ok:false; reason:'quota'|'unavailable'}; backupCorrupt(raw: string): void }`
  - `createLocalItemStorage(storage?: Storage, key = 'calendario-zoe:items:v1'): ItemStorage` (valida con zod; `version` envuelve los datos)
  - `type ItemDraft = Omit<Item,'id'|'createdAt'|'done'>`; `createItem(draft: ItemDraft, id = crypto.randomUUID(), now = Date.now()): Item`
  - `type Action = {type:'add'; item: Item} | {type:'update'; id: string; patch: Partial<Omit<Item,'id'|'createdAt'>>} | {type:'remove'; id: string} | {type:'toggleDone'; id: string} | {type:'moveTo'; id: string; date: DateKey|null} | {type:'setPriority'; id: string; priority: Priority}`
  - `itemsReducer(state: Item[], action: Action): Item[]` (inmutable)
  - `useItems(storage: ItemStorage): { items: Item[]; dispatch: (a: Action) => void; storageIssue: null|'corrupt'|'unavailable'|'quota'; startFresh: () => void }`

- [ ] **Step 1: Tests que fallan:**
  - `load` con JSON inválido → `{status:'corrupt'}` y el texto crudo queda guardado por `backupCorrupt` bajo una clave de respaldo (Review Focus 3).
  - `load` con un item sin `title`, o `version` desconocida → `corrupt`; `Storage` que lanza al leer → `unavailable`.
  - `save` con `setItem` que lanza `QuotaExceededError` → `{ok:false, reason:'quota'}`.
  - reducer: `toggleDone` dos veces vuelve al estado original; `moveTo` con `null` manda a la bandeja; el estado de entrada nunca se muta.
  - `useItems`: con datos corruptos, `storageIssue === 'corrupt'`, **no se escribe** nada en `localStorage` hasta llamar `startFresh()`; tras él, guardar vuelve a funcionar y el respaldo sigue ahí.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** con esquema zod `{version: 1, items: Item[]}`; `useItems` carga una vez, guarda tras cada acción salvo mientras haya `corrupt`. `StorageBanner` muestra aviso claro y el botón "Empezar de cero" (solo para `corrupt`).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add resilient item storage and store`.

### Task 5: Rejilla mensual y celdas

**Files:**
- Create: `src/ui/TopBar.tsx`, `src/ui/MonthGrid.tsx`, `src/ui/DayCell.tsx`, `src/ui/TaskBlock.tsx`, `src/ui/useFitCount.ts`
- Modify: `src/ui/App.tsx`, `src/styles/base.css`
- Test: `src/ui/MonthGrid.test.tsx`, `src/ui/DayCell.test.tsx`

**Interfaces:**
- Consumes: `monthGrid`, `isInMonth`, `todayKey`, `shiftMonth`, `sortItems`, `heatOf`, `computeLayout`, `Item`.
- Produces:
  - `<TopBar month={{year,monthIndex}} onShift={(d:number)=>void} onCreate={()=>void} />`
  - `<MonthGrid month items={Item[]} onOpenDay={(k:DateKey)=>void} onOpenTask={(id:string, anchor:HTMLElement)=>void} />`
  - `<DayCell dateKey inMonth isToday items spanCols hidden heat fitCount onOpenDay onOpenTask />` (`role="gridcell"`, `data-date`)
  - `useFitCount(ref: RefObject<HTMLElement>, itemCount: number): number` (cuántos items caben, con `ResizeObserver`)
  - `<TaskBlock item onOpen />` pinta toda la superficie con el color de prioridad, hora + título + nota completa si cabe.

- [ ] **Step 1: Tests que fallan:**
  - la rejilla del 2026-11 renderiza 42 celdas con `data-date` de `2026-10-26` a `2026-12-06`; las de otros meses llevan clase `off`.
  - la celda de hoy tiene la etiqueta "hoy".
  - un día con una alta y dos medias tiene `--heat` entre 0 y 1 y clase `heavy` si `heat > 0.55`; los finalizados no suben el calor.
  - celda con 20 items y `fitCount = 3` muestra 3 `TaskBlock` y un botón "+17 más" que llama `onOpenDay` (Review Focus 4).
  - clic en la celda llama `onOpenDay(dateKey)`; clic en una tarea llama `onOpenTask` y **no** `onOpenDay`.
  - el bloque de una tarea `high` usa la variable `--hi` como fondo.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** con CSS grid: `gridTemplateRows`/`Columns` desde `computeLayout`; `grid-column: span N` para celdas extendidas y `display:none` para las ocultas. Fondo con degradado de bosque, luz cálida, viñeta y grano SVG como en el prototipo. Dentro de la celda, los items en flex columna; cuando sobra altura se muestra la nota completa (sin recorte), si no, una línea.
- [ ] **Step 4: Ejecutar** `npx vitest run` → PASS; `npm run build` OK.
- [ ] **Step 5: Commit** `feat: add full-screen month grid with heat and adaptive layout`.

### Task 6: Globo de tarea

**Files:**
- Create: `src/ui/TaskPopover.tsx`, `src/ui/embers.ts`
- Modify: `src/ui/App.tsx`
- Test: `src/ui/TaskPopover.test.tsx`

**Interfaces:**
- Consumes: `Item`, `Action`.
- Produces: `<TaskPopover item anchor={HTMLElement} dispatch onClose onEdit={(item:Item)=>void} />` (`role="dialog"`); `burstEmbers(origin: DOMRect): void` (no hace nada con `prefers-reduced-motion`).

- [ ] **Step 1: Tests que fallan:**
  - muestra título, hora, prioridad y la nota completa.
  - "Dar por cumplida" despacha `toggleDone`; en una tarea finalizada el botón dice "Deshacer".
  - `Esc` y clic fuera llaman `onClose`; clic dentro no.
  - "Borrar" pide confirmación y entonces despacha `remove`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** anclado a la tarea (posición bajo ella, o encima si no cabe), animación de entrada 0,35 s; al finalizar, `burstEmbers` (14 puntos ámbar que suben y se apagan ~1,3 s).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add task popover with finish animation`.

### Task 7: Formulario y flujos de creación

**Files:**
- Create: `src/ui/ItemForm.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/TopBar.tsx`, `src/ui/Tray.tsx` (stub mínimo con "+"), `src/ui/TaskPopover.tsx`
- Test: `src/ui/ItemForm.test.tsx`, `src/ui/App.create.test.tsx`

**Interfaces:**
- Produces: `<ItemForm initial?: Item|ItemDraft defaultDate: DateKey|null onSubmit={(draft:ItemDraft)=>void} onCancel />`; `validateTitle(raw: string): {ok:true; title:string}|{ok:false; error:string}` (recorta espacios, máximo 120 caracteres).

- [ ] **Step 1: Tests que fallan (Review Focus 2):**
  - título vacío o solo espacios → error visible, `onSubmit` no se llama.
  - título de 300 caracteres sin espacios → rechazado con mensaje de máximo 120; uno de 120 pasa.
  - `<img src=x onerror=alert(1)>` y emojis se guardan tal cual y se muestran **como texto** (no existe un `img` en el DOM).
  - la fecha es opcional: vacía → `date: null`.
  - tecla `N` (con foco fuera de un campo de texto) abre el formulario; `+` de la barra también; la fecha por defecto es hoy, o el día expandido si lo hay; el `+` de la bandeja la deja en `null`.
  - editar desde el globo precarga los valores y despacha `update`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** formulario modal ligero (título, nota, fecha, hora, prioridad con tres botones coloreados); `Esc` cancela; foco inicial en título.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add item creation and edit form`.

### Task 8: Día expandido

**Files:**
- Create: `src/ui/DayExpanded.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/MonthGrid.tsx`
- Test: `src/ui/DayExpanded.test.tsx`

**Interfaces:**
- Consumes: `sortItems`, `Item`, `Action`, `ItemForm`.
- Produces: `<DayExpanded dateKey items dispatch onClose originRect={DOMRect} />` (`role="dialog"`, animación con `motion` `layout`/`layoutId` desde la celda al centro); lista agrupada en tres secciones con `data-priority`.

- [ ] **Step 1: Tests que fallan:**
  - lista los items agrupados por prioridad, finalizados al final de su grupo y atenuados.
  - encabezado con la fecha en español ("martes 24 de noviembre").
  - `Esc` y el botón de cerrar llaman `onClose`.
  - el "+" interno abre `ItemForm` con `defaultDate` = ese día.
  - clic en una celda de la rejilla abre el día expandido (prueba en `App`).
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** con fondo atenuado, panel centrado y la animación de crecimiento desde `originRect` (o fundido si hay `prefers-reduced-motion`).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add expanded day view`.

### Task 9: Bandeja de pendientes

**Files:**
- Modify: `src/ui/Tray.tsx`, `src/ui/App.tsx`, `src/styles/base.css`
- Test: `src/ui/Tray.test.tsx`

**Interfaces:**
- Produces: `<Tray items={Item[]} onOpenTask onCreate />` — solo items con `date === null`, ordenados con `sortItems`; scroll horizontal; botón "+" que llama `onCreate`.

- [ ] **Step 1: Tests que fallan:** solo muestra items sin fecha; chips con el color de prioridad; con 40 items el contenedor tiene `overflow-x: auto` y la altura sigue siendo `26px`; clic en un chip llama `onOpenTask`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** la tira de madera con filo de latón pegada al borde y a todo el ancho.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add pending-items tray`.

### Task 10: Arrastrar y soltar

**Files:**
- Create: `src/dnd/resolveDrop.ts`, `src/dnd/DndShell.tsx`
- Modify: `src/ui/MonthGrid.tsx`, `src/ui/DayCell.tsx`, `src/ui/TaskBlock.tsx`, `src/ui/Tray.tsx`, `src/ui/DayExpanded.tsx`
- Test: `src/dnd/resolveDrop.test.ts`, `e2e/drag.spec.ts`

**Interfaces:**
- Produces: `resolveDrop(overId: string, item: Item): Action | null` con ids `day:YYYY-MM-DD`, `tray`, `priority:high|medium|low`; `<DndShell dispatch items>` envuelve la app con `DndContext` (sensores: pointer y teclado).

- [ ] **Step 1: Tests que fallan:**
  - `resolveDrop('day:2026-11-25', item)` → `{type:'moveTo', id, date:'2026-11-25'}`; `'tray'` → `moveTo` con `null`; `'priority:low'` → `setPriority`.
  - soltar sobre el mismo día/prioridad devuelve `null`.
  - un id desconocido devuelve `null`.
  - e2e: arrastrar una tarea del 24 al 26 la mueve; arrastrarla a la bandeja la deja sin fecha; soltar sobre una celda extendida mueve al día propio de esa celda.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** `useDraggable` en `TaskBlock` y chips, `useDroppable` en celdas visibles, bandeja y grupos de prioridad del día expandido (las celdas ocultas por extensión no son destino); `DragOverlay` con el bloque. La alternativa de teclado es el campo de fecha del formulario de edición (accesible desde el globo) más el `KeyboardSensor`.
- [ ] **Step 4: Ejecutar** `npx vitest run` y `npx playwright test e2e/drag.spec.ts` → PASS.
- [ ] **Step 5: Commit** `feat: add drag and drop between days, tray and priorities`.

### Task 11: Teclado, accesibilidad y robustez

**Files:**
- Modify: `src/ui/MonthGrid.tsx`, `src/ui/DayCell.tsx`, `src/styles/base.css`
- Test: `src/ui/keyboard.test.tsx`, `src/ui/contrast.test.ts`, `e2e/small-viewport.spec.ts`

**Interfaces:**
- Consumes: componentes de las tareas 5–10.
- Produces: `roving tabindex` en la rejilla; `contrastRatio(fg: string, bg: string): number` en `src/ui/contrast.ts`.

- [ ] **Step 1: Tests que fallan:**
  - flechas mueven el foco entre días, `Enter` expande, `Esc` cierra globo o día; solo una celda tiene `tabindex=0`.
  - `contrastRatio` ≥ 4,5 para texto tinta sobre pergamino, sobre pergamino con calor 0,5 y crema sobre calor 1; texto de cada prioridad sobre su relleno.
  - con `prefers-reduced-motion` no se crean brasas ni se animan pesos.
  - e2e (Review Focus 5): a 320×480 y al redimensionar de 1440×900 a 600×400 no hay errores en consola, la rejilla sigue con 42 celdas y ninguna celda visible se solapa con otra.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** foco visible con borde latón; ajustar colores si algún contraste falla (cambiando el valor mínimo necesario y anotándolo en el spec).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** `feat: add keyboard navigation and accessibility checks`.

### Task 12: Flujos E2E y cobertura

**Files:**
- Create: `e2e/flows.spec.ts`
- Modify: `vitest.config.ts` (si el umbral no está activo)

- [ ] **Step 1: Escribir** los escenarios: crear una tarea con la tecla `N` y verla en su día; finalizar y deshacer; una nota de 71+ caracteres con vecinas vacías se muestra completa y con un vecino ocupado no tapa su día; recargar la página conserva los datos; datos corruptos muestran el aviso y no se sobrescriben.
- [ ] **Step 2: Ejecutar** `npx playwright test` → todos PASS (arreglar el código, no las pruebas, salvo que el escenario sea incorrecto).
- [ ] **Step 3: Ejecutar** `npm run test:cov` → cobertura ≥ 80 % global.
- [ ] **Step 4: Ejecutar** `npm run build` y revisar visualmente contra el prototipo de referencia.
- [ ] **Step 5: Commit** `test: add e2e flows and enforce coverage threshold`.
