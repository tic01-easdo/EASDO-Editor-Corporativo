# CLAUDE.md

Este archivo orienta a Claude Code (claude.ai/code) cuando trabaja con el código de este repositorio.

**Responde siempre al usuario en castellano.**

## Resumen

"Oficina" es un editor de documentos estático, que funciona solo en el navegador, para documentos corporativos e institucionales en español (con la cabecera de EASDO; por ejemplo, "RESOLUCIÓN GENERAL"). Está hecho con HTML y CSS sin frameworks y un único archivo de JavaScript sobre Editor.js. No hay paso de compilación, gestor de paquetes, linter ni pruebas. Todos los textos de la interfaz, avisos (toasts), `aria-label` y mensajes de consola están en español: los textos nuevos también deben ir en español.

## Puesta en marcha

Sirve la carpeta con cualquier servidor estático y abre `index.html`:

```powershell
py -3 -m http.server 8000    # o bien: python -m http.server 8000
```

Editor.js y sus complementos (`@editorjs/editorjs`, `header`, `paragraph`, `list`, `table` y `editorjs-undo`) se cargan desde jsDelivr con versiones fijas en `index.html`, así que hace falta conexión a Internet. `notas.html` (antes `localhost.html`) es una página auxiliar del usuario, reutilizada de un proyecto anterior ("Temporizador"), que sirve de acceso directo con las instrucciones para lanzar el servidor, enlaces a `localhost:8000` y al repositorio de GitHub, y los pasos de Git para subir cambios. No forma parte de la aplicación del editor.

Hay dos pruebas automáticas: `tests/table_test.py`, de los cuadros para mover y editar filas y columnas de las tablas, y `tests/undo_test.py`, del deshacer/rehacer. Esta última abre el editor en Chrome sin ventana con Playwright (`pip3 install --user playwright`), usa los menús de los bloques y comprueba Ctrl/Cmd+Z y Ctrl/Cmd+Y. Ambas usan Playwright y se lanzan con el servidor en marcha: `python3 tests/undo_test.py` y `python3 tests/table_test.py`. Todo lo demás se comprueba a mano en el navegador, incluida la vista previa de impresión, porque la sección `@media print` de `css/styles.css` cambia el estilo de la página al imprimir.

## Arquitectura

EDITOR b1.6/
├── css/
│   └── styles.css
├── docs/
│   └── RESOLUCIÓN GENERAL.json
├── img/
│   ├── bocetos/          (bocetos e imágenes de trabajo, no se usan en la aplicación)
│   └── EASDO_cabecera_oficial.png
├── js/
│   └── editor.js
├── tests/
│   ├── table_test.py
│   └── undo_test.py
├── .gitattributes
├── CLAUDE.md
├── documentacion.html
├── index.html
├── notas.html
└── README.md

- `index.html`: estructura de la aplicación (barra lateral y barra superior con Cargar/Imprimir/Guardar) y el `article.document-page`, que contiene la imagen fija de la cabecera, el campo `#documentHeading`, el `#documentTitle` editable (contenteditable), el contenedor de Editor.js `#editor` y el pie (`#footerReference` y el número de página, en la misma fila: columnas 1 y 2 de la cuadrícula de `.document-footer`). El pie conserva también, en último lugar, `#documentDate`, la fecha del día que rellena `editor.js`, pero está oculta con el atributo `hidden` porque de momento no se usa; si se quita `hidden` para recuperarla, caerá en una segunda fila del pie y habrá que darle sitio en la cuadrícula. En el HTML queda una barra de inserción comentada (botones `data-block`); `editor.js` sigue conectando cualquier botón `[data-block]` mediante `addBlock()`.
- `js/editor.js`: todo lo demás, en un único script global (sin módulos):
  - **Herramientas propias de Editor.js**: `SignatureTool` (`signature`) y `DatosTool` (`datos`), además de las que extienden complementos (`HeaderTool`, `ListTool`). Cuando un bloque tiene dos estados, el menú muestra una sola opción que alterna y dice lo que pasará al pulsarla. Las opciones propias de un bloque van en su `renderSettings()` y no como ajuste de bloque (*tune*): Editor.js pone un separador entre las de `renderSettings()` y las generales (Move up, Delete, Move down), mientras que los *tunes* se mezclan con estas últimas sin separador.
  - **Bloque `signature`**: de 1 a 3 firmas (`SIGNATURE_MAX`) en una cuadrícula de 3 columnas (`.firma-block`), con datos `{signatures: [{label, name}], date?}`. Las firmas se añaden o quitan de una en una desde el menú del bloque (`renderSettings()`), que también permite añadir o quitar una fecha (`.firma-date`) sobre la primera firma; `date` solo se guarda si la fecha está presente.
  - **Bloque `header`**: `HeaderTool` extiende el `Header` de `@editorjs/header@2.8.8`, solo con el nivel H2. Envuelve el h2 en `.ce-header-block` y añade debajo `.ce-header-translation`, una línea editable del mismo cuerpo y grosor 300 para el otro idioma (placeholder «TÍTOL»; el h2 tiene «TÍTULO»); ambas en mayúsculas con `text-transform`. Un encabezado nuevo (sin `text`) empieza bilingüe; el menú del bloque tiene, en lugar de los niveles, una opción que alterna entre «Monolingüe» (solo castellano, quita la segunda línea) y «Bilingüe» (la recupera si se había quitado, mientras no se recargue). `translation` solo se guarda en el modo bilingüe.
  - **Bloque `paragraph`**: `ParagraphTool` extiende el `Paragraph` de `@editorjs/paragraph@2.11.7` y añade al menú del bloque una opción que alterna entre «Tamaño pequeño» (7pt, para anotaciones y llamadas con *; aquí, Small) y «Tamaño normal». Los datos son `{text, size?}`; `size: "small"` solo se guarda en el tamaño pequeño. Small va en cursiva por defecto; quitarla de un fragmento deja un `<span style="font-style: normal">`, que el saneado del párrafo conserva. La cursiva necesita las variantes `ital` de Roboto Condensed en `index.html`, porque `font-synthesis: none` impide simularla. Intro inserta un `<br>` dentro del bloque (`enableLineBreaks` y `execCommand("insertLineBreak")`); los bloques nuevos se crean con +. Como los bloques no se dividen entre páginas, un texto muy largo conviene repartirlo en varios.
  - **Bloque `list`**: `ListTool` extiende el `List` de `@editorjs/list@1.9.0` y añade `columns` (1 a 3, `LIST_MAX_COLUMNS`; solo se guarda si es mayor que 1), que se cambia con «Añadir columna»/«Quitar columna» en el menú del bloque. `.cdx-list--columns` usa columnas CSS de tercios con el hueco de `.firma-grid` (con 2 columnas el tercer tercio queda libre gracias a un salto forzado final en `::after`, con `data-columns="2"`; sin él, el equilibrado de columnas partiría la primera: 9 → 4 · 1 · 4), así que cada columna tiene su propia altura. Un `MutationObserver` recalcula `ceil(elementos / columnas)` y marca con `data-column-start` (salto `break-before: column`) el elemento que abre cada columna, que se llena de arriba abajo (7 en 3 → 3 · 3 · 1); la numeración sigue el orden del DOM y continúa entre columnas. El menú añade un tercer estilo, «Con headings» (`style: "headings"`): como la librería no puede alinear filas, `ListTool` dibuja su propia cuadrícula `.cdx-list-headings` (un encabezado subrayado por columna y filas alineadas; Intro añade una fila y Retroceso borra una vacía). En ese estilo `items` va por filas e incluye las celdas vacías, y `headings` guarda un texto por columna. Al pasar desde una lista se conserva la disposición; al volver se lee columna a columna, sin celdas vacías ni encabezados.
  - **Bloque `table`**: `TableTool` extiende el `Table` de `@editorjs/table@2.4.5`. `colWidths` (porcentajes; solo se guarda si se han cambiado) se ajusta arrastrando los bordes de `.tc-col-resizers`; al añadir una columna, la nueva toma la mitad del ancho de la que tiene a su izquierda (o de la más ancha, si esa es muy estrecha), y sin `colWidths` se reparten por igual. Los cuadros del borde superior e izquierdo son los `.tc-toolbox__toggler` de la librería con otro aspecto (`setupGrip()`): un clic abre su menú y al arrastrarlos `startMove()` mueve la columna, con su ancho, o la fila. Una tabla nueva empieza con encabezado; el menú del bloque alterna entre «Quitar encabezado», que saca la primera fila y la recuerda en `removedHeading` (no se guarda; las operaciones de columnas también se le aplican), y «Añadir encabezado», que la recupera o añade una vacía. Eliminar la fila de encabezado desde su cuadro hace lo mismo. Con encabezado, la primera fila no se mueve ni nada se coloca encima. Cada menú tiene solo añadir (a la derecha o debajo) y eliminar: `setupGrip()` oculta la opción de la librería que añade a la izquierda o encima. `getData()` se sustituye para conservar las filas vacías, que la librería descarta al guardar. Los + de los bordes (`TABLE_ADD_BUTTON_ICON`) comparten dibujo, solo se ven con el ratón sobre la tabla y solo responden en el propio botón. Los textos del menú se traducen en `i18n`, en la configuración de `new EditorJS(...)`. Depende de métodos internos de la librería: revisar al actualizarla.
  - **Bloque `datos`**: una cuadrícula CSS de 7 columnas (`.datos-grid` en el CSS) con celdas `{header, content, span}`; `span` se limita a valores de 1 a 6. Las celdas se añaden con «Crear celda» en el menú del bloque (`renderSettings()`, que llama a `addCell()`); cada celda tiene su propio menú para cambiar el ancho y eliminarla. `updateRowStarts()` usa un `ResizeObserver` y `getBoundingClientRect` para marcar con `.is-row-start` la primera celda de cada fila visible (sirve para los bordes), así que hay que volver a ejecutarla tras cualquier cambio que afecte a la disposición.
  - **Título**: un div contenteditable (no un input) que admite saltos de línea y grosor de letra por selección (`500`/`300`) mediante `<span data-font-weight>`. Su HTML siempre pasa por `sanitizeTitleMarkup()`, que solo permite texto, `<br>` y esos span. La longitud máxima se controla a mano con `data-maxlength` en los manejadores de `beforeinput` y `paste`.
  - **Guardado**: guardado automático en `localStorage` con la clave `oficina-document-v1` a través de `storeDocument()`, con una espera de 650 ms sobre un `saveTimer` compartido. El mismo bloque de espera, guardado y error está duplicado en el `onChange` de Editor.js y en los manejadores de entrada del encabezado, el título y el pie.
  - **Deshacer/rehacer**: lo hace el complemento `editorjs-undo@2.0.28` (`window.Undo`, cargado en `index.html`), creado en `editor.isReady` con Ctrl/Cmd+Z para deshacer y Ctrl+Y o Ctrl+Shift+Z para rehacer. Observa con un `MutationObserver` el DOM de los bloques y guarda instantáneas de `editor.save()`; solo cubre los bloques de Editor.js, así que el título, `#documentHeading` y el pie usan el deshacer nativo del navegador dentro de cada campo. `patchUndo()` corrige dos fallos del complemento con los cambios hechos desde el menú del bloque: cada paso apunta al bloque que cambió (tras usar el menú, Editor.js no tiene bloque actual), y al deshacer se sustituye el bloque entero en lugar de usar `blocks.update()`, que mezcla los datos y no borraría claves opcionales como `date`, `translation` o `columns`. Además, como el complemento solo escucha los atajos dentro de `#editor` y muchas opciones del menú dejan el foco en `<body>`, un `keydown` en `document` le pasa Ctrl/Cmd+Z, Ctrl+Y y Ctrl+Shift+Z cuando el foco no está en ningún campo. Tras cargar un archivo o crear un documento nuevo, `applyDocumentState()` (que comparten ambas acciones para sustituir el documento entero y guardarlo) llama a `resetUndoHistory()`, que reinicia el historial (`initialize()` + `clear()`) para que no se pueda deshacer hasta el documento anterior.
  - **Mover bloques** (`enableBlockDrag()`): se arrastra el botón ⠿; un clic sin arrastrar abre el menú. Como Editor.js 2.30.8 lo abre en `mousedown`, ese evento se intercepta en captura y se reenvía al soltar si el ratón no se ha movido. Al soltar se usa `editor.blocks.move()`; el CSS oculta «Move up» y «Move down» del menú. En `patchUndo()`, un paso que cambia la lista de bloques (mover, insertar, clonar o borrar) se deshace y rehace con `editor.blocks.render()`, porque el complemento rehace mal algunos. Solo funciona con ratón. Revisar al actualizar Editor.js.
  - **Posición de + y ⠿** (`alignBlockToolbar()`): el dibujo empieza a la altura de lo primero que se ve del bloque, sin contar márgenes ni rellenos: la línea superior de las cajas (`TOOLBAR_BOX_SELECTOR`) o la parte alta de las mayúsculas del texto (`TOOLBAR_TEXT_SELECTOR`). Un `MutationObserver` corrige el `top` que Editor.js escribe en `.ce-toolbar`. Un tipo de bloque nuevo debe añadirse a uno de los dos selectores. Revisar al actualizar Editor.js.
  - **Clonar** (`CloneTune`): ajuste de bloque global (`tunes: ["clone"]`), así que aparece en el menú de todos los bloques junto a «Delete»; inserta debajo una copia de los datos del bloque. No es un tipo de bloque.
  - **Paginación** (`paginateDocument()`, al final del archivo): el editor muestra el documento en hojas A4 separadas, igual que al imprimir. Los bloques que invadirían el pie reciben el atributo `data-page-break` y un margen `--page-break` que los lleva a la hoja siguiente; un bloque de encabezado se mueve junto con el bloque que lo sigue. `#pageLayer` dibuja las hojas y repite la cabecera y el pie (referencia, la fecha oculta y "PÁGINA X DE N") a partir de la página 2, mientras que la página 1 usa los elementos reales. El pie se puede editar en todas las páginas con el mismo texto: el de las copias pasa su valor a `#footerReference` y lanza su evento `input`; las hojas solo se reconstruyen al cambiar el número de páginas, para no perder el foco. Al imprimir, esos mismos bloques reciben `break-before: page` y `--page-content-top`, porque Chrome recorta los márgenes en los saltos de página no forzados. Un manejador de `beforeprint` recalcula la disposición con el ancho A4 (`.is-printing`). La paginación se vuelve a ejecutar mediante un `ResizeObserver` y desde `onChange`. Los bloques nunca se dividen entre páginas, así que un bloque más alto que una página se superpondrá al pie.
  - **Cargar y guardar archivos** (`#loadButton`/`#loadFileInput` y `#saveButton`/`saveDocumentToFile()`): al guardar se abre el diálogo «Guardar como» (`showSaveFilePicker`) o, si no está disponible, se descarga un archivo JSON con el nombre del título; al cargar, el archivo pasa por `validateDocument()`, que rechaza cualquier bloque cuyo `type` no esté en `SUPPORTED_BLOCKS`.

### Propuestas y pendientes (temporal)

La barra lateral tiene un cuadro de notas para las propuestas y cambios pendientes de la aplicación; conviene leer `docs/pendientes.txt` antes de ponerse a cambiar cosas. `js/pendientes.js` lo lee al abrir y «Guardar notas» lo escribe (`showOpenFilePicker`, con el archivo recordado en IndexedDB; si no está disponible, lo descarga). Lo no guardado se conserva en `localStorage` (`oficina-pendientes`) y, si el archivo ha cambiado entretanto, se juntan ambos textos en lugar de pisarlo. Se comparte con commit y push. Es provisional: para quitarlo, borrar `js/pendientes.js`, `docs/pendientes.txt`, la sección `.sidebar-notes` y su `<script>` en `index.html`, el bloque `.sidebar-notes` de `css/styles.css` y este apartado.

### Formato JSON del documento

```json
{ "app": "Oficina", "version": 1, "title": "...", "titleMarkup": "...",
  "documentHeading": "...", "footerText": "...", "updatedAt": "fecha ISO",
  "blocks": [ /* bloques de Editor.js */ ] }
```

Un bloque `header` bilingüe añade `translation` a sus datos: `{text, level: 2, translation}`.

No se mantiene compatibilidad con formatos anteriores: los documentos guardados son de prueba y pueden dejar de abrirse bien al cambiar el formato. En `docs/` hay un documento guardado de ejemplo (`RESOLUCIÓN GENERAL.json`) que sirve para probar la carga. Las limitaciones del diálogo de guardado están en `documentacion.html`.

### Añadir un tipo de bloque

Un tipo de bloque nuevo debe añadirse en todos estos sitios: la configuración `tools` de `new EditorJS(...)`, `SUPPORTED_BLOCKS` (si no, la carga lo rechaza), el mapa de datos por defecto de `addBlock()` y el `switch` de `countWords()` (si no, sus palabras no se cuentan). Añade sus estilos a `css/styles.css`, con reglas de impresión si hacen falta.

## Estilos

`css/styles.css` define variables de diseño en `:root` (`--ink`, `--navy`, `--line`, etc., además de la geometría de la página `--page-height`/`--page-margin-*`/`--page-gap`; `PAGE_HEIGHT_MM` en `editor.js` debe coincidir con `--page-height`). También sobrescribe clases de Editor.js (`.ce-*` y los popovers; el popover del grosor del título reutiliza el marcado de `ce-popover`) y tiene puntos de corte adaptables en 900px y 680px, además de una sección `@media print`. La fuente es Roboto Condensed, de Google Fonts; el texto de las opciones de los popovers usa Geist Mono (`--font-ui`). El tamaño del texto y de los iconos, el grosor de su trazo y la distancia entre opciones de los popovers se ajustan con las variables `--popover-*` de `:root`. Los popovers de Editor.js ocultan con CSS el buscador, «Convert to» y su separador, con selectores que dependen de Editor.js 2.30.8.
