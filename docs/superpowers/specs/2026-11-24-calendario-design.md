# Calendario Zoe — diseño

Fecha: 2026-11-24 · Estado: borrador para aprobación (construido; la tanda 2 lo extiende, ver `2026-11-25-tanda2-design.md`, y reemplaza prioridades, calor por carga y mes en rejilla única)

Convención: lo que el usuario decidió está escrito sin marca. Lo que decidí yo
(el asistente) lleva **[mi decisión]** y puede cambiarse.

## 1. Intención y por qué

Una web personal para **planificar el día a día** y **guardar eventos y tareas
pendientes** en un calendario. Lo más importante, por encima de la cantidad de
funciones, es que sea **muy visual, agradable y fluida de usar**: la interfaz es
el producto.

El calendario es la pantalla. No hay una "app con un calendario dentro".

## 2. Objetivos, no-objetivos, anti-objetivos

**Objetivos**
- Calendario mensual que ocupa **toda la pantalla**, sin paneles fijos.
- Crear tareas/eventos, finalizarlos, moverlos entre días y ordenarlos por prioridad (reemplazado por carpetas, tanda 2 §3).
- Ver los detalles importantes (hora, título, descripción) **desde la vista general**
  en los días con contenido.
- Sensación de calidad: animaciones suaves, respuesta inmediata, estética coherente.

**No-objetivos (por ahora)** — **[mi decisión]**
- Cuentas, sincronización entre dispositivos, servidor.
- Vistas de semana y de día completas (la barra superior puede mostrar el selector
  como futuro, pero el MVP es solo mes + día expandido).
- Recordatorios/notificaciones, repetición de eventos, importar/exportar calendarios.
- Optimización móvil. Debe ser desktop-first y no romperse en pantallas pequeñas.

**Anti-objetivos (lo que lo haría fracasar aunque funcione)**
- Que se vea infantil, caricaturesco o recargado de ornamento. (El usuario rechazó
  explícitamente lo élfico/Art Nouveau y lo hobbit "de cuento".)
- Que desperdicie espacio con cabeceras, márgenes o paneles grandes.
- Que haya superposición entre días (rechazada explícitamente).
- Que se sienta lento o con animaciones que estorban.

## 3. Decisiones del usuario (resumen de lo acordado)

- **Pantalla completa:** el calendario ocupa todo; barra superior mínima (flechas,
  mes/año, selector de vista) y bandeja inferior mínima, ambas pegadas a los bordes.
- **Detalle de tarea:** al tocar una tarea se abre un **globo flotante** junto a ella
  (con "finalizar").
- **Detalle de día:** al tocar el **número/celda del día**, el día se **expande al
  centro** con animación y muestra todo lo de ese día.
- **Pendientes sin fecha:** una **bandeja inferior** mínima, pegada al borde, de
  la que se arrastran tareas a un día.
- **Prioridad (reemplazado por carpetas, tanda 2 §3):** cada tarea se pinta **con el color de su prioridad en toda su
  superficie** (alta = rojo ladrillo, media = ámbar, baja = verde musgo).
- **Días ocupados ganan espacio, los vacíos se encogen**, **sin superponer**.
  Las filas y columnas se reparten el espacio según su contenido.
- **Descripciones largas:** la celda se extiende sobre días vacíos contiguos de la
  misma fila (hasta 2) para mostrar la descripción completa, **sin tapar nunca un
  día que tenga tareas**.
- **Calor por carga:** los días más cargados se tiñen de un rojo terroso, dentro de
  la paleta, cuanto más pesados.
- **Estética:** realista y seria, no infantil. Fondo de **bosque verde** y celdas de
  **pergamino claro** (más claro que el primer intento oscuro, a petición del
  usuario), con latón y tipografía de imprenta antigua. Sujeta a ajustes de detalle
  más adelante. El prototipo de referencia (sección 8) es la **fuente de verdad
  visual y de comportamiento**: ante duda, manda lo que muestra, y los valores
  numéricos del documento salen de él.

## 4. Enfoques considerados

| | Enfoque | Cuándo conviene | Contra |
|---|---|---|---|
| 1 | **React + Vite + TypeScript**, Motion (animación), dnd-kit (arrastre), datos locales | UI muy interactiva, mucho control visual y de animación | Más piezas que HTML plano |
| 2 | HTML/CSS/JS puros | Cero herramientas | Arrastre y animaciones del globo/día expandido a mano; frágil |
| 3 | Svelte | Animaciones nativas excelentes | Ecosistema de arrastre más chico |

**Elegido: 1** **[mi decisión]**, porque el valor está en la fluidez del arrastre y
las animaciones, y ahí el ecosistema de React es más sólido.

## 5. Stack **[mi decisión]**

- React + Vite + TypeScript; despliegue como sitio estático.
- `motion` (Framer Motion) para animaciones; `@dnd-kit` para arrastrar.
- `date-fns` (locale `es`), semana empieza en **lunes**.
- Persistencia en `localStorage` detrás de una **interfaz de almacenamiento**
  (`load()/save()`), para poder cambiar a IndexedDB o a un backend sin tocar la UI.
- Pruebas: Vitest + Testing Library (unitarias/integración) y Playwright (E2E de los
  flujos críticos). Meta de cobertura 80 %.
- CSS con variables para la paleta; sin librería de componentes.

## 6. Modelo de datos **[mi decisión]**

Una sola entidad `Item`:

```
Item { id, title, note?, date: 'YYYY-MM-DD' | null, time?: 'HH:mm',
       priority: 'high' | 'medium' | 'low', done: boolean, createdAt }
```

- `date = null` → vive en la **bandeja de pendientes**.
- "Evento" = item con `time`; "tarea" = item sin hora. Mismo tratamiento visual y
  mismas acciones. Si más adelante hace falta distinguirlos, se añade `kind`.
- El orden dentro de un día es: **prioridad (reemplazado por carpetas, tanda 2 §3) (alta primero) → hora → creación**.

## 7. Comportamiento

**Vista mensual (única vista del MVP)**
- Rejilla de 6 filas × 7 columnas; los días de meses vecinos se muestran atenuados
  y **también pueden contener items** **[mi decisión]**.
- Barra superior de ~28 px: flechas de mes, "Mes Año", selector de vista (solo
  informativo en el MVP). Fila de nombres de día de ~14 px. Bandeja inferior de ~26 px.
- Día de hoy resaltado (borde ámbar y brillo) con etiqueta "hoy".

**Reparto de espacio (algoritmo de layout)**
- Cada fila recibe un peso proporcional a la altura que necesita su celda más
  exigente (títulos + líneas de descripción estimadas); filas sin items pesan poco.
- Cada columna recibe un peso mayor si contiene algún item.
- Una celda con descripción larga (> ~70 caracteres) y días vacíos a su derecha, en
  la misma fila, se extiende (`grid-column: span`) hasta 2 días; las celdas cubiertas
  se ocultan. Si el siguiente día tiene items, no se extiende.
- Cambios de pesos se animan (~0,5 s), sin saltos bruscos.
- Los valores del prototipo de referencia (0,5 + n·0,45 para filas; 1,45 vs 1 para
  columnas) son un punto de partida, no un requisito.

**Calor**
- `carga = Σ peso(prioridad (reemplazado por carpetas, tanda 2 §3))` con alta 1,4 / media 1 / baja 0,7; `calor = min(1, carga/3,4)`.
- Color de celda = mezcla de pergamino y rojo terroso según `calor`; sobre ~0,55 el
  texto pasa a crema para mantener contraste. Items finalizados **no cuentan**.

**Tareas**
- Crear: botón "+" en la barra superior, doble clic en un día, y tecla `N`; abre el
  formulario en el globo/día expandido. Campos: título, nota, fecha, hora, prioridad (reemplazado por carpetas, tanda 2 §3).
  **[mi decisión]** La nota admite hasta **1 000 puntos de código**: el formulario muestra el
  contador "N/1000" y corta de inmediato lo que se pega de más; crear y editar (reductor)
  también la cortan. Lo ya guardado se conserva tal cual al cargar, y **nunca se corta una nota
  ya larga al guardar**: el límite efectivo de `update` (y del formulario) es el mayor entre
  1 000 y la longitud de la nota guardada, así que editarla no la recorta, solo impide alargarla
  (el contador muestra "N/<esa longitud>" y un aviso lo explica); crear sigue limitando a 1 000.
- Tocar una tarea → **globo** anclado a ella: título, hora, prioridad (reemplazado por carpetas, tanda 2 §3), nota completa,
  "Finalizar", editar, borrar. Se cierra al hacer clic fuera o con `Esc`. **[mi decisión]**
  Bajo el título muestra la fecha completa de la tarea o "Sin fecha"; el borrado pide
  confirmación con "Sí, borrar" y un botón "Cancelar" visible (además de `Esc`, que cierra
  el globo sin borrar). Al fallar la validación del formulario, el foco va al primer campo
  inválido. "Hoy" se refresca solo a medianoche y al volver a una pestaña dormida.
- Finalizar → la tarea se tacha, se atenúa y salen brasas; deja de contar para el calor.
- Mover: arrastrar entre días y desde/hacia la bandeja. Cambiar prioridad (reemplazado por carpetas, tanda 2 §3): en el globo
  y arrastrando entre grupos de prioridad dentro del día expandido **[mi decisión]**.
- Día expandido: la celda crece al centro de la pantalla con animación y lista todo,
  agrupado/ordenado por prioridad (reemplazado por carpetas, tanda 2 §3), con alta rápida de nuevas tareas.

## 7b. Reglas de detalle **[mi decisión, tras la revisión del constructor]**

**Layout**
- Se implementa con CSS grid y pesos `fr` calculados en JS; el peso de una fila es
  función de las **líneas de texto estimadas** (no del número de items).
- "Día vacío" = sin ningún item (los finalizados cuentan como items). Los días de
  meses vecinos se tratan como días normales.
- La extensión por descripción larga es **solo hacia la derecha**, dentro de la
  misma fila, evaluada de izquierda a derecha: la primera celda en reclamar un día
  vacío se lo queda.
- **Crecimiento vertical (decidido por el usuario):** si la fila es más alta de lo
  que una celda necesita (porque otro día de la fila pide más), las tareas de esa
  celda crecen **dentro de su propia celda** hasta mostrar su descripción completa.
  No se extiende sobre días de filas inferiores ni cambia el tamaño de otras celdas.
  Orden de recursos para mostrar una descripción larga: primero crecer dentro de la
  celda, después extenderse a la derecha sobre días vacíos.
- Hay un tamaño mínimo por celda con items (suficiente para ver el número y el
  título de al menos un item); las filas con items nunca bajan de ahí.
- Siempre 6 filas.

**Desbordamiento:** si una celda no puede mostrar todos sus items, muestra los de
mayor prioridad (reemplazado por carpetas, tanda 2 §3) que quepan y un indicador "+N más". Tocarlo abre el día expandido.
No hay scroll dentro de las celdas.

**Gestos**
- Un clic en una celda (o en su número) **expande el día**. No hay doble clic.
- Crear: botón "+" de la barra superior, tecla `N`, y botón "+" dentro del día
  expandido. El formulario siempre aparece **dentro del día expandido**; la fecha por
  defecto es el día expandido si lo hay, si no hoy. En la bandeja hay un "+" que crea
  un item **sin fecha** (la fecha es opcional en el formulario).
- Arrastre: se puede soltar sobre cualquier celda visible y sobre la bandeja. Una
  celda extendida cuenta como su propio día; las celdas ocultas por la extensión no
  son destino. No existe orden manual: el orden es siempre calculado (sección 6).
  Dentro del día expandido, arrastrar entre grupos de prioridad (reemplazado por carpetas, tanda 2 §3) cambia la prioridad.
  Desde el día expandido no se arrastra a otros días (se cierra y se arrastra en la
  rejilla).
- Bandeja: se desplaza en horizontal si hay muchos chips.
- Finalizar se puede **deshacer** con el mismo botón. Los finalizados permanecen en su
  día, atenuados y al final de la lista del día; se pueden mover y borrar.

**Teclado:** la rejilla usa *roving tabindex* y es **una sola parada de `Tab`**: flechas
mueven entre días, `Enter` expande, `Esc` cierra globo o día expandido. Los bloques de tarea
y "+N más" de la celda que es la parada (la enfocada) llevan `tabindex=0`, de modo que `Tab`
recorre las tareas visibles de ese día y `M` + flechas + `Espacio` las mueve a cualquier día o
a la bandeja; los de los demás días llevan `tabindex=-1` (enfocables por clic y por código) y
no añaden paradas. Dentro del día expandido las tareas también son paradas, `Enter`/`Espacio`
abren su globo y `M` cambia la prioridad (reemplazado por carpetas, tanda 2 §3). La bandeja es otra única parada con *roving tabindex* entre sus chips
(←/→/Inicio/Fin; `Enter` abre el globo). Los marcos de post-it fuera del modo anotar
conservan una parada cada uno. La alternativa de teclado al arrastre
(mover item a otro día) se diseña en la implementación.

**Despliegue:** sitio estático con `base` relativa; sin host fijado todavía.

## 8. Dirección visual

Referencia: `reference/prototype-v3-throwaway.html` — **prototipo desechable**: sirve
para ver el look, el reparto de espacio y las interacciones; no se reutiliza su código.

- **Fondo:** verde bosque, degradado con luz cálida desde arriba a la izquierda,
  viñeta suave y grano de película (ruido SVG). Sin ornamentos de enredadera ni
  luciérnagas.
- **Celdas:** pergamino cálido (`#e2d4ad`), borde fino, sombra interior ligera; se
  mezclan hacia `#b24a38` según el calor. Días vacíos más apagados y pequeños.
- **Cercanía de la fecha (mezclada con el calor):** un día con tareas sin terminar se enrojece
  más cuanto más cerca está su fecha. `proximity` (0..1) interpola linealmente entre los
  puntos (0 días, 1), (1, 0,75), (7, 0,35), (21, 0): vencida y hoy valen 1, desde 21 días
  vale 0, y un día sin tareas sin terminar vale 0. El calor mostrado es la suma saturada
  `min(1, carga + 0,5 · proximity)` (`effectiveHeat`): la carga sigue contando y más cerca
  nunca es menos rojo. El color pasa por `heatColors` como siempre (AA en los dos extremos
  del degradado, también en otros meses). Para no depender solo del color, el nombre
  accesible de la celda añade "vencida", "vence hoy", "vence mañana" o "vence en N días".
- **Prioridad (reemplazado por carpetas, tanda 2 §3) (relleno de toda la tarea):** alta `#9a3329`, media `#d9a23c`, baja `#4d6e3a`.
- **Acentos:** latón `#c9a85c`/`#ecd391`; hoy en ámbar `#f0a73a` con brillo.
- **Tipografía:** *Lora* (400, 500, 600 y cursiva 400; subsets latin y latin-ext por tildes y
  ñ) para todo el texto de lectura y de interfaz menor de 20 px: títulos de tarea, notas,
  formularios, globos, bandeja, panel del día, días de la semana y barra superior. *IM Fell
  English* se queda solo en las cabeceras (mes, título del globo, título del día) y en los
  números de los días, donde el acento de imprenta antigua no daña la lectura (revisado a
  ojo en `reference/screenshots/typography-lora.jpg`). Los dos nombres viven solo en
  `theme.css` (`--font-body`, `--font-display`); ningún texto baja de 12 px. (Servirlas
  localmente, no desde un CDN.) Sustituye a *Cormorant Garamond*, de x-height pequeña y poco
  legible a tamaños de celda.
- **Globo de detalle:** pergamino claro con sombra profunda; botón verde "Dar por cumplida".
- **Bandeja inferior:** tira de madera cálida con filo de latón, chips con el color
  de prioridad (reemplazado por carpetas, tanda 2 §3).
- **Movimiento:** transiciones de 200–500 ms con easing suave; respetar
  `prefers-reduced-motion`. Un botón de 24 px al final de la barra superior (visible también
  en modo anotar, tras la tira del pincel) cicla "sistema / activadas / desactivadas" y se
  guarda en `calendario-zoe:prefs:v1` (validado con zod; si falta, está dañado o el
  almacenamiento no está disponible, se sigue al sistema sin avisos). La elección vive en
  `<html data-motion>`: `src/styles/motion.css` apaga transiciones y animaciones con
  `data-motion="off"` o con el sistema reducido salvo `data-motion="on"`, y
  `prefersReducedMotion()` (`src/prefs/motion.ts`, único) lee el mismo atributo.
- **Contraste y foco (ajustes de la Tarea 11):** la atenuación por `opacity` no puede
  mantener AA (a 0,45 el texto tinta sobre un día cálido queda en ~2:1 y ni con 0,99 llega
  a 4,5). Cambios mínimos: (1) los días de otros meses se atenúan mezclando su color de
  fondo un 40 % hacia el verde del bosque (`#4a6a40`) y recalculando el texto con
  `heatColors`, sin `opacity`; (2) las tareas finalizadas en la rejilla usan el mismo
  pergamino apagado `#cdbd91` con texto tinta que las del cajón, con la prioridad (reemplazado por carpetas, tanda 2 §3) como
  franja izquierda de 4 px, sin `opacity`; (3) el foco visible es un anillo de dos tonos
  (línea tinta + banda latón `#ecd391`, interior en celdas, bloques y fichas) para que al
  menos un tono llegue a 3:1 sobre pergamino, oro, rojo y verde; (4) con
  `prefers-reduced-motion` se desactivan transiciones y animaciones (`transition: none`,
  `animation: none`), no solo se acortan. Verificado en `src/ui/contrast.test.ts` con los
  tokens reales de `theme.css`.
  Ronda 1: el AA se exige en los dos extremos del degradado de la celda (base y base
  aclarada un 14 %, esquina superior izquierda donde van el número y "hoy"); los fondos
  cálidos con texto crema se oscurecen lo mínimo necesario (heat 0,6 a 0,7 y los mismos
  de otros meses). Las tareas finalizadas llevan además un filo de tinta de 1 px junto a
  la franja, para que la prioridad (reemplazado por carpetas, tanda 2 §3) media (oro sobre pergamino, 1,2:1) se distinga.

## 9. Restricciones de calidad

- Contraste de texto AA en todas las combinaciones de prioridad (reemplazado por carpetas, tanda 2 §3) y calor.
- Todo utilizable con teclado (navegar días, abrir/cerrar globo, finalizar, mover), con una
  parada de `Tab` para la rejilla (más las tareas de la celda enfocada) y otra para la bandeja
  (no una por tarea de todo el mes).
- Estados vacíos, errores de almacenamiento y datos corruptos manejados sin pérdida
  silenciosa (aviso claro; no sobrescribir datos ilegibles).
- Sin secretos ni servicios externos en el MVP; fuentes locales.

## 10. Lo que queda al constructor

Estructura de carpetas y componentes, nombres, detalles exactos de animación,
cómo resolver el cálculo de líneas de texto (estimación vs. medición), accesibilidad
del arrastre (alternativa por teclado), y la estrategia de pruebas dentro de las metas
indicadas.

## 11. Anotaciones: pincel y post-its (añadido el 2026-11-24)

Decidido por el usuario: se puede **anotar encima del calendario** con un pincel para
hacer dibujos y con **post-its**. Se ejecuta después del MVP (Tasks 13–16 del plan).

- **Anclaje:** al **mes**. Cada mes tiene su propia capa; al volver a un mes se ve lo
  que se anotó en él. Las posiciones son relativas (0–1) al área de la rejilla, así que
  se adaptan al tamaño de la ventana.
- **Modo anotar:** botón en la barra superior (y tecla `A`). Mientras está activo se
  dibuja y no se interactúa con días ni tareas; `Esc` siempre sale.
- **Pincel:** colores (tinta, rojo terroso, verde musgo, latón), tres grosores, **goma**
  y **deshacer/rehacer**.
- **Post-its:** libres y arrastrables, de varios colores (ámbar, musgo, arcilla),
  redimensionables.
- **Descartado por el usuario:** convertir un post-it en tarea (y al revés). Los
  post-its y las tareas son independientes.

**[mi decisión]**
- La goma borra **trazos completos**, no píxeles.
- Un post-it admite hasta 500 caracteres.
- Persistencia en `localStorage` con las mismas garantías que los items (respaldo, aviso,
  sin pérdida silenciosa), una clave por mes.
- Las anotaciones se pintan por encima de la rejilla y por debajo del globo de tarea y del
  día expandido; fuera del modo anotar los post-its siguen visibles y editables.
- Pantalla táctil: soportada mediante *pointer events*.

## 12. Preguntas abiertas (sin cambio de comportamiento)
Pendientes de decisión o de revisión humana; no se implementan hasta resolverlas.
- **Fechas que se enrojecen al acercarse** *(Resuelto)*: opción (a), mezclar con el calor por
  carga; ver la regla en el §8.
- **Cuatro aspectos visuales nunca revisados a ojo:** las celdas de otro mes atenuadas, las
  tareas finalizadas apagadas, la animación de apertura del día expandido y las capturas de
  referencia.
- **Paradas de `Tab` en meses cargados** *(Resuelto parcialmente)*: la rejilla y la bandeja son
  una parada cada una, más las tareas de la celda enfocada (ver §7 y §9); mover con `M` a otro
  día sigue disponible desde la rejilla. Siguen siendo una parada por post-it fuera del modo
  anotar; a revisar con uso real.

