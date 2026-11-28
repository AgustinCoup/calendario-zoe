# Calendario Zoe — Tanda 3: minutos, semanas elásticas, temas, fuentes y animaciones (diseño)

**Estado: diseño aprobado** (nada construido todavía). Revisado por un constructor; sus dudas quedaron resueltas en §6.5, §6.6 y §9.1.

Extiende `2026-11-24-calendario-design.md` y `2026-11-25-tanda2-design.md` (ambos siguen vigentes salvo lo que este documento reemplaza: duración en pasos de 15 min, campo "Duración (min)", celdas de semana con scroll interno y salto a la primera tarea, filas y columnas iguales en semanas, post-its inmóviles fuera del modo anotar, un único tema). Origen: `ideasynotas.md`, "Tanda de ideas y notas #3". **[Usuario]** = decidido por el usuario; **[Mi decisión]** = valor por defecto propuesto y aceptado en la conversación, corregible.

## 1. Intención
Que planificar con horario sea cómodo y legible en cualquier zoom: la vista de semanas muestra siempre todo el día sin scroll, da más lugar a las franjas, días y semanas con más tareas, y el arrastre es tan preciso como el espacio lo permite. Además: cargar horarios sin fricción (hora de fin en vez de minutos tecleados), personalizar el aspecto (tema y fuente) y que todo el movimiento de la página se sienta continuo y amable.

## 2. Objetivos, no-objetivos, anti-objetivos
- **Objetivos:** duración en minutos libres (mín. 5) con campo de hora de fin; formulario sin ningún scroll; hover de tarea sin cortarse; post-its movibles fuera del modo anotar; vistas de semanas sin scroll en ninguna celda, con filas, columnas y horas que crecen según la necesidad; rango de horas Fijo o Ajustado (seleccionable); precisión de arrastre según zoom; dos temas nuevos (oscuro y azulado claro) con todas las verificaciones; selector de fuente independiente del tema; animaciones fluidas (§9).
- **No-objetivos:** más de tres temas, temas creados por el usuario, más de tres fuentes, eventos repetidos, zonas horarias, táctil/móvil como objetivo, editar anotaciones en semanas (sigue §6 de la tanda 2).
- **Anti-objetivos:** perder o reescribir datos existentes; que un tema rompa el contraste AA en cualquier combinación; que las animaciones bloqueen la interacción o ignoren reduced-motion/interruptor; volver a meter scroll (vertical u horizontal) en el formulario o en las celdas de semana; romper teclado/accesibilidad ya logrados (un Tab-stop por rejilla, anuncios de arrastre, foco).

## 3. Duración en minutos y hora de fin **[Usuario: mín. 5 min, hora de fin]**
- `durationMin` pasa a ser **cualquier entero de minutos entre 5 y 1440**, y la tarea no cruza las 24:00 (`start + durationMin ≤ 1440`). `start` sigue siendo `HH:MM` estricto (cualquier minuto). Sin `start` = todo el día; con `start` y sin duración se asume 60 (sin cambios).
- **Datos [Mi decisión]:** el esquema se **afloja** (se quita `multipleOf(15)`, `min` pasa a 5); el documento sigue en `version: 2` porque todo documento v2 existente sigue siendo válido. Una pestaña abierta con la versión vieja que lea una duración nueva (p. ej. 37) la tomará por corrupta y, por la regla vigente, no sobrescribe nada: aceptable.
- Constantes: `DURATION_MIN_MIN = 5` (mínimo de datos y del formulario) separada de los pasos de arrastre (§6.6). `clampDuration`, `latestStartMin` (= 23:55) y el redimensionado se reescriben sobre el paso que corresponda en vez de 15 fijo.
- **Formulario [Usuario]:** el campo "Duración (min)" se reemplaza por **"Hora de fin"** (`type="time"`), junto a **"Hora de inicio"**. Reglas:
  - Fin vacío con inicio ⇒ 60 min (como hoy). Fin sin inicio ⇒ error en el inicio ("La hora de fin necesita una hora de inicio").
  - Fin ≤ inicio ⇒ error "La hora de fin debe ser posterior al inicio"; fin − inicio < 5 ⇒ "La tarea dura al menos 5 minutos". El fin máximo es 24:00, que se escribe como **"00:00" en el campo de fin y significa medianoche del mismo día** (único caso en que fin < inicio es válido; el texto de ayuda lo dice).
  - Al editar una tarea existente, el fin se muestra como `start + durationMin` (24:00 ⇒ 00:00).
  - **[Mi decisión]** Al cambiar el inicio con un fin ya puesto, el fin se corre para conservar la duración (si se pasaría de 24:00, se acota a 24:00); así mover la hora no obliga a retocar el fin.
- **Formulario sin scroll [Usuario]:** una sola columna; la burbuja crece en alto lo necesario para que todo entre sin scroll vertical ni horizontal. **[Mi decisión]** distribución: Título / Nota / Carpeta / Fecha (fila propia) / Inicio + Fin (una fila, campos con `min-width: 0`) / errores / botones. Se quita `overflow-y: auto` y se garantiza que ningún hijo desborde en ancho (`min-width: 0`, `max-width: 100%` en controles). Verificación e2e: en 1280×720 y en el viewport chico existente (`small-viewport.spec.ts`), con las tres fuentes, con todos los errores visibles a la vez y con la nota en su máximo, `scrollHeight ≤ clientHeight` y `scrollWidth ≤ clientWidth` del formulario. Si en el viewport chico no entra con todos los errores, la burbuja ocupa hasta `100vh − 16px` y la nota (textarea) es lo único que se achica (mín. 2 líneas), nunca aparece scroll en el formulario.

## 4. Pulidos
### 4.1 Hover de tarea **[Usuario]**
El desplazamiento `translateX(2px)` del hover deja el borde derecho de la tarea bajo el borde de la celda. **[Mi decisión]** las tareas reservan ese margen: su ancho es `calc(100% − 2px)` (o margen derecho equivalente) donde aplique el efecto (mes, panel del día, franja "todo el día" de semanas, chips de la bandeja si lo tienen), de modo que el desplazado queda entero dentro del contenedor. Los bloques con hora de semanas siguen sin desplazarse (ya es así). Prueba: unitaria de CSS (regla presente) + e2e que mide que el rect de la tarea en hover queda dentro del rect de su celda.

### 4.2 Post-its movibles fuera del modo anotar **[Usuario: solo mover; detalles Mi decisión]**
Reemplaza parte de §12c de la tanda 2. Fuera del modo anotar, en la vista **Mes**:
- Presionar en cualquier punto del post-it y moverse más de `POSTIT_DRAG_THRESHOLD_PX` (4 px) lo **mueve** (misma geometría y límites que en modo anotar). Cursor `grab`/`grabbing`.
- Un clic sin movimiento sigue sin hacer nada (no selecciona, no abre el día ni la tarea de debajo). La rueda sigue pasando al calendario.
- Sigue sin poder editarse el texto, redimensionarse, recolorearse ni borrarse; sin asa, esquina ni controles visibles; sin parada de `Tab`; sin teclado (mover por teclado sigue siendo del modo anotar).
- Cada movimiento es un paso del historial de deshacer de ese mes (el mismo historial del modo anotar); deshacer/rehacer siguen disponibles solo dentro del modo anotar.
- En la vista Semanas los post-its siguen siendo una capa tenue sin interacción.
- Un arrastre de post-it nunca inicia un arrastre de tarea (dnd-kit) ni abre nada al soltar.
- Prueba: unitarias (umbral, clic inerte, sin controles, historial) y e2e (mover fuera del modo, recargar y ver la posición guardada, entrar al modo y deshacer).

## 5. Temas **[Usuario: oscuro y azulado claro; A = paleta adaptada por tema]**
- Tres temas: **Bosque** (el actual, por defecto), **Oscuro** y **Azulado claro**. **[Mi decisión]** aspecto: Oscuro = celdas que parten de un gris carbón cálido, fondo casi negro verdoso, texto crema; Azulado claro = celdas celeste grisáceo pálido, fondo azul pizarra, texto tinta azul oscura. En los tres la cercanía se lee igual: lejos apagado, cerca nítido y saturado (§4 de la tanda 2).
- **Selector [Mi decisión]:** botón "Apariencia" en la barra superior que abre un panel pequeño (diálogo no modal con foco atrapado y Esc, como los demás paneles) con dos grupos independientes: Tema (3 opciones) y Fuente (3 opciones, §7). Cambiar algo se aplica al instante y se recuerda en `prefs` (`theme`, `font`; inválido o ausente ⇒ Bosque / Lora). Botón ≥ 24 px, accesible, no disponible en modo anotar si choca con la tira de herramientas (el constructor elige si se oculta o se mantiene).
- **Tokens:** todos los colores fijos fuera de `theme.css` (≈54 en CSS; en TS: `heatColors.ts`, `contrast.ts`, `colorMix.ts`, `folders.ts`, `brush.ts`, `FolderDialog.tsx`, `FolderStrip.tsx`) pasan a tokens. Cada tema es un conjunto de variables CSS (`:root[data-theme="…"]`) **y** un objeto de tema en TS con los valores que el código necesita para calcular (base de la celda/pergamino, celda vacía, días de otros meses, textos tinta/crema, colores del pincel, post-its). Una prueba verifica que los valores de TS y CSS coinciden por tema (como hoy para `--empty`).
- **Colores de carpeta [Usuario: A]:** la paleta cerrada de 12 tiene una **variante por tema** (mismo nombre accesible, mismo "color" percibido, ajustada en luminosidad/croma para el tema). Los datos no cambian: la carpeta guarda el hex de Bosque; al dibujar se traduce al de su tema. Un color libre (selector) se muestra tal cual en todos los temas y su texto se elige por contraste. "General" también tiene variante por tema.
- **Post-its y pincel:** sus colores ya son nombres (`PostItColor`, `BrushColor`): cada tema define sus valores. Los trazos y post-its guardados no cambian.
- **Verificaciones por tema (todas obligatorias):** barrido AA del texto de celda en carga × cercanía × paleta del tema + extremos + colores libres de prueba; AA de tareas (texto sobre color de carpeta), botones, barra, bandeja, globos/paneles/formulario, mensajes de error, post-its, número de día y "hoy", anillos de foco (contraste ≥ 3:1 con lo adyacente), fantasma de quemar y brasas visibles; días de otros meses atenuados con AA. e2e con capturas de cada tema en Mes y Semanas.

## 6. Vistas de semanas sin scroll, elásticas **[Usuario salvo indicación]**
Reemplaza §6 (parte de celdas) y §11.4 de la tanda 2. Aplica a **1, 2 y 3 semanas** **[Mi decisión: también 1]**.
### 6.1 Sin scroll
Ninguna celda de día, ni su línea de tiempo, ni su franja "todo el día" tiene scroll. Se retira el salto automático a la primera tarea y el Mayús+rueda sobre la línea de tiempo (la rueda siempre cambia de semana). Todo el rango horario está siempre visible. La revelación del fantasma por teclado (`scrollIntoView`) deja de hacer falta.

### 6.2 Alto de semanas por carga **[Usuario]**
Como en el Mes: la semana que necesita más espacio vertical recibe más alto. La necesidad de una fila de semana = la del día más exigente de esa fila: la altura mínima legible de sus bloques con hora según §6.4 (las tareas más superpuestas o más cortas exigen más) más su franja "todo el día" (número de tareas sin hora). Filas sin tareas reciben un peso mínimo. Pesos con constantes nombradas (a calibrar por el constructor), transiciones animadas (§9).

### 6.3 Ancho de días por carga **[Usuario]**
Las columnas (lunes…domingo, compartidas por todas las filas visibles de la rejilla) se ensanchan cuando un día de esa columna lo necesita: más columnas de solapamiento en su línea de tiempo y títulos largos. Peso mínimo para días sin tareas, máximo acotado para que ningún día quede ilegible. Mismo espíritu y estilo que `computeLayout` del Mes, pero un cálculo propio de semanas.

### 6.4 Horas elásticas, siempre activas **[Usuario]; técnica [Mi decisión, enfoque A]**
- El alto vertical sigue expresando la hora (el orden y la posición relativa se conservan), pero **no es lineal**: las franjas con tareas ganan alto y las vacías se achican.
- **Compartido por fila:** los 7 días de una fila de semana usan la misma escala, así una misma hora queda a la misma altura de lunes a domingo. Filas distintas tienen escalas distintas.
- **Escala por tramos (función pura):** para cada fila, `scale(minuto) → fracción de alto` y su inversa `unscale(fracción) → minuto`, monótonas y continuas, calculadas a partir de las tareas con hora de esa fila y del alto disponible en px. Criterio: cada bloque debería recibir al menos el alto de una línea de su título; cada tramo recibe lo que piden los bloques que lo cubren; lo que sobra se reparte proporcional al tiempo (así el tiempo libre sigue viéndose proporcional). Si lo pedido no entra, todo se reduce de forma pareja (nunca scroll; el título se corta con elipsis y se ve entero en el globo y en el nombre accesible). Granularidad de tramos, constantes y curva al constructor.
- Bloques, fantasma de soltado, ticks y redimensionado usan `scale`; el soltado y el redimensionado usan `unscale`. Ticks horarios: se muestran las horas cuyo tramo tiene alto suficiente para la etiqueta (las comprimidas se omiten sin solaparse).
- La escala se recalcula cuando cambian las tareas visibles, el rango, el alto disponible o el filtro de carpeta, y el cambio se anima (§9).

### 6.5 Rango de horas: Fijo o Ajustado (seleccionable) **[Usuario]**
- **Fijo:** el rango elegido, completo. Presets: 06–24 (por defecto, actual), 00–24 (actual) y **08–20 [Mi decisión, aceptada]**.
- **Ajustado:** desde la primera hasta la última tarea con hora de **todas las semanas visibles** (el mismo rango para todas), redondeado a la hora hacia afuera, con 1 h de margen a cada lado y una ventana mínima de 6 h **[Mi decisión; constantes]**, acotado a 00–24. Sin tareas con hora visibles ⇒ usa el rango Fijo elegido. Una tarea fuera del rango Fijo elegido entra igual en el Ajustado (el Ajustado nunca esconde tareas).
- **Durante un arrastre (ratón o teclado) en Ajustado [Mi decisión]:** el rango se abre al Fijo elegido unido al Ajustado (animado), para poder soltar en cualquier horario; al terminar vuelve a ajustarse.
- Las tareas fuera del rango Fijo siguen la regla actual (fijadas arriba con un paso de alto); con el rango Ajustado nunca ocurre.
- **UI [Mi decisión, tras la revisión]:** en `ViewSwitcher`, **dos controles independientes**: el selector de rango Fijo (06–24 / 00–24 / 08–20) y un conmutador "Ajustar a tareas" (`aria-pressed`). Con "Ajustar" activo, el preset sigue visible y elegible porque decide el respaldo sin tareas y el rango que se abre al arrastrar. Ambos ≥ 24 px, accesibles por teclado. Se guarda en `prefs` (`timelineRange` acepta además `'work'` (08–20) y un nuevo `timelineFit: 'fixed' | 'fit'`; valores viejos siguen válidos).

### 6.6 Precisión de arrastre según zoom **[Usuario: minutos en 1 sem, horas en 3 sem, fija por vista; valores Mi decisión]**
El paso es **fijo por vista [Usuario]**: no depende de cuánto alto tenga cada franja elástica (una franja ancha en 3 semanas sigue moviendo de a 1 h; una comprimida en 1 semana sigue moviendo de a 5 min).
| Vista | Paso de soltar y de estirar | Teclado ↑/↓ | Mayús+↑/↓ |
|---|---|---|---|
| 1 semana | 5 min | 5 min | 1 h |
| 2 semanas | 15 min | 15 min | 1 h |
| 3 semanas | 1 h | 1 h | 1 h |
- **Rejilla de reloj absoluta [Mi decisión, tras la revisión]:** el paso redondea la **hora de inicio** al soltar y el **fin** al estirar a múltiplos del paso en el reloj (en 3 semanas: 10:37 estirado termina en 11:00, 12:00…; nunca 11:37), con duración resultante ≥ 5 min. Por teclado igual: en 1 semana ↑ lleva 10:07 a 10:05 y ↓ a 10:10 (primero se alinea a la rejilla, luego avanza de a un paso). Una tarea con minutos "sueltos" (p. ej. 10:07 creada por formulario) no cambia por abrirse o por un clic; solo se redondea lo que el arrastre mueve.
- El envoltorio de día por teclado (§11.8 de la tanda 2) se mantiene: pasado el fin del rango entra al día siguiente al inicio del rango; antes del inicio, al día anterior en `fin del rango − paso`.
- Los anuncios de arrastre (`announcements.ts`) dicen la hora resultante con minutos.

### 6.7 Franja "todo el día" sin scroll **[Mi decisión]**
Muestra las tareas sin hora que entran en su alto (que forma parte de la necesidad de la fila, §6.2) y, si sobran, un "+N más" que abre el panel del día (mismo comportamiento y accesibilidad que el "+N más" del Mes).

## 7. Fuentes **[Usuario: independientes del tema; estas tres para empezar]**
- Selector en el panel "Apariencia" (§5), independiente del tema: **Lora** (actual, por defecto), **Literata** y **Atkinson Hyperlegible**. Cambia `--font-body` (texto de tareas, formularios, paneles, bandeja, post-its). `--font-display` (IM Fell English: nombre del mes, números de día, títulos de panel) no cambia con el selector.
- Empaquetadas con `@fontsource/*` (sin peticiones externas), subconjuntos latin y latin-ext (acentos, ñ), pesos usados hoy (400, 500, 600, itálica 400; donde la familia no tenga un peso, el más cercano). **[Mi decisión]** se cargan todas al inicio (tamaño acotado); si el constructor mide un costo excesivo, puede cargar bajo demanda la fuente elegida siempre que no haya parpadeo de texto invisible (`font-display: swap`).
- La prueba de tipografía (`fonts.test.ts`) se extiende: fuentes nombradas solo en `theme.css`/tokens, las tres cargadas con sus subconjuntos, tamaño mínimo de texto intacto. e2e: con cada fuente el formulario no tiene scroll (§3) y los títulos de tareas no desbordan sus contenedores.

## 8. Datos y preferencias
- Items: §3 (esquema aflojado, misma versión, sin migración). Carpetas: sin cambios en datos (la variante por tema es solo de dibujo).
- `prefs`: nuevas claves `theme` (`forest`|`dark`|`blue`), `font` (`lora`|`literata`|`atkinson`), `timelineFit` (`fixed`|`fit`), y `timelineRange` amplía su enum con `work`. Todas validadas con zod, con valor por defecto ante ausencia o error, nunca lanzan.
- El tema y la fuente se aplican antes del primer pintado (atributos en `<html>` desde un script temprano o en `main.tsx` antes de montar) para evitar un destello del tema por defecto.

## 9. Animaciones **[Usuario: aceptó la lista completa]**
Todas respetan el interruptor de animaciones y `prefers-reduced-motion` (con animaciones apagadas: cambio instantáneo, como hoy); ninguna bloquea la interacción más allá del bloqueo de gesto ya existente del scroll por pasos; duraciones y curvas como constantes nombradas; se cancelan al desmontar.
1. **Scroll de semanas y meses:** desplazamiento real tipo carrusel: lo que sale se va mientras lo nuevo entra (no "aparece"). Con trackpad, el contenido sigue al gesto y al soltar se acomoda al paso más cercano (o vuelve si el gesto no alcanzó el umbral); con rueda de ratón, un paso animado por gesto (como hoy). **[Mi decisión, tras la revisión]** Un gesto de trackpad mueve **como máximo un paso** (una semana o un mes), igual que la rueda: se conserva el modelo paginado actual (`useStepScroll`) con los vecinos montados, y el rango Ajustado y los pesos elásticos se recalculan solo al asentarse el paso (animados). Cuando no se puede distinguir trackpad de rueda, se usa el paso animado de la rueda. Se mantiene: un gesto = un paso como máximo con rueda; teclado (PageUp/PageDown, botones) anima igual. Durante el desplazamiento se montan los vecinos necesarios; las anotaciones editables siguen solo en el mes asentado (regla §11.5 de la tanda 2).
2. **Cambios de tamaño:** filas, columnas (Mes y Semanas) y la escala de horas elásticas se animan al cambiar (crear, mover, borrar, filtrar, cambiar rango).
3. **Soltar una tarea:** la tarea se desliza desde donde se soltó hasta su lugar final; las vecinas que se reacomodan también se deslizan (técnica FLIP o equivalente).
4. **Cambiar de vista (Mes ↔ semanas, 1/2/3):** transición breve que acompaña el cambio de zoom (p. ej. fundido con leve escala desde/hacia la zona de la semana de hoy); el constructor elige la forma concreta.
5. **Cierre de globos, panel del día y formulario:** animación inversa a la apertura (`useGrowFrom`); el foco vuelve a su lugar en cuanto se inicia el cierre (no espera a la animación).
6. **Cambio de tema:** los colores pasan suavemente (transición de colores sobre las superficies; sin animar layout).
- Técnica al constructor: `motion` (ya instalada) y/o Web Animations; sin librerías nuevas. Pruebas: unitarias de que cada animación no ocurre con animaciones apagadas y de su ciclo de vida; e2e en Chromium que verifica que existen (animaciones activas) y que el estado final es correcto.

## 10. Enfoques considerados
- **Orden por fases sobre el motor actual (elegido [Mi decisión, el usuario delegó el cómo]):** 1) datos en minutos + formulario; 2) pulidos (hover, post-its); 3) temas (tokens, paletas por tema, verificaciones AA); 4) fuentes; 5) motor de semanas (filas/columnas por carga, horas elásticas, Fijo/Ajustado, precisión, sin scroll); 6) animaciones. Temas antes que semanas para que la vista nueva nazca sobre tokens; animaciones al final porque animan los tamaños y posiciones definitivos. Cada fase deja la app usable y probada.
- **Horas elásticas como escala por tramos en código (elegido):** función pura `scale`/`unscale` por fila; probable sin navegador, la precisión vive en un lugar, la animación es de `top`/`height`.
- **Horas elásticas como grilla CSS con una pista por franja (descartado):** con precisión de 5 min son 288 pistas por día, y el soltado depende de medir el DOM.
- **Horas elásticas como tercera opción seleccionable (descartado por el usuario):** van siempre activas.

## 11. Restricciones de calidad (heredadas)
AA en los tres temas, un único Tab-stop por rejilla, `prefers-reduced-motion` + interruptor, 80 % de cobertura, e2e determinista (reloj fijo), sin `innerHTML`, validación en toda frontera (zod), nunca sobrescribir datos corruptos, commits con coautoría de Claude, vitest desde `C:/` en mayúscula.

## 12. Lo que queda al constructor
Valores exactos de los dos temas nuevos y de la paleta por tema (con AA verificado); constantes de pesos de filas/columnas y de la escala elástica (granularidad de tramos, alto mínimo de bloque, reparto del sobrante); forma del selector de rango y del panel "Apariencia"; forma de la transición entre vistas; técnica de cada animación; estructura de módulos y nombres; si las fuentes se cargan todas o bajo demanda.
