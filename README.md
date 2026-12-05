# Calendario Zoe

Un calendario a pantalla completa (mes o de una a tres semanas con líneas de tiempo) para planificar el día a día:
tareas y eventos con carpetas de color y hora, una bandeja de pendientes y anotaciones a mano alzada. Estética sobria de
bosque y pergamino. Todo se guarda en tu navegador; no hay cuentas ni servidor.

> **Estado:** todas las funciones descritas aquí están construidas. El diseño completo está en
> [`docs/superpowers/specs/`](docs/superpowers/specs/2026-11-24-calendario-design.md) y el
> plan de trabajo en [`docs/superpowers/plans/`](docs/superpowers/plans/2026-11-24-calendario-zoe.md). La segunda tanda (carpetas, horas, semanas)
> está descrita en [`2026-11-25-tanda2-design.md`](docs/superpowers/specs/2026-11-25-tanda2-design.md).

## Ponerlo en marcha

```bash
npm install
npm run dev        # servidor de desarrollo
npm run build      # versión de producción (carpeta dist/)
npm test           # pruebas unitarias
npm run e2e        # pruebas de extremo a extremo (antes: npx playwright install)
```

## Cómo se usa

### El calendario
- Ocupa **toda la pantalla**. Arriba, una barra mínima con las flechas **↑ ↓** (mes o semana
  anterior / siguiente según la vista) y el selector de vista; abajo, la tira de carpetas con la bandeja de pendientes.
- **Scroll por pasos:** en la vista Mes, la rueda o el trackpad avanzan **un mes entero** por gesto
  (hacia abajo, el futuro; sin límite) con una animación de página; `Re Pág` / `Av Pág` y las flechas ↑ ↓ de la barra hacen lo mismo.
  Una ráfaga larga (la inercia del trackpad) cuenta como un solo paso.
  El scroll no actúa con un día expandido, un globo, un formulario, un diálogo, el modo anotar o un arrastre en curso, ni sobre la tira de carpetas.
- La semana empieza en **lunes**. El día de hoy se marca en ámbar y con la etiqueta "hoy"; la marca pasa sola al día siguiente
  a medianoche (y al volver a una pestaña que estuvo dormida), sin recargar.
- Los **días con tareas crecen** y muestran hora, título y descripción directamente en la
  vista general; los **días vacíos se encogen**. Si una descripción es larga, el día se
  extiende sobre los días vacíos que tiene a la derecha, sin tapar nunca uno con tareas.
- Si un día tiene más tareas de las que caben, aparece **"+N más"**; tócalo para abrir el día.

#### Vistas: mes y semanas
- En la barra, el selector **Mes | 1 sem | 2 sem | 3 sem** (o las teclas **`1`**–**`4`**) cambia la vista; el calendario recuerda la última.
- En **semanas** cada fila es una semana (lunes a domingo) de altura igual; la primera es la que contiene hoy. Cada día muestra
  arriba una franja con las tareas **de todo el día** y debajo una **línea de tiempo** de 06:00 a 24:00 con las tareas con hora
  como bloques (alto según la duración; si se solapan, se reparten en columnas). Si no cabe, el día se desplaza por dentro:
  nunca hay "+N más". El botón **24 h** de la barra amplía la línea de tiempo a 00:00–24:00 (y se recuerda).
- El filtro por carpeta también oculta tareas en semanas. Clic en un bloque abre su globo; `Intro` sobre un día abre el día.
- De Mes a semanas se parte de la semana de hoy; de semanas a Mes se vuelve al mes de la primera fila. El título de la barra sigue a la primera fila.
- Las anotaciones se dibujan tenues y de solo lectura (de cada mes visible); para editarlas, vuelve a la vista Mes (el botón ✎ y `A` no funcionan en semanas).
- **Avanzar de semana:** la rueda o el trackpad mueven las filas **una semana** por gesto (sin límite, en ambos sentidos); también `Re Pág` / `Av Pág`
  con el foco en un día (el foco queda en el mismo día de la semana) y las flechas ↑ ↓ de la barra (ratón o `Tab`). Las filas se deslizan
  con una breve animación; con "reducir movimiento" o el interruptor de animaciones apagado saltan sin animar. Las mismas reglas que el mes lo desactivan:
  día expandido, globo, formulario, diálogo, modo anotar, arrastre (también con teclado) y el modo `R` de duración. La rueda **siempre** cambia de semana, esté el puntero
  donde esté de la vista; para desplazar la línea de tiempo de un día usa su barra de desplazamiento, el dedo o **`Mayús` + rueda** sobre ella (que no cambia de semana).
  Cada día se abre ya desplazado hasta su primera tarea con hora (o al inicio del rango si no tiene), sin mover el foco ni la página.
- Las flechas del teclado se mueven entre días y **se detienen en los bordes visibles** (igual que el borde del mes): no cambian de semana; para eso están `Re Pág` / `Av Pág`.
- **Arrastrar en semanas:** una tarea se mueve entre días **y horas** (ajuste a 15 minutos; una vista previa dice el día y la hora de destino).
  Soltarla sobre la franja de arriba de un día (la de "todo el día") le quita la hora. Estira el **borde inferior** de un bloque con hora para cambiar su duración
  (de 15 minutos hasta las 24:00). Con teclado: enfoca el bloque, **`M`** lo levanta, **← →** cambian de día, **↑ ↓** mueven 15 minutos (`Mayús`: una hora),
  **`Intro`** suelta y **`Esc`** cancela; **`R`** cambia la duración con ↑ ↓ (`Intro` acepta, `Esc` cancela).

#### Colores del día
Cada día con tareas pendientes se tiñe con tres ejes independientes:
- **Tono (qué color):** el promedio, en un espacio de color perceptual (OKLab), de los colores de
  las carpetas de sus tareas pendientes. Una sola carpeta da exactamente su tono.
- **Cuerpo (cuánto color):** cuantas más tareas pendientes, más se aleja el día del pergamino hacia
  ese tono (1 tarea ≈ 25 %, 2 ≈ 45 %, 4 ≈ 70 %, 6 o más = pleno). Una tarea verde tiñe apenas; cuatro,
  bastante más.
- **Nitidez (cuán vivo):** cuanto más cerca está la fecha, más vivo es el color: hoy y los días
  vencidos con saturación plena, mañana casi igual, a una semana un poco más de un tercio y a
  partir de 21 días el color queda apagado.

Los días vacíos, o con solo tareas cumplidas, quedan en pergamino; las tareas "Sin fecha" no tiñen
ningún día; los días de otros meses se atenúan hacia el verde del fondo. El texto de cada celda es
tinta, crema o, si ningún color temático alcanza, negro o blanco puro (siempre contraste AA). Para
no depender del color, el nombre accesible de la celda dice "N tareas pendientes" y, si la fecha
está cerca, "vence hoy", "vence mañana", "vence en N días" o "vencida".

### Tareas y eventos
- **Crear:** botón **+** de la barra superior, tecla **`N`**, o el **+** dentro de un día
  expandido. Se rellenan título (obligatorio, hasta 120 caracteres), nota (hasta **1 000** caracteres, con
  contador "N/1000"; lo que se pega de más se corta. Una nota ya guardada más larga se
  conserva: al editarla no se corta nada de lo que tenía (el contador muestra su longitud, p. ej.
  "1500/1500", y un aviso dice que ya no se puede alargar más); solo una nota nueva o corta se
  limita a 1 000), carpeta, fecha, hora de inicio y duración (opcionales). Sin fecha, la tarea
  va a la bandeja de pendientes.
- **Carpeta:** cada tarea pertenece a una carpeta ("General" por defecto, que no se puede eliminar) y se pinta con el
  color de su carpeta; el texto es crema o tinta según el contraste (siempre AA).
- **Hora y duración:** la hora (`HH:MM`) y la duración (minutos, múltiplo de 15, de 15 a
  1440) son opcionales; una duración necesita hora de inicio y la tarea no puede pasar de las
  24:00. Si hay hora sin duración se guarda solo la hora. En la rejilla del mes, las tareas con
  hora muestran `HH:MM` delante del título.
- **Orden dentro de un día:** primero las tareas con hora (por hora; si empatan, por orden de
  creación) y después las sin hora en orden manual; las terminadas van al final de su grupo.
  Una tarea que llega a un día (desde otro día, la bandeja o al crearla) se coloca al final.
- **Ver el detalle:** toca una tarea y se abre un globo con su información completa. Con
  teclado: enfoca el día en la rejilla, pulsa **`Intro`** (se abre el día) y, dentro del panel,
  `Tab` hasta la tarea y `Intro` o `Espacio` abren su globo.
- **Finalizar:** en el globo, **"Dar por cumplida"**. La tarea se tacha, se atenúa y deja de
  contar para el color del día. Se puede **deshacer** con el mismo botón.
- **Editar o borrar:** desde el mismo globo. Cierra con **`Esc`** o haciendo clic fuera.
  "Borrar" pide confirmación con **"Sí, borrar"** y un botón **"Cancelar"** (volver atrás sin
  cerrar el globo); `Esc` cierra el globo sin borrar. Bajo el título, el globo dice la fecha de
  la tarea ("martes 24 de noviembre de 2026") o "Sin fecha".
- **Formulario:** si falta algo o es inválido, el foco va al primer campo con error.

### Carpetas
- La **tira de carpetas** (abajo) tiene una pestaña por carpeta, con su color y su número de tareas, y una pestaña "Sin fecha". **+ de la tira**
  (`Nueva carpeta`) abre un diálogo con nombre (hasta 40 caracteres) y color: una paleta o un `#rrggbb` propio.
- **Filtrar:** una pestaña filtra el calendario (mes y semanas) a las tareas de esa carpeta y abre la lista de sus tareas sobre la tira; otro clic o `Esc` quitan el filtro.
- **Editar:** clic derecho, `F2` o `Mayús+F10` sobre una pestaña cambia nombre y color. Arrastrar una tarea sobre una pestaña la **cambia de carpeta** (la fecha no cambia).
- **Eliminar** (`Supr` sobre la pestaña o desde el panel): si tiene tareas, el diálogo ofrece **"Mover N tareas a General"**, **eliminar la carpeta y sus tareas** (con una segunda confirmación,
  "Sí, eliminar") o "Cancelar". Las tareas eliminadas se queman (ver abajo).

### Un día en detalle
- Toca un día (su número o su celda) y **se expande al centro** con todo lo de ese día,
  en una sola lista (con hora, luego en orden manual), cada tarea con el color de su
  carpeta. Desde ahí también puedes añadir tareas. Cierra con **`Esc`**.

### Mover tareas y bandeja de pendientes
- **Arrastra** una tarea a otro día para cambiarle la fecha, o a la **bandeja inferior**
  para dejarla sin fecha. Arrastra un chip de la bandeja a un día para agendarlo.
- En un día expandido, arrastrar una tarea sin hora sobre otra la **reordena** dentro del día
  (solo las tareas sin hora y sin terminar se reordenan).
- Con teclado: enfoca una tarea o chip (los chips de la bandeja: `Tab` hasta la bandeja y
  **flechas ← →**, `Inicio` / `Fin` entre ellos; las tareas de la rejilla: `Tab` desde la celda
  enfocada recorre las tareas visibles de ese día) y pulsa **`M`** para levantarla, mueve con las
  **flechas** entre días y bandeja (en el panel de un día, entre sus tareas sin hora), suelta con **`Espacio`** o **`Intro`** y
  cancela con **`Esc`** (en un día expandido, `Esc` solo cancela el arrastre). `Intro` o
  `Espacio` sobre una tarea siguen abriéndola. Desde la rejilla, `M` + flechas + `Espacio` mueve
  la tarea a cualquier día o a la bandeja; desde el panel de un día `M` + flechas
  + `Espacio` reordena las tareas sin hora. La **fecha** también se cambia con el globo de la tarea, **Editar** y el campo de fecha.
- En las vistas de semanas, además, se arrastra entre horas y se estira la duración (ver "Vistas": `M`, flechas, `Mayús`, `Intro`, `Esc`, `R`).
- Con el dedo: el arrastre táctil no está optimizado; usa el campo de fecha al editar.

### Eliminar: la tarea se quema
Al borrar una tarea (o las de una carpeta), el dato desaparece **al instante**; en su sitio queda un fantasma que se quema y cae como ceniza (un detalle visual,
sin interacción, oculto a los lectores de pantalla; el borrado se anuncia aparte como "Tarea eliminada"). Con "reducir movimiento" o el interruptor de animaciones apagado no hay fantasma.

### Anotar encima del calendario
Un modo aparte para dibujar sin molestar al resto.
- **Entrar y salir:** botón del lápiz (✎) de la barra superior o tecla **`A`** (no
  funciona mientras escribes en un campo o hay un globo, un día o un formulario abierto).
  **`Esc`** siempre sale (dentro del formulario, `Esc` solo cierra el formulario). Mientras
  anotas no se abren días ni tareas, no se arrastra nada y **`N`** no hace nada; los botones de
  mes siguen funcionando.
- **Pincel:** la barra superior pasa a mostrar la tira de herramientas: color (tinta, rojo,
  verde, latón) y grosor (fino, medio, grueso). Un clic suelto deja un punto.
- **Goma:** borra el **trazo completo** sobre el que pases (no píxeles sueltos).
- **Deshacer / rehacer:** botones de la tira, **`Ctrl+Z`** y **`Ctrl+Shift+Z`** (o `Ctrl+Y`). Cubren
  trazos, borrados con la goma y post-its (crear, mover, redimensionar, color, texto, borrar), y solo
  funcionan **en modo anotar**; cada mes tiene su propio historial. Las tareas no se deshacen así
  (cada una tiene su botón "Deshacer" al finalizarla).
- **Salir:** botón "Salir" de la tira, `A` o `Esc`.
- Las anotaciones pertenecen al **mes**: cada mes tiene las suyas, y al volver a él las
  encuentras donde las dejaste, incluso si cambias el tamaño de la ventana.
- **Post-its (solo se editan en modo anotar):** botón "Nuevo post-it" de la tira: aparece en el centro,
  en ámbar, con el cursor ya en el texto. **Arrástralo desde cualquier parte** (cabecera, bordes,
  relleno o texto: basta moverse más de 4 px), **redimensiónalo desde la esquina inferior
  derecha**, cambia su **color** (ámbar, musgo, arcilla) o **bórralo** con los botones de su pie.
  Un clic sin movimiento sobre el texto lo enfoca y pone el cursor; una vez enfocado, arrastrar
  dentro del texto selecciona texto en lugar de mover el post-it. Texto de hasta **500 caracteres**
  (al llegar al límite se avisa con "500 máx."); hasta 100 por mes. Un arrastre o redimensionado
  es un solo paso de deshacer.
- **Fuera del modo anotar los post-its son de solo lectura:** siguen visibles pero no se editan,
  mueven, redimensionan, recolorean ni borran (sin asa, esquina ni botones; las teclas no hacen
  nada) y un clic sobre ellos no abre el día de debajo. La rueda sobre un post-it pasa al
  calendario. El texto que no cabe se corta con un desvanecido inferior: para leerlo entero entra
  en modo anotar.
- **Clic afuera inofensivo:** mientras editas el texto de un post-it, el primer clic fuera de él
  solo confirma el texto y quita el foco (no dibuja, no borra, no abre nada); el clic siguiente
  funciona con normalidad. Los controles de la barra superior y de la tira de herramientas actúan
  en el primer clic.
- **Post-its con teclado.** *En modo anotar*, `Tab` recorre primero las herramientas de la tira, el interruptor de animaciones y
  después cada post-it por orden (el propio post-it, su texto, sus tres colores y "Borrar").
  *Fuera del modo anotar* no son paradas de `Tab` (siguen en el árbol de accesibilidad como texto
  de solo lectura, "Post-it 2 de 5"). El post-it enfocado queda
  seleccionado y se anuncia como "Post-it 2 de 5". Con el foco **en el post-it** (no dentro del
  texto): **flechas** lo mueven un 1 % del calendario (`Mayús` un 5 %); **`Alt`+flechas** o
  **`[` / `]`** lo reducen / agrandan un 1 % (`Mayús` un 5 %; los corchetes existen porque
  `Alt+←/→` es "atrás/adelante" en algunos navegadores); **`Supr`** o **`Retroceso`** lo borran
  (una sola pulsación: ni mantenida ni con `Ctrl`/`Mayús`/`Alt`, para no borrar el siguiente);
  nunca se sale del calendario. Una ráfaga de pulsaciones cuenta como un
  solo paso de deshacer. Dentro del texto las flechas y `Supr` editan el texto, como siempre.
  `Esc` sale del modo anotar desde el post-it, la tira o el texto (no durante una composición
  de teclado IME).

## Tus datos
- **Dos pestañas abiertas:** si abres el calendario en dos pestañas del mismo navegador, cada
  cambio guardado en una aparece en la otra al momento y **nunca se pisan**: la pestaña que recibe
  el cambio lo adopta sin volver a escribirlo. Si lo recibido es ilegible, esa pestaña muestra el
  aviso de datos dañados en lugar de sobrescribir. Las anotaciones de un mes que cambian en otra
  pestaña recargan ese mes y su historial de deshacer.
- **Cierre de la pestaña:** lo escrito en un post-it o movido con el teclado un instante antes de
  cerrar se guarda al ocultar o cerrar la página.
- Se guardan solo en el **almacenamiento local de tu navegador**. Borrar los datos del
  sitio los elimina. Las anotaciones se guardan aparte, **un documento por mes**.
- Si los datos guardados resultan ilegibles, la app **no los sobrescribe**: guarda una
  copia de respaldo (en una clave que empieza por `…:corrupt-backup` del almacenamiento local; las copias posteriores llevan un sufijo `:<marca de tiempo>`; para leerla:
  DevTools > Aplicación/Almacenamiento > Almacenamiento local > clave que empieza por
  `…:corrupt-backup`, o `localStorage.getItem(clave)` en la consola), te lo avisa y te deja elegir **"Empezar de cero"**. Lo mismo vale para
  las anotaciones: un aviso propio ("Las anotaciones de este mes están dañadas…") afecta solo a
  ese mes, no se sobrescribe nada mientras dure y "Empezar de cero" recupera únicamente ese
  mes. Si no se pudo hacer la copia, pide una segunda confirmación antes de borrar lo ilegible.
- Si el navegador no permite guardar (modo privado, almacenamiento lleno), verás un aviso
  (uno para las tareas y otro para las anotaciones, si ambos aplican) y lo que hagas no se
  conservará al recargar: "El almacenamiento está lleno. Tus últimas anotaciones no se
  guardaron."

## Tipografía
El texto de lectura usa **Lora** (servida desde el propio paquete, sin CDN); *IM Fell English*
queda para el mes, los títulos grandes y los números de los días. Las fuentes se cambian en
`src/styles/theme.css` (`--font-body`, `--font-display`).

## Apariencia (tema)
El botón **Aa**, a la derecha de la barra (no aparece en el modo anotar), abre el panel
**Apariencia**: un cuadro no modal, sin tapar el calendario, para que veas el cambio al instante.
En **Tema** eliges **Bosque** (el de siempre), **Oscuro** o **Azulado claro**; con las flechas te mueves
dentro del grupo y cada elección se aplica y se guarda al momento. `Esc` o **Cerrar** lo cierran y el
foco vuelve al botón; mientras está abierto no se pasa de mes con la rueda ni con `Re Pág` / `Av Pág`.
Los tres temas cumplen el contraste AA. El tema se guarda en este navegador (`prefs`) y se aplica antes
de pintar, sin parpadeo; cambiarlo nunca toca tus tareas, carpetas ni anotaciones.

## Animaciones y reducir movimiento
Arriba a la derecha de la barra hay un botón pequeño (**◐ / ▶ / ■**) que decide si hay
animaciones. Cada clic pasa al siguiente estado y el lector de pantalla lo anuncia:
- **Animaciones: sistema** (por defecto): se sigue la preferencia del sistema **"reducir
  movimiento"** (`prefers-reduced-motion`).
- **Animaciones: activadas**: siempre hay animaciones, aunque el sistema pida reducirlas.
- **Animaciones: desactivadas**: nunca hay animaciones, aunque el sistema las permita.

Sin animaciones se apagan **todas**, a propósito: el crecimiento de los días, el globo al
abrirse, las brasas al finalizar una tarea, el cambio de tamaño de filas y columnas y los
efectos al pasar el ratón; el día expandido solo aparece con un fundido breve. La elección se
recuerda en este navegador (si no se puede guardar, se vuelve a "sistema" al recargar). El botón
sigue visible en el modo anotar, fijo a la derecha de la tira del pincel. En pantallas estrechas (hasta 560 px) el título del mes se oculta mientras anotas y la tira del pincel se desplaza de lado (el foco con `Tab` la desplaza sola), así el interruptor y todas las herramientas siguen a mano.

Si crees que **no ves animaciones** estando en "sistema", es el sistema el que las desactiva.
En Windows 10/11 la preferencia se activa cuando **"Mostrar animaciones en Windows"** está
desactivado:
- Windows 11: *Configuración > Accesibilidad > Efectos visuales > Efectos de animación*.
- Windows 10: *Configuración > Accesibilidad > Pantalla > Mostrar animaciones en Windows*.

Actívalo y recarga la página, o simplemente pulsa el botón hasta "activadas". En macOS es
*Ajustes del Sistema > Accesibilidad > Pantalla > Reducir movimiento*, y en Linux depende del
entorno de escritorio.

## Teclado
| Tecla | Acción |
|---|---|
| `N` | Nueva tarea |
| `A` | Entrar o salir del modo anotar (solo en la vista Mes) |
| `1` `2` `3` `4` | Vista Mes / 1 semana / 2 semanas / 3 semanas (misma guarda que `N` y `A`: no en campos de texto, con capas abiertas ni en modo anotar) |
| `Esc` | Cerrar globo, día expandido o modo anotar (también desde un post-it o su texto) |
| `M` | Levantar la tarea enfocada para moverla; flechas para elegir destino (en semanas: ← → día, ↑ ↓ 15 min, `Mayús` 1 h), `Espacio`/`Intro` para soltar, `Esc` para cancelar |
| Flechas / `Enter` | Moverse entre días y abrir el seleccionado (con el foco en la celda; `Tab` recorre después las tareas de ese día) |
| Flechas / `Inicio` / `Fin` (en la bandeja) | Moverse entre los chips de pendientes; `Intro` abre el globo del chip |
| `Re Pág` / `Av Pág` | Con el foco en la rejilla: mes (vista Mes) o semana (vistas de semanas) anterior / siguiente |
| `R` | Con el foco en un bloque con hora (semanas): cambiar su duración con ↑ ↓ (`Intro` acepta, `Esc` cancela) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Deshacer / rehacer (solo en modo anotar: trazos, goma y post-its) |
| `Tab` / `Mayús+Tab` | En modo anotar: herramientas, interruptor de animaciones, luego post-its. Fuera: botones de la barra (incluido el interruptor), la rejilla (**una sola parada**; desde la celda enfocada, `Tab` recorre las tareas visibles de ese día y su "+N más", los demás días no suman paradas) y la bandeja (**una sola parada** para todos los chips) |
| Flechas (en un post-it, solo en modo anotar) | Mover un 1 % del calendario; con `Mayús`, un 5 % |
| `Alt`+flechas o `[` `]` (en un post-it) | Redimensionar un 1 %; con `Mayús`, un 5 % |
| `Supr` / `Retroceso` (en un post-it) | Borrar el post-it enfocado (una pulsación sin modificadores; dentro del texto editan el texto) |
