# Calendario Zoe — Tanda 2: carpetas de color, horarios y vistas (diseño)

Extiende `2026-11-24-calendario-design.md` (el diseño base sigue vigente salvo lo que este documento reemplaza: prioridades, calor por carga y "mes en rejilla única con flechas"). Origen: `ideasynotas.md`, "Tanda de ideas #2". **[Usuario]** = decidido por el usuario; **[Mi decisión]** = valor por defecto propuesto, corregible.

## 1. Intención
Que el color sea de quien usa el calendario: cada tarea vive en una carpeta con color propio, el día se tiñe con los colores de sus tareas, y el calendario se recorre hacia abajo con scroll por pasos, con una vista de 1–3 semanas con horarios para planificar con detalle.

## 2. Objetivos y no-objetivos
- Objetivos: carpetas de color; celdas teñidas por mezcla de colores y nitidez por cercanía; scroll vertical por pasos (meses y semanas); vista semanal 1/2/3 semanas con horas y arrastre entre días y horas; migración sin pérdida de los datos existentes.
- No-objetivos: eventos repetidos, zonas horarias, compartir, vista de día suelto, anotar por semana, móviles táctiles.
- Anti-objetivo: perder o recolorear datos antiguos sin copia de respaldo; romper teclado/accesibilidad ya logrados (AA, un solo Tab-stop de rejilla, reduced-motion).

## 3. Carpetas (reemplazan a las prioridades) **[Usuario]**
- Una **carpeta** tiene `id`, `name`, `color` (hex de una paleta cerrada de ~12 colores + selector libre validado) y `createdAt`. Toda tarea pertenece a **exactamente una** carpeta (`folderId`). Existe siempre la carpeta **"General"** (color neutro editable, **no borrable**, `id` fijo `general`).
- **Se elimina el sistema de prioridad**: campo, selector, atajo de teclado, destinos de arrastre `priority:*`, colores `--hi/--md/--lo` de tarea, orden por prioridad.
- **Orden dentro de un día [Usuario]:** primero las tareas con hora (por hora ascendente; empate por `createdAt`), luego las sin hora en orden manual (el arrastre dentro del día reordena solo las sin hora).
- **Bandeja inferior [Usuario]:** pasa a ser la tira de carpetas: una pestaña por carpeta (color + cuenta de tareas) más "Sin fecha". Tocar una pestaña la despliega mostrando sus tareas y filtra el calendario a esa carpeta (volver a tocar quita el filtro). Desde la tira se crea, renombra, recolorea y borra carpetas. Arrastrar una tarea a una pestaña la cambia de carpeta. "Sin fecha" conserva las tareas sin fecha de todas las carpetas (se ven con el color de su carpeta).
- **Borrar una carpeta con tareas [Usuario]:** diálogo con dos acciones explícitas — *"Mover N tareas a General"* y *"Eliminar la carpeta y sus N tareas"* (esta con segunda confirmación que repite la cantidad) — más *Cancelar*. Sin tareas: borra directamente tras una confirmación simple. Nunca se borra "General".
- Formulario de tarea: selector de carpeta (por defecto la carpeta filtrada activa, si no "General") en lugar del selector de prioridad.
- Teclado: la tira de carpetas es una sola parada de Tab con roving (←/→/Home/End); Enter despliega/filtra; Supr/Menú contextual no hacen nada destructivo sin diálogo.

## 4. Color de celda: tono por carpetas, cuerpo por carga, nitidez por cercanía **[Usuario]**
Tres ejes independientes sobre una misma celda:
- **Tono (qué color):** promedio ponderado (cada tarea pendiente pesa 1) de los colores de las carpetas de sus tareas pendientes, en un espacio perceptual (OKLab). Una sola carpeta ⇒ exactamente su tono. Sin tareas pendientes ⇒ pergamino.
- **Cuerpo (cuánto color) = carga:** la cantidad de tareas pendientes decide cuánto se aleja la celda del pergamino hacia ese tono. Una tarea verde ⇒ el día se torna apenas verde; más tareas verdes ⇒ más verde (mismo tono, más cuerpo). Curva monótona y saturante basada en la de `heat.ts` actual (p. ej. 1 tarea ≈ 0,25, 2 ≈ 0,45, 4 ≈ 0,7, ≥ 6 ≈ 1; valores exactos al constructor, con constantes nombradas).
- **Nitidez/saturación = cercanía:** el croma del color resultante crece con `proximity` (hoy/vencido = 1, mañana 0,75, 7 días 0,35, ≥ 21 días 0): lejos, el verde es apagado/grisáceo; cerca, vivo y nítido; hoy/vencido, saturación plena.
- **El rojo de la tanda 1 desaparece como señal propia:** su papel (carga y cercanía) lo cubre ahora el color del día. El tamaño de la celda (motor de layout) sigue creciendo con la carga.
- Contraste AA obligatorio sobre el texto de la celda con TODAS las combinaciones (barrido carga × cercanía × paleta cerrada + extremos), incluido el degradado aclarado; el color del texto se elige por contraste. La cercanía sigue en el nombre accesible ("vence hoy…") y la carga también (número de tareas), porque el color no es el único canal.

## 5. Hora de las tareas **[Usuario]**
- `Item` gana `start?: 'HH:MM'` (el campo `time?: string` actual se reutiliza como `start`) y `durationMin?: number` (múltiplo de 15; mín. 15, máx. 24 h; si hay `start` sin duración se asume 60). Sin `start` = "todo el día".
- El formulario añade hora de inicio y duración (opcionales). Validación: formato estricto, fin ≤ 24:00 del mismo día (una tarea no cruza la medianoche).

## 6. Vistas y scroll **[Usuario]**
- **Selector en la barra superior: `Mes | 1 sem | 2 sem | 3 sem`** (grupo de botones, ≥24 px, `aria-pressed`, recuerda la última vista en `prefs`). Teclas `1`–`4` desde la rejilla (no en campos de texto, ni en modo anotar, ni con paneles abiertos).
- **Vista Mes:** igual que hoy (6×7 llenando la pantalla, día expandido al centro, anotar), pero **el scroll vertical** (rueda, trackpad, PageUp/PageDown, flechas ↑/↓ de la barra) avanza de a **un mes entero** con animación y snap; hacia abajo el futuro. Infinito: solo se montan el mes visible y sus vecinos.
- **Vista Semanas (1, 2 o 3):** filas = semanas (lun–dom), la **primera fila es la semana que contiene hoy** (al entrar), las N semanas llenan la pantalla, y el scroll avanza **una semana** por paso (infinito). Cada celda de día contiene su **línea de tiempo vertical** (06:00–24:00 por defecto, ajustable en prefs a 00:00–24:00), con las tareas con hora como bloques posicionados (alto ∝ duración; solapadas se reparten en columnas) y las "todo el día" en una franja superior de la celda. Sobre 3 semanas no hay detalle horario: se usa la vista Mes.
- **Arrastre en semanas:** mover una tarea entre días **y** horas (paso de 15 min), con ajuste a la rejilla; estirar el borde inferior cambia la duración; soltar en la franja "todo el día" quita la hora. Teclado: la tarea enfocada se levanta con `M` y se mueve con flechas (←/→ día, ↑/↓ 15 min; Mayús = 1 h), Enter suelta, Esc cancela (misma mecánica que hoy).
- **Anotaciones [Usuario]:** solo se editan en la vista Mes (el botón/tecla `A` quedan deshabilitados en semanas con título explicativo); en semanas se muestran como capa tenue si el mes coincide.
- Reduced-motion: el scroll por pasos salta sin animación; sigue respetando el interruptor de animaciones.

## 7. Datos y migración **[Usuario]**
- Documento de items pasa a `version: 2` con `{ folders: Folder[], items: Item[] }` (campos desconocidos preservados, `looseObject`).
- **Migración v1→v2 [Usuario: todo a General]:** se hace una **copia de respaldo** del documento v1 (`…:migration-backup-v1[:marca]`) antes de escribir; se crea "General" y toda tarea recibe `folderId: 'general'`; `priority` se descarta al guardar (queda en el respaldo). Si no se puede hacer el respaldo, no se migra: el aviso existente de almacenamiento se muestra y se trabaja en memoria sin sobrescribir. Un documento `version > 2` se trata como corrupto (ya implementado).
- Las anotaciones no cambian.

## 8. Enfoques considerados
- **A. Por fases sobre el motor actual (elegido, implícitamente aceptado por el usuario):** datos → color/cercanía → bandeja de carpetas → scroll vertical de meses → vista semanal → arrastre por horas → scroll de semanas. Cada fase deja la app usable y probada.
- **B. Motor único de vistas desde cero:** más limpio al final, pero reescribe lo ya revisado de golpe (riesgo alto, muchos tests rotos). Descartado.

## 9. Restricciones de calidad (heredadas)
AA, un único Tab-stop por rejilla, `prefers-reduced-motion` + interruptor, 80 % de cobertura, e2e determinista (reloj fijo), sin `innerHTML`, validación en toda frontera, nunca sobrescribir datos corruptos, commits con coautoría de Claude.

## 10. Lo que queda al constructor
Paleta cerrada de colores de carpeta (con AA verificado sobre pergamino y texto), forma exacta del scroll con snap (CSS scroll-snap vs transform controlado), virtualización de meses/semanas, estructura de módulos y nombres, curva exacta de saturación (usando `proximity`), diseño visual de bloques horarios y de la tira de carpetas dentro del lenguaje visual existente.

## 11. Decisiones de detalle tras la revisión del constructor **[Mi decisión salvo que se indique]**
1. **Orden manual:** `Item.order?: number` (se persiste). Las sin hora se ordenan por `order` ascendente (fallback `createdAt`); una tarea que llega a un día (desde otro día, la bandeja o la creación) se coloca al final (`max(order)+1`); arrastrar dentro del día reasigna `order` (renumeración densa solo de ese día). Las terminadas siguen hundiéndose al final de su grupo y no se reordenan.
2. **Color:** una carpeta con color libre que no cumple AA con el texto se acepta, y el color del texto se elige por contraste (negro/crema); la celda mezclada se valida igual que hoy (el barrido AA usa la paleta cerrada + extremos). Días de meses vecinos siguen atenuados hacia el verde del fondo. Un día con solo tareas terminadas = pergamino (confirmado). Las tareas "Sin fecha" no tiñen celdas; se ven con el color de su carpeta.
3. **Mes con hora:** en la rejilla mensual las tareas con hora muestran "HH:MM" delante del título; la duración y "todo el día" no se muestran. El motor de layout del mes no cambia.
4. **Vista Semanas:** NO usa el motor de pesos del mes: filas de igual alto, columnas iguales, sin extensión de notas largas, sin "+N más" (si no caben, la celda hace scroll interno de su línea de tiempo). Sin `useFitCount`.
5. **Scroll vs capas abiertas:** si hay día expandido, globo, formulario, diálogo o modo anotar activo, el scroll por pasos queda deshabilitado (la rueda no hace nada y PageUp/PageDown se ignoran en esos casos, excepto en rejilla con foco normal). Durante la animación solo hay un mes montado por pantalla (más vecinos fuera de pantalla sin anotaciones editables); la capa de anotaciones solo se dibuja para el mes visible al terminar el paso.
6. **Teclado de la rejilla:** se mantiene como hoy (↑/↓/←/→ entre días, PageUp/PageDown cambian de mes en Mes o de semana en Semanas). Los botones ↑/↓ de la barra son solo ratón/Tab. Tras un paso el foco queda en la misma posición relativa (mismo día de la semana / mismo número de día acotado).
7. **Anclaje de vistas:** Mes → Semanas parte de hoy (la semana que contiene hoy); Semanas → Mes vuelve al mes de la primera semana visible. La etiqueta de la barra sigue a la primera fila visible. Anotaciones en semanas: se pintan las de cada mes cuyas celdas se ven (hasta dos capas), siempre de solo lectura.
8. **Arrastre por teclado en semanas:** ↑/↓ mueven 15 min (Mayús = 1 h) y al pasar de 24:00/00:00 cruzan al día vecino (envoltura a 06:00/23:45 del siguiente/anterior); ←/→ cambian de día conservando la hora. La duración se cambia por teclado con `R` (estirar con ↑/↓ de 15 min mientras `R` activo, Enter acepta, Esc cancela). "Enfocada" = el bloque dentro de la celda enfocada mediante Enter sobre la celda → panel del día (igual que hoy); el arrastre por teclado en semanas se inicia desde el panel del día o, directamente, con `M` sobre el bloque enfocado con clic/foco programático.
9. **Atajos 1–4:** usan la misma guarda que `N` y `A` (no en campos de texto, no con capas abiertas, no en modo anotar).
10. **Migración:** `time` v1 que no sea `HH:MM` estricto se normaliza si es inequívoco (`9:5`→`09:05`) y, si no, se conserva textualmente en el campo desconocido `legacyTime` (looseObject) para no perder datos; `priority` inválida → carpeta General. Si ya existe un respaldo `migration-backup-v1`, la migración no lo sobrescribe (usa sufijo de marca de tiempo).
11. **Bandeja desplegada:** muestra las tareas de esa carpeta (con y sin fecha) como chips arrastrables hacia días; soltar un chip sobre otra pestaña cambia la carpeta SIN tocar la fecha; solo "Sin fecha" quita la fecha. **[Usuario]** El panel del día es una **lista única** ordenada hora → manual, sin grupos; cada tarea lleva el color de su carpeta; arrastrar reordena solo las sin hora.
12. **Filtro por carpeta [Usuario]:** al tocar una pestaña se ocultan las tareas de las demás carpetas y el calendario se recalcula solo con las visibles (tamaño de celdas, color mezclado y días "vacíos"); aplica a Mes, Semanas, día expandido y "Sin fecha". Si se borra la carpeta filtrada, el filtro se quita. El filtro activo se indica en la barra/pestaña y se quita tocando de nuevo la pestaña o con Esc desde la tira.

## 12b. Animación de eliminar: la tarea se quema y queda en cenizas **[Usuario: idea; detalles Mi decisión]**
- **Al eliminar una tarea** (botón Borrar del globo tras su confirmación, y también "Eliminar la carpeta y sus tareas") la tarea se **quema**: un frente de fuego recorre el bloque de abajo hacia arriba oscureciéndolo y carbonizándolo, el bloque se desintegra en **cenizas** grises que caen un poco y se **desvanecen** hasta desaparecer. Duración total ≈ 1,1 s (quema ≈ 0,6 s, cenizas ≈ 0,5 s), constantes nombradas.
- **Seguridad de datos:** la tarea se elimina del estado y del almacenamiento **de inmediato**; la animación es solo un "fantasma" visual (clon del bloque en un portal posicionado sobre su rectángulo anterior, `pointer-events: none`, `aria-hidden`). Cerrar la pestaña a mitad no deja nada inconsistente; el celda/bandeja se reacomoda sin esperar a la animación.
- **Reduced motion / interruptor de animaciones:** con animaciones desactivadas (sistema u interruptor) el bloque simplemente desaparece, sin fantasma.
- **Muchas a la vez:** al eliminar una carpeta con más de 6 tareas visibles se anima solo hasta 6 (las demás desaparecen directamente), para no saturar la pantalla.
- **Accesibilidad:** la acción anuncia "Tarea eliminada" en una región `aria-live` polite; el foco tras eliminar sigue las reglas existentes (celda / siguiente elemento utilizable).
- **Técnica (al constructor):** reutilizar el sistema de brasas ya existente (`embers.ts`) para partículas; el carbonizado con `mask`/`clip-path` + degradado animado (Web Animations/`motion`); sin librerías nuevas; costo de rendimiento acotado (≤ 60 partículas, se cancela si el componente se desmonta).
- Prueba: unitarias del ciclo del fantasma (se monta y se desmonta, no bloquea eventos), e2e en Chromium con animaciones activadas que verifica que aparece y desaparece el fantasma y que sin animaciones no aparece.
