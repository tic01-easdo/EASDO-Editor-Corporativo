"use strict";

const STORAGE_KEY = "oficina-document-v1";
const DEFAULT_TITLE = "RESOLUCIÓN";
const DEFAULT_TITLE_FONT_WEIGHT = "500";
const TITLE_FONT_WEIGHTS = new Set(["500", "300"]);
const DEFAULT_DOCUMENT_HEADING = "ESCUELA DE ARTE Y SUPERIOR DE DISEÑO DE ORIHUELA";
const DEFAULT_FOOTER_TEXT = "SAIC-PX-XX_ANEXO X_VX_10/06/2024 NOMBRE ACLARATORIO DEL DOCUMENTO";
const SUPPORTED_BLOCKS = new Set(["paragraph", "header", "list", "table", "datos", "signature"]);
const PAGE_HEIGHT_MM = 297;
const PAGE_FOOTER_SPACE_MM = 6;
const DATOS_COLUMNS = 7;
const SIGNATURE_MAX = 3;
const SIGNATURE_DEFAULT_LABEL = "FIRMADO / SIGNAT";
// Texto real (se guarda y se imprime) de las firmas nuevas; las guardadas no cambian.
const SIGNATURE_DEFAULT_NAME = "NOMBRE, APELLIDOS / NOM, COGNOMS";

class SignatureTool {
    static get toolbox() {
        return {
            title: "Firma",
            icon: '<svg width="18" height="18" viewBox="0 0 20 20"><path d="M3 15c2-1.5 2.5-7 4-7 1.7 0-.2 6 1.2 6 1.2 0 1.5-3.2 2.7-3.2 1.1 0 .7 2.2 2 2.2 1 0 1.7-.5 2.8-1.3M3 18h14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
        };
    }

    constructor({ data, block }) {
        const value = data || {};
        const signatures = Array.isArray(value.signatures) ? value.signatures : [];
        this.signatures = signatures.slice(0, SIGNATURE_MAX).map(signature => {
            const item = signature && typeof signature === "object" ? signature : {};
            return {
                label: typeof item.label === "string" ? item.label : SIGNATURE_DEFAULT_LABEL,
                name: typeof item.name === "string" ? item.name : ""
            };
        });
        if (!this.signatures.length) {
            this.signatures.push({ label: SIGNATURE_DEFAULT_LABEL, name: SIGNATURE_DEFAULT_NAME });
        }
        this.date = typeof value.date === "string" ? value.date : null;
        this.block = block;
    }

    render() {
        const wrapper = document.createElement("div");
        wrapper.className = "firma-block";

        const grid = document.createElement("div");
        grid.className = "firma-grid";

        wrapper.append(grid);
        this.wrapper = wrapper;
        this.grid = grid;
        this.dateField = null;
        if (this.date !== null) {
            this.addDate(this.date);
        }
        this.signatures.forEach(signature => this.appendSignature(signature));
        return wrapper;
    }

    renderSettings() {
        const count = this.grid.children.length;
        return [
            this.dateField
                ? {
                    icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M4 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
                    title: "Quitar fecha",
                    closeOnActivate: true,
                    onActivate: () => {
                        this.dateField.remove();
                        this.dateField = null;
                        this.block.dispatchChange();
                    }
                }
                : {
                    icon: '<svg width="12" height="12" viewBox="0 0 16 16"><rect x="2.5" y="3.5" width="11" height="10" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
                    title: "Añadir fecha",
                    closeOnActivate: true,
                    onActivate: () => {
                        this.addDate(formatSignatureDate(new Date()));
                        this.dateField.querySelector(".firma-date-value").focus();
                        this.block.dispatchChange();
                    }
                },
            {
                icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M8 4v8M4 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
                title: "Añadir firma",
                isDisabled: count >= SIGNATURE_MAX,
                closeOnActivate: true,
                onActivate: () => {
                    this.addSignature();
                    this.block.dispatchChange();
                }
            },
            {
                icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M4 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
                title: "Quitar última firma",
                isDisabled: count <= 1,
                closeOnActivate: true,
                onActivate: () => {
                    this.grid.lastElementChild.remove();
                    this.block.dispatchChange();
                }
            }
        ];
    }

    addSignature() {
        if (this.grid.children.length >= SIGNATURE_MAX) {
            return;
        }
        this.appendSignature({ label: SIGNATURE_DEFAULT_LABEL, name: SIGNATURE_DEFAULT_NAME });
        // Seleccionado, para que al escribir se sustituya.
        const name = this.grid.lastElementChild.querySelector(".firma-name");
        name.focus();
        window.getSelection().selectAllChildren(name);
    }

    addDate(value) {
        const field = document.createElement("div");
        field.className = "firma-date";

        const label = document.createElement("div");
        label.className = "firma-date-label";
        label.textContent = "FECHA / DATA";

        const date = document.createElement("div");
        date.className = "firma-date-value";
        date.contentEditable = "true";
        date.setAttribute("role", "textbox");
        date.setAttribute("aria-label", "Fecha de la firma");
        date.dataset.placeholder = "DD / MM / AAAA";
        date.textContent = value;

        field.append(label, date);
        this.wrapper.prepend(field);
        this.dateField = field;
    }

    appendSignature(signature) {
        const number = this.grid.children.length + 1;
        const item = document.createElement("div");
        item.className = "firma";

        const label = document.createElement("div");
        label.className = "firma-label";
        label.contentEditable = "true";
        label.setAttribute("role", "textbox");
        label.setAttribute("aria-label", `Encabezado de la firma ${number}`);
        label.dataset.placeholder = SIGNATURE_DEFAULT_LABEL;
        label.textContent = signature.label;

        const name = document.createElement("div");
        name.className = "firma-name";
        name.contentEditable = "true";
        name.setAttribute("role", "textbox");
        name.setAttribute("aria-label", `Nombre de la firma ${number}`);
        name.dataset.placeholder = "NOMBRE Y APELLIDOS";
        name.textContent = signature.name;

        const space = document.createElement("div");
        space.className = "firma-space";

        item.append(label, name, space);
        this.grid.append(item);
    }

    save() {
        const data = {
            signatures: Array.from(this.grid.children, item => ({
                label: item.querySelector(".firma-label").textContent.trim(),
                name: item.querySelector(".firma-name").textContent.trim()
            }))
        };
        if (this.dateField) {
            data.date = this.dateField.querySelector(".firma-date-value").textContent.trim();
        }
        return data;
    }
}

const LIST_MAX_COLUMNS = 3;
const LIST_HEADINGS_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M5 8h5M14 8h5"/><path stroke="currentColor" stroke-linecap="round" stroke-width="1.2" d="M5 12h5M14 12h5M5 16h5M14 16h5"/></svg>';

// Lista repartida en 1 a 3 columnas (dato columns). Se llenan de arriba abajo con
// ceil(elementos / columnas) filas, así que con 7 elementos en 3 columnas quedan 3 · 3 · 1.
// El CSS usa siempre 3 columnas; con 2, un salto final (data-columns) deja vacía la tercera.
//
// El estilo «headings» (Con headings) pone un encabezado sobre cada columna y alinea las filas.
// La lista de la librería no puede alinear filas, así que dibuja su propia cuadrícula; en ese
// estilo, items va por filas (incluidas las celdas vacías) y headings tiene un texto por columna.
class ListTool extends List {
    constructor(options) {
        super(options);
        const columns = Number(options.data && options.data.columns);
        this.columns = Number.isInteger(columns) ? Math.min(Math.max(columns, 1), LIST_MAX_COLUMNS) : 1;
        const headings = options.data && options.data.headings;
        this.headings = Array.isArray(headings) ? headings.slice(0, LIST_MAX_COLUMNS) : [];
        this.block = options.block;
    }

    static get sanitize() {
        return { ...super.sanitize, headings: { br: true } };
    }

    // El contenedor es fijo: dentro va el ul/ol de la librería o la cuadrícula de «headings».
    render() {
        this.root = document.createElement("div");
        if (this._data.style === "headings") {
            this.drawGrid(this.toRows(this._data.items));
        } else {
            this.drawList();
        }
        return this.root;
    }

    drawList() {
        this.grid = null;
        this.root.replaceChildren(super.render());
        this.observeColumns();
    }

    // Cambiar entre viñetas y numerada sustituye el ul/ol por uno nuevo. Al pasar a «headings»
    // se conserva la disposición (de arriba abajo); al volver se lee columna a columna.
    toggleTune(style) {
        const current = this._data.style;
        if (style === current) {
            return;
        }
        if (style === "headings") {
            const items = super.save().items;
            const count = Math.max(Math.ceil(items.length / this.columns), 1);
            const rows = Array.from({ length: count }, (_, row) =>
                Array.from({ length: this.columns }, (__, column) => items[column * count + row] || ""));
            this.columnObserver.disconnect();
            this._data.style = style;
            this.drawGrid(rows);
        } else if (current === "headings") {
            const rows = this.readRows();
            const items = [];
            for (let column = 0; column < this.columns; column++) {
                rows.forEach(row => row[column] && items.push(row[column]));
            }
            this._data.style = style;
            this._data.items = items;
            this.drawList();
        } else {
            super.toggleTune(style);
            this.observeColumns();
            return;
        }
        this.block.dispatchChange();
    }

    toRows(items) {
        const rows = [];
        for (let index = 0; index < items.length; index += this.columns) {
            rows.push(Array.from({ length: this.columns }, (_, column) => items[index + column] || ""));
        }
        return rows.length ? rows : [Array(this.columns).fill("")];
    }

    drawGrid(rows) {
        const grid = document.createElement("div");
        grid.className = `${this.api.styles.block} cdx-list-headings`;
        for (let column = 0; column < this.columns; column++) {
            grid.append(this.createCell("heading", column, this.headings[column]));
        }
        rows.forEach(row => row.forEach((value, column) => grid.append(this.createCell("cell", column, value))));
        if (!this.readOnly) {
            grid.addEventListener("keydown", event => this.onGridKeydown(event));
        }
        this.root.replaceChildren(grid);
        this.grid = grid;
    }

    createCell(type, column, value = "") {
        const cell = document.createElement("div");
        cell.className = `cdx-list-headings__${type}`;
        cell.style.gridColumnStart = column + 1;
        cell.contentEditable = this.readOnly ? "false" : "true";
        cell.setAttribute("role", "textbox");
        cell.setAttribute("aria-label", type === "heading"
            ? `Encabezado de la columna ${column + 1}`
            : `Texto de la columna ${column + 1}`);
        if (type === "heading") {
            cell.dataset.placeholder = "ENCABEZADO";
        }
        cell.innerHTML = value;
        return cell;
    }

    // Al vaciar un campo, el navegador puede dejar un <br>.
    cellValue(cell) {
        return cell.textContent.trim() ? cell.innerHTML : "";
    }

    getCells(type) {
        return Array.from(this.grid.querySelectorAll(`.cdx-list-headings__${type}`));
    }

    readHeadings() {
        this.headings = this.getCells("heading").map(cell => this.cellValue(cell));
        return this.headings;
    }

    readRows() {
        this.readHeadings();
        return this.toRows(this.getCells("cell").map(cell => this.cellValue(cell)));
    }

    // Intro añade una fila (en la última, si está vacía, sale de la lista) y Retroceso borra una
    // fila vacía. Se detiene el evento para que Editor.js no parta ni una bloques.
    onGridKeydown(event) {
        const enter = event.key === "Enter" && !event.shiftKey && !event.isComposing;
        const backspace = event.key === "Backspace";
        if (!enter && !backspace && event.key !== "Delete") {
            return;
        }
        const cell = event.target.closest(".cdx-list-headings__heading, .cdx-list-headings__cell");
        if (!cell) {
            return;
        }

        if (!enter) {
            const selection = window.getSelection();
            if (!selection.isCollapsed) {
                event.stopPropagation();
                return;
            }
            const range = selection.getRangeAt(0).cloneRange();
            range.selectNodeContents(cell);
            if (backspace) {
                range.setEnd(selection.anchorNode, selection.anchorOffset);
            } else {
                range.setStart(selection.anchorNode, selection.anchorOffset);
            }
            event.stopPropagation();
            if (cell.textContent.trim() && range.toString().length) {
                return;
            }
        }
        event.preventDefault();
        event.stopPropagation();

        const cells = this.getCells("cell");
        const index = cells.indexOf(cell);
        const column = index < 0 ? this.getCells("heading").indexOf(cell) : index % this.columns;
        const row = index < 0 ? -1 : Math.floor(index / this.columns);
        const rowCount = cells.length / this.columns;
        const rowCells = cells.slice(row * this.columns, (row + 1) * this.columns);
        const emptyRow = row >= 0 && rowCount > 1 && rowCells.every(item => !item.textContent.trim());

        if (enter) {
            if (emptyRow && row === rowCount - 1) {
                rowCells.forEach(item => item.remove());
                this.api.blocks.insert();
                this.api.caret.setToBlock(this.api.blocks.getCurrentBlockIndex());
                return;
            }
            const added = Array.from({ length: this.columns }, (_, position) => this.createCell("cell", position));
            const next = cells[(row + 1) * this.columns];
            added.forEach(item => this.grid.insertBefore(item, next || null));
            added[column].focus();
        } else if (backspace && emptyRow) {
            const target = row > 0 ? cells[index - this.columns] : cells[index + this.columns];
            rowCells.forEach(item => item.remove());
            this.focusEnd(target);
        }
    }

    focusEnd(cell) {
        cell.focus();
        window.getSelection().selectAllChildren(cell);
        window.getSelection().collapseToEnd();
    }

    setColumns(columns) {
        if (this._data.style !== "headings") {
            this.columns = columns;
            this.updateColumns();
        } else {
            const rows = this.readRows();
            this.columns = columns;
            this.drawGrid(rows.map(row => Array.from({ length: columns }, (_, column) => row[column] || "")));
            this.headings = this.headings.slice(0, columns);
        }
        this.block.dispatchChange();
    }

    // La librería redibuja la lista entera al pegar; aquí se redibuja dentro del contenedor.
    onPaste(event) {
        const data = this.pasteHandler(event.detail.data);
        this._data.style = data.style;
        this._data.items = data.items;
        this.drawList();
    }

    observeColumns() {
        if (this.columnObserver) {
            this.columnObserver.disconnect();
        }
        this.columnObserver = new MutationObserver(() => this.updateColumns());
        this.columnObserver.observe(this._elements.wrapper, { childList: true });
        this.updateColumns();
    }

    updateColumns() {
        const wrapper = this._elements.wrapper;
        wrapper.classList.toggle("cdx-list--columns", this.columns > 1);
        if (this.columns > 1) {
            wrapper.dataset.columns = this.columns;
        } else {
            delete wrapper.dataset.columns;
        }
        // Se recorre la lista entera: al pulsar Intro, el navegador copia los atributos del li anterior.
        const items = wrapper.querySelectorAll(`.${this.CSS.item}`);
        const rows = Math.max(Math.ceil(items.length / this.columns), 1);
        items.forEach((item, index) => {
            item.toggleAttribute("data-column-start", this.columns > 1 && index > 0 && index % rows === 0);
        });
    }

    renderSettings() {
        return [
            ...super.renderSettings(),
            {
                icon: LIST_HEADINGS_ICON,
                label: "Con headings",
                isActive: this._data.style === "headings",
                closeOnActivate: true,
                onActivate: () => this.toggleTune("headings")
            },
            {
                icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M8 4v8M4 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
                title: "Añadir columna",
                isDisabled: this.columns >= LIST_MAX_COLUMNS,
                closeOnActivate: true,
                onActivate: () => this.setColumns(this.columns + 1)
            },
            {
                icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M4 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
                title: "Quitar columna",
                isDisabled: this.columns <= 1,
                closeOnActivate: true,
                onActivate: () => this.setColumns(this.columns - 1)
            }
        ];
    }

    save() {
        const data = this._data.style === "headings"
            ? { style: "headings", items: this.readRows().flat(), headings: this.readHeadings() }
            : { ...super.save() };
        if (this.columns > 1) {
            data.columns = this.columns;
        }
        return data;
    }
}

// Icono H2 de @editorjs/header@2.8.8, para «Monolingüe» y «Bilingüe».
const HEADER_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M6 7L6 12M6 17L6 12M6 12L12 12M12 7V12M12 17L12 12"/><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M16 11C16 10 19 9.5 19 12C19 13.9771 16.0684 13.9997 16.0012 16.8981C15.9999 16.9533 16.0448 17 16.1 17L19.3 17"/></svg>';

// Encabezado H2 con una segunda línea en otro idioma (dato translation). Un encabezado nuevo
// (sin text) empieza bilingüe; «Monolingüe» en el menú lo deja solo en castellano y borra esa línea.
class HeaderTool extends Header {
    constructor(options) {
        super(options);
        const data = options.data || {};
        this.translation = typeof data.translation === "string" ? data.translation
            : data.text === undefined ? "" : null;
        this.block = options.block;
    }

    static get sanitize() {
        return { ...super.sanitize, translation: {} };
    }

    render() {
        this.wrapper = document.createElement("div");
        this.wrapper.className = "ce-header-block";
        this.wrapper.append(super.render());
        if (this.translation !== null) {
            this.addTranslation(this.translation);
        }
        return this.wrapper;
    }

    addTranslation(value = "") {
        const line = document.createElement("div");
        line.className = "ce-header-translation";
        line.contentEditable = this.readOnly ? "false" : "true";
        line.setAttribute("role", "textbox");
        line.setAttribute("aria-label", "Traducción del encabezado");
        line.dataset.placeholder = "TÍTOL";
        line.innerHTML = value;
        this.wrapper.append(line);
        this.wrapper.classList.add("is-bilingual");
        this.translationLine = line;
    }

    // El texto quitado se recuerda para recuperarlo si se vuelve a «Bilingüe»; no se guarda.
    removeTranslation() {
        this.removedTranslation = this.translationLine.innerHTML;
        this.translationLine.remove();
        this.translationLine = null;
        this.wrapper.classList.remove("is-bilingual");
    }

    renderSettings() {
        return [
            {
                icon: HEADER_ICON,
                label: this.translationLine ? "Monolingüe" : "Bilingüe",
                closeOnActivate: true,
                onActivate: () => {
                    if (this.translationLine) {
                        this.removeTranslation();
                    } else {
                        this.addTranslation(this.removedTranslation);
                        this.translationLine.focus();
                    }
                    this.block.dispatchChange();
                }
            }
        ];
    }

    // Header guarda el innerHTML del elemento que recibe, que aquí sería el contenedor.
    save() {
        const data = super.save(this._element);
        if (this.translationLine) {
            data.translation = this.translationLine.innerHTML;
        }
        return data;
    }
}

const PARAGRAPH_ICON = '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M3 5V3h10v2M8 3v10M6 13h4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PARAGRAPH_SMALL_ICON = '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M5 8V7h6v1M8 7v6M7 13h2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Párrafo con un tamaño «Small» (dato size) para anotaciones y llamadas con *.
class ParagraphTool extends Paragraph {
    constructor(options) {
        super(options);
        this.small = Boolean(options.data && options.data.size === "small");
        this.block = options.block;
    }

    static get sanitize() {
        // En Small el texto va en cursiva por defecto: al quitarla de un fragmento, el navegador
        // lo envuelve en un span con font-style: normal, que hay que conservar al guardar.
        const span = element => element.style.fontStyle === "normal" ? { style: true } : false;
        return { text: { ...super.sanitize.text, span }, size: {} };
    }

    // Intro no crea otro bloque: se añaden bloques con el botón +.
    static get enableLineBreaks() {
        return true;
    }

    render() {
        const element = super.render();
        element.classList.toggle("is-small", this.small);
        if (!this.readOnly) {
            element.addEventListener("keydown", event => {
                // Con el menú «/» abierto, Intro elige una opción y ya llega anulado.
                if (event.key !== "Enter" || event.defaultPrevented || event.isComposing) {
                    return;
                }
                event.preventDefault();
                // Sin esto Chrome crea <div>, que el saneado (solo <br>) borraría al guardar.
                document.execCommand("insertLineBreak");
            });
        }
        return element;
    }

    setSmall(small) {
        this.small = small;
        this._element.classList.toggle("is-small", small);
        this.block.dispatchChange();
    }

    renderSettings() {
        return [
            {
                icon: this.small ? PARAGRAPH_ICON : PARAGRAPH_SMALL_ICON,
                label: this.small ? "Tamaño normal" : "Tamaño pequeño",
                closeOnActivate: true,
                onActivate: () => this.setSmall(!this.small)
            }
        ];
    }

    save(element) {
        const data = super.save(element);
        if (this.small) {
            data.size = "small";
        }
        return data;
    }
}

// Stretch/Collapse no tienen efecto: el CSS ya quita el max-width a todos los bloques.
// Se ocultan del menú de la tabla; para recuperarlas, pon TABLE_SHOW_STRETCH a true.
const TABLE_SHOW_STRETCH = false;
const TABLE_MAX_COLUMNS = 10;
const TABLE_COLUMN_STEP = 5;
const TABLE_COLUMN_MIN = 5;
const TABLE_COLUMN_GRIP_ICON = '<svg width="5" height="3" viewBox="0 0 5 3" shape-rendering="crispEdges"><path d="M.5 0v3M2.5 0v3M4.5 0v3" fill="none" stroke="currentColor"/></svg>';
const TABLE_HEADING_ICON = '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M2.5 2.5h11v3h-11z" fill="currentColor" stroke="currentColor"/><path d="M2.5 5.5h11v8h-11zM2.5 8.2h11M2.5 10.8h11M5.7 5.5v8" fill="none" stroke="currentColor"/></svg>';
const TABLE_NO_HEADING_ICON = '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M2.5 5.5h11v8h-11zM2.5 8.2h11M2.5 10.8h11M5.7 5.5v8" fill="none" stroke="currentColor"/></svg>';
// Botones +: el mismo dibujo para añadir columna y fila en las tablas y celda en `datos`.
const TABLE_ADD_BUTTON_ICON = '<svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor"><rect x=".5" y=".5" width="12" height="12" rx="1"/><path d="M6.5 3v7M3 6.5h7" shape-rendering="crispEdges"/></svg>';
const TABLE_ADD_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M12 7v10M7 12h10"/></svg>';
const TABLE_ROW_GRIP_ICON = '<svg width="3" height="5" viewBox="0 0 3 5" shape-rendering="crispEdges"><path d="M0 .5h3M0 2.5h3M0 4.5h3" fill="none" stroke="currentColor"/></svg>';

const GRIP_TITLE = "Arrastra para mover; clic para ver opciones";

// Arrastre de los cuadros para mover columnas, filas (TableTool) y celdas (DatosTool), desde su
// pointerdown. Un clic sin arrastrar no hace nada aquí: abre el menú del cuadro. `onStart` y
// `onMove` reciben la línea que marca el destino; `onDrop` solo se llama si no se ha cancelado.
function startGripDrag(event, { canDrag = () => true, onStart, onMove, onClear, onDrop }) {
    if (event.button !== 0) {
        return;
    }
    event.preventDefault();

    const grip = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    let line = null;
    let dragged = false;
    let cancelled = false;

    const move = moveEvent => {
        if (cancelled || !canDrag()) {
            return;
        }
        if (!line) {
            if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < BLOCK_DRAG_THRESHOLD) {
                return;
            }
            dragged = true;
            line = document.createElement("div");
            line.className = "block-drop-line";
            onStart(line);
            document.body.append(line);
            document.body.classList.add("is-block-dragging");
        }
        onMove(line, moveEvent);
    };

    const clear = () => {
        if (line) {
            line.remove();
            line = null;
            document.body.classList.remove("is-block-dragging");
            onClear();
        }
    };

    // Tras cancelar se sigue escuchando hasta soltar el botón, para anular también ese clic.
    const cancel = () => {
        cancelled = true;
        clear();
    };

    const cancelWithEscape = keyEvent => {
        if (keyEvent.key === "Escape" && line) {
            keyEvent.preventDefault();
            keyEvent.stopPropagation();
            cancel();
        }
    };

    const stop = stopEvent => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", stop);
        grip.removeEventListener("pointercancel", stop);
        document.removeEventListener("keydown", cancelWithEscape, true);
        window.removeEventListener("blur", cancel);
        clear();
        if (!dragged) {
            return;
        }
        // El clic que sigue a un arrastre no debe abrir el menú.
        const ignoreClick = clickEvent => {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();
        };
        window.addEventListener("click", ignoreClick, true);
        setTimeout(() => window.removeEventListener("click", ignoreClick, true));

        if (stopEvent.type === "pointerup" && !cancelled) {
            onDrop();
        }
    };

    grip.setPointerCapture(event.pointerId);
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", stop);
    grip.addEventListener("pointercancel", stop);
    document.addEventListener("keydown", cancelWithEscape, true);
    window.addEventListener("blur", cancel);
}

// Anchos de columna en porcentaje (colWidths). Sin colWidths, las columnas se reparten por igual.
// Los bordes se arrastran desde .tc-col-resizers, que se superpone a la tabla en .tc-wrap.
class TableTool extends Table {
    constructor(options) {
        super(options);
        const widths = options.data && options.data.colWidths;
        this.colWidths = Array.isArray(widths) && widths.every(width => Number(width) > 0)
            ? widths.map(Number)
            : null;
        // Una tabla nueva empieza con encabezado.
        if (!options.data || !options.data.content) {
            this.data.withHeadings = true;
        }
        // Fila de encabezado quitada, para recuperarla con «Añadir encabezado»; no se guarda.
        this.removedHeading = null;
    }

    render() {
        const container = super.render();
        const table = this.table;
        if (this.colWidths && this.colWidths.length !== table.numberOfColumns) {
            this.colWidths = null;
        }

        // Con anchos ajustados, la columna nueva toma la mitad de la que tiene a su izquierda y las
        // demás no cambian; si esa quedaría por debajo del mínimo, la mitad sale de la más ancha.
        const addColumn = table.addColumn.bind(table);
        table.addColumn = (columnIndex = -1, setFocus = false) => {
            const count = table.numberOfColumns;
            addColumn(columnIndex, setFocus);
            if (table.numberOfColumns !== count) {
                const position = columnIndex > 0 && columnIndex <= count ? columnIndex - 1 : count;
                if (this.removedHeading) {
                    this.removedHeading.insertBefore(table.createCell(), this.removedHeading.children[position] || null);
                }
                if (this.colWidths) {
                    let source = Math.max(position - 1, 0);
                    if (this.colWidths[source] / 2 < TABLE_COLUMN_MIN) {
                        source = this.colWidths.indexOf(Math.max(...this.colWidths));
                    }
                    const half = this.colWidths[source] / 2;
                    this.colWidths[source] = half;
                    this.colWidths.splice(position, 0, half);
                }
                this.updateColumnWidths();
            }
        };

        // La columna eliminada cede su ancho a la de la derecha (o a la de la izquierda si es la última).
        const deleteColumn = table.deleteColumn.bind(table);
        table.deleteColumn = index => {
            if (this.colWidths && this.colWidths.length > 1) {
                const neighbor = index < this.colWidths.length ? index : index - 2;
                this.colWidths[neighbor] += this.colWidths[index - 1];
                this.colWidths.splice(index - 1, 1);
            }
            deleteColumn(index);
            if (this.removedHeading) {
                this.removedHeading.children[index - 1].remove();
            }
            this.updateColumnWidths();
        };

        // Eliminar la fila de encabezado equivale a «Quitar encabezado»: la librería convertiría
        // en encabezado la primera fila de datos.
        const deleteRow = table.deleteRow.bind(table);
        table.deleteRow = index => {
            if (index === 1 && table.tunes.withHeadings) {
                this.removeHeading();
            } else {
                deleteRow(index);
            }
        };

        // El icono de columna de la librería se coloca suponiendo columnas iguales y una tabla
        // que deja libre la columna de «añadir columna»; aquí la tabla ocupa todo el ancho.
        const updateToolboxesPosition = table.updateToolboxesPosition.bind(table);
        table.updateToolboxesPosition = (...args) => {
            updateToolboxesPosition(...args);
            const column = table.hoveredColumn;
            const widths = this.currentWidths();
            if (!table.isColumnMenuShowing && column > 0 && column <= widths.length) {
                const center = this.columnEdges(widths)[column - 1] + widths[column - 1] / 2;
                table.toolboxColumn.element.style.left = `${center}%`;
            }
        };

        // La librería descarta al guardar las filas vacías; aquí se conservan todas.
        table.getData = () => Array.from(table.table.children, row =>
            Array.from(row.querySelectorAll(".tc-cell"), cell => cell.innerHTML));

        if (!this.readOnly) {
            this.setupGrip(table.toolboxColumn, "column", TABLE_COLUMN_GRIP_ICON);
            this.setupGrip(table.toolboxRow, "row", TABLE_ROW_GRIP_ICON);
            [["column", "Añadir columna"], ["row", "Añadir fila"]].forEach(([axis, title]) => {
                const button = table.getWrapper().querySelector(`.tc-add-${axis}`);
                button.innerHTML = TABLE_ADD_BUTTON_ICON;
                button.title = title;
            });

            this.resizers = document.createElement("div");
            this.resizers.className = "tc-col-resizers";
            table.getWrapper().appendChild(this.resizers);
        }
        this.updateColumnWidths();
        return container;
    }

    renderSettings() {
        // Las dos primeras opciones de la librería (With/Without headings) se sustituyen por una.
        const settings = super.renderSettings().slice(2);
        const withHeadings = this.data.withHeadings;
        settings.unshift({
            icon: withHeadings ? TABLE_NO_HEADING_ICON : TABLE_HEADING_ICON,
            title: withHeadings ? "Quitar encabezado" : "Añadir encabezado",
            closeOnActivate: true,
            onActivate: () => withHeadings ? this.removeHeading() : this.addHeading()
        });
        settings.push({
            icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M2.5 3.5h11v9h-11zM6.2 3.5v9M9.8 3.5v9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
            title: "Igualar columnas",
            isDisabled: !this.colWidths,
            closeOnActivate: true,
            onActivate: () => {
                this.colWidths = null;
                this.updateColumnWidths();
                this.block.dispatchChange();
            }
        });
        if (TABLE_SHOW_STRETCH) {
            return settings;
        }
        const stretchLabels = [this.api.i18n.t("Stretch"), this.api.i18n.t("Collapse")];
        return settings.filter(item => !stretchLabels.includes(item.label));
    }

    removeHeading() {
        const table = this.table;
        table.hideToolboxes();
        if (table.numberOfRows === 1) {
            table.addRow();
        }
        this.removedHeading = table.getRow(1);
        this.removedHeading.remove();
        this.setWithHeadings(false);
    }

    // Recupera la fila quitada o añade una vacía; nunca convierte en encabezado una de datos.
    addHeading() {
        const table = this.table;
        table.hideToolboxes();
        if (this.removedHeading) {
            table.table.prepend(this.removedHeading);
            this.removedHeading = null;
        } else {
            table.addRow(1, true);
        }
        this.setWithHeadings(true);
    }

    setWithHeadings(withHeadings) {
        this.data.withHeadings = withHeadings;
        this.table.setHeadingsSetting(withHeadings);
        this.block.dispatchChange();
    }

    onPaste(event) {
        this.colWidths = null;
        this.removedHeading = null;
        super.onPaste(event);
    }

    save() {
        const data = super.save();
        if (this.colWidths) {
            data.colWidths = this.colWidths.map(width => Math.round(width * 100) / 100);
        }
        return data;
    }

    currentWidths() {
        const count = this.table.numberOfColumns;
        return this.colWidths || Array.from({ length: count }, () => 100 / count);
    }

    // Posición izquierda (en %) de cada columna.
    columnEdges(widths = this.currentWidths()) {
        let left = 0;
        return widths.map(width => {
            const edge = left;
            left += width;
            return edge;
        });
    }

    updateColumnWidths() {
        this.applyColumnTemplate(this.colWidths);
        this.renderResizers();
    }

    applyColumnTemplate(widths) {
        const table = this.table.table;
        if (widths) {
            table.style.setProperty("--table-columns", widths.map(width => `minmax(0, ${width}fr)`).join(" "));
        } else {
            table.style.removeProperty("--table-columns");
        }
    }

    renderResizers() {
        if (!this.resizers) {
            return;
        }
        const widths = this.currentWidths();
        const edges = this.columnEdges(widths);
        this.resizers.replaceChildren();
        for (let index = 1; index < widths.length; index++) {
            const handle = document.createElement("div");
            handle.className = "tc-col-resizer";
            handle.style.left = `${edges[index]}%`;
            handle.addEventListener("pointerdown", event => this.startResize(event, index - 1));
            this.resizers.appendChild(handle);
        }
    }

    // Cuadro del borde superior (columna) o izquierdo (fila): un clic abre el menú de la
    // librería y al arrastrarlo se mueve la columna o la fila.
    setupGrip(toolbox, axis, icon) {
        const grip = toolbox.element.querySelector(".tc-toolbox__toggler");
        grip.innerHTML = icon;
        grip.title = GRIP_TITLE;
        grip.addEventListener("pointerdown", event => this.startMove(event, axis));

        // Una sola opción para añadir (a la derecha o debajo), porque después se puede arrastrar:
        // se oculta la primera de la librería, que añade a la izquierda o encima.
        const { items, itemEls } = toolbox.popover;
        items[0].hideIf = () => true;
        itemEls[1].querySelector(".tc-popover__item-icon").innerHTML = TABLE_ADD_ICON;
    }

    // Las posiciones van desde 1, como en la librería. `slot` es el hueco de destino: el que
    // queda delante de la columna o fila `slot`, o el final si es mayor que el total.
    startMove(event, axis) {
        const table = this.table;
        const isColumn = axis === "column";
        const from = isColumn
            ? table.selectedColumn || table.hoveredColumn
            : table.selectedRow || table.hoveredRow;
        const firstSlot = !isColumn && table.tunes.withHeadings ? 2 : 1;
        let to = from;

        startGripDrag(event, {
            canDrag: () => from >= firstSlot,
            onStart: line => {
                table.hideToolboxes();
                if (isColumn) {
                    table.selectColumn(from);
                    line.classList.add("block-drop-line--column");
                } else {
                    table.selectRow(from);
                }
            },
            onMove: (line, moveEvent) => {
                const tableRect = table.table.getBoundingClientRect();
                const items = isColumn ? table.getRow(1).children : table.table.children;
                const edges = Array.from(items, item => {
                    const rect = item.getBoundingClientRect();
                    return isColumn ? [rect.left, rect.right] : [rect.top, rect.bottom];
                });
                const pointer = isColumn ? moveEvent.clientX : moveEvent.clientY;
                const found = edges.findIndex(([start, end]) => pointer < (start + end) / 2);
                const slot = Math.max(firstSlot, found < 0 ? edges.length + 1 : found + 1);
                const position = slot <= edges.length ? edges[slot - 1][0] : edges[edges.length - 1][1];
                to = slot > from ? slot - 1 : slot;
                line.style.left = `${isColumn ? position : tableRect.left}px`;
                line.style.top = `${isColumn ? tableRect.top : position}px`;
                line.style[isColumn ? "height" : "width"] = `${isColumn ? tableRect.height : tableRect.width}px`;
            },
            onClear: () => {
                table.unselectColumn();
                table.unselectRow();
            },
            onDrop: () => {
                if (to === from) {
                    return;
                }
                if (isColumn) {
                    this.moveColumn(from, to);
                } else {
                    this.moveRow(from, to);
                }
            }
        });
    }

    moveColumn(from, to) {
        const table = this.table;
        Array.from(table.table.children).forEach(row => this.moveChild(row, from, to));
        if (this.removedHeading) {
            this.moveChild(this.removedHeading, from, to);
        }
        if (this.colWidths) {
            this.colWidths.splice(to - 1, 0, ...this.colWidths.splice(from - 1, 1));
        }
        this.updateColumnWidths();
        table.hoveredColumn = to;
        table.updateToolboxesPosition();
        this.block.dispatchChange();
    }

    moveRow(from, to) {
        const table = this.table;
        this.moveChild(table.table, from, to);
        table.hoveredRow = to;
        table.updateToolboxesPosition();
        this.block.dispatchChange();
    }

    moveChild(parent, from, to) {
        const child = parent.children[from - 1];
        const target = parent.children[to - 1];
        parent.insertBefore(child, to > from ? target.nextSibling : target);
    }

    // Arrastra el borde derecho de la columna `index`: solo cambian esa columna y la siguiente,
    // y el borde se ajusta a múltiplos de TABLE_COLUMN_STEP.
    startResize(event, index) {
        if (event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();

        const widths = this.currentWidths().slice();
        const start = this.columnEdges(widths)[index];
        const end = start + widths[index] + widths[index + 1];
        const min = Math.ceil((start + TABLE_COLUMN_MIN) / TABLE_COLUMN_STEP) * TABLE_COLUMN_STEP;
        const max = Math.floor((end - TABLE_COLUMN_MIN) / TABLE_COLUMN_STEP) * TABLE_COLUMN_STEP;
        if (min > max) {
            return;
        }

        const handle = event.currentTarget;
        const rect = this.table.table.getBoundingClientRect();
        const label = document.createElement("div");
        label.className = "tc-col-resizer-label";
        handle.classList.add("is-dragging");
        handle.appendChild(label);
        handle.setPointerCapture(event.pointerId);
        let changed = false;
        const updateLabel = () => {
            label.textContent = `${Math.round(widths[index])} % | ${Math.round(widths[index + 1])} %`;
        };

        const move = moveEvent => {
            const position = (moveEvent.clientX - rect.left) / rect.width * 100;
            const edge = Math.min(max, Math.max(min, Math.round(position / TABLE_COLUMN_STEP) * TABLE_COLUMN_STEP));
            if (Math.abs(edge - (start + widths[index])) > 0.001) {
                widths[index] = edge - start;
                widths[index + 1] = end - edge;
                this.colWidths = widths.slice();
                changed = true;
                this.applyColumnTemplate(widths);
                handle.style.left = `${edge}%`;
            }
            updateLabel();
        };

        const stop = () => {
            handle.removeEventListener("pointermove", move);
            handle.removeEventListener("pointerup", stop);
            handle.removeEventListener("pointercancel", stop);
            this.renderResizers();
            if (changed) {
                this.block.dispatchChange();
            }
        };

        updateLabel();
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", stop);
        handle.addEventListener("pointercancel", stop);
    }
}

function formatSignatureDate(date) {
    const pad = number => String(number).padStart(2, "0");
    return `${pad(date.getDate())} / ${pad(date.getMonth() + 1)} / ${date.getFullYear()}`;
}

class DatosTool {
    static get toolbox() {
        return {
            title: "Datos",
            icon: '<svg width="18" height="18" viewBox="0 0 20 20"><rect x="2.5" y="4" width="15" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4.6 8h10.8M4.6 12h10.8M6 4v12M10 4v12M14 4v12" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'
        };
    }

    constructor({ data, block }) {
        this.block = block;
        this.cells = Array.isArray(data && data.cells)
            ? data.cells.map(cell => {
                const value = cell && typeof cell === "object" ? cell : {};
                return {
                    header: typeof value.header === "string" ? value.header : "",
                    content: typeof value.content === "string" ? value.content : "",
                    span: Math.min(DATOS_COLUMNS, Math.max(1, Math.floor(Number(value.span) || 1)))
                };
            })
            : Array.from({ length: 7 }, () => ({ header: "", content: "", span: 1 }));
        this.activeMenu = null;
        this.handleOutsidePointer = event => {
            if (this.activeMenu &&
                !this.activeMenu.menu.contains(event.target) &&
                !this.activeMenu.toggle.contains(event.target)) {
                this.closeMenu();
            }
        };
        this.handleEscape = event => {
            const activeMenu = this.activeMenu;
            if (event.key === "Escape" && activeMenu) {
                this.closeMenu();
                activeMenu.toggle.focus();
            }
        };
    }

    render() {
        const wrapper = document.createElement("div");
        wrapper.className = "datos-block";

        const grid = document.createElement("div");
        grid.className = "datos-grid";
        this.grid = grid;
        this.gridResizeObserver = new ResizeObserver(() => this.updateRowStarts());
        this.gridResizeObserver.observe(grid);

        this.cells.forEach(cell => this.appendCell(cell));

        const addButton = document.createElement("button");
        addButton.className = "datos-add-cell";
        addButton.type = "button";
        addButton.title = "Crear celda";
        addButton.setAttribute("aria-label", "Crear celda");
        addButton.innerHTML = TABLE_ADD_BUTTON_ICON;
        addButton.addEventListener("click", () => this.addCell());

        wrapper.append(grid, addButton);
        return wrapper;
    }

    renderSettings() {
        return [{
            icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M8 4v8M4 8h8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
            title: "Crear celda",
            closeOnActivate: true,
            onActivate: () => this.addCell()
        }];
    }

    addCell() {
        const cell = { header: "", content: "", span: 1 };
        this.cells.push(cell);
        this.appendCell(cell);
        this.grid.lastElementChild.querySelector(".datos-cell-header").focus();
        this.block.dispatchChange();
    }

    appendCell(cell) {
        const field = document.createElement("div");
        field.className = "datos-cell";

        const controls = document.createElement("div");
        controls.className = "datos-cell-controls";

        const cellNumber = this.grid.children.length + 1;
        const toggle = document.createElement("button");
        toggle.className = "datos-cell-menu-toggle";
        toggle.type = "button";
        toggle.setAttribute("aria-label", `Opciones de la celda ${cellNumber}`);
        toggle.setAttribute("aria-haspopup", "true");
        toggle.setAttribute("aria-expanded", "false");
        toggle.title = GRIP_TITLE;
        toggle.innerHTML = TABLE_COLUMN_GRIP_ICON;
        toggle.addEventListener("pointerdown", event => this.startMove(event, field));

        const menu = document.createElement("div");
        menu.className = "datos-cell-menu";
        menu.setAttribute("role", "group");
        menu.setAttribute("aria-label", `Ancho de la celda ${cellNumber}`);
        menu.hidden = true;

        const widths = document.createElement("div");
        widths.className = "datos-cell-widths";
        for (let span = 1; span <= DATOS_COLUMNS; span += 1) {
            const option = document.createElement("button");
            option.className = "datos-cell-width";
            option.type = "button";
            option.textContent = String(span);
            option.setAttribute("aria-label", `${span} ${span === 1 ? "columna" : "columnas"}`);
            option.addEventListener("click", () => {
                cell.span = span;
                this.updateCellSize(field, cell);
                this.closeMenu();
                toggle.focus();
                this.block.dispatchChange();
            });
            widths.append(option);
        }

        const deleteButton = document.createElement("button");
        deleteButton.className = "datos-cell-delete";
        deleteButton.type = "button";
        deleteButton.innerHTML = '<span aria-hidden="true">×</span><span>Eliminar celda</span>';
        deleteButton.setAttribute("aria-label", `Eliminar celda ${cellNumber}`);
        deleteButton.addEventListener("click", () => {
            const cellIndex = Array.from(this.grid.children).indexOf(field);
            const nextField = field.nextElementSibling || field.previousElementSibling;
            this.cells.splice(cellIndex, 1);
            this.closeMenu();
            field.remove();
            this.updateRowStarts();
            this.updateCellLabels();
            this.block.dispatchChange();
            if (nextField) {
                nextField.querySelector(".datos-cell-menu-toggle").focus();
            }
        });
        menu.append(widths, deleteButton);
        toggle.addEventListener("click", () => {
            if (this.activeMenu && this.activeMenu.toggle === toggle) {
                this.closeMenu();
                return;
            }

            this.closeMenu();
            menu.hidden = false;
            menu.classList.add("datos-cell-menu--opened");
            // Se abre hacia la derecha del cuadro o, si no cabe en el bloque, hacia la izquierda.
            const overflows = toggle.getBoundingClientRect().left + menu.offsetWidth > this.grid.getBoundingClientRect().right;
            menu.classList.toggle("datos-cell-menu--left", overflows);
            toggle.setAttribute("aria-expanded", "true");
            this.activeMenu = { menu, toggle };
            document.addEventListener("pointerdown", this.handleOutsidePointer);
            document.addEventListener("keydown", this.handleEscape, true);
        });

        const header = this.createCellField("header", cell.header, cellNumber);
        const content = this.createCellField("content", cell.content, cellNumber);

        controls.append(toggle, menu);
        field.append(controls, header, content);
        this.grid.append(field);
        this.updateCellSize(field, cell);
    }

    createCellField(type, value, cellNumber) {
        const field = document.createElement("div");
        field.className = `datos-cell-${type}`;
        field.contentEditable = "true";
        field.setAttribute("role", "textbox");
        field.setAttribute("aria-multiline", "false");
        field.dataset.placeholder = "TEXT";
        field.textContent = value;
        field.setAttribute(
            "aria-label",
            `${type === "header" ? "Encabezado" : "Contenido"} de la celda ${cellNumber}`
        );
        field.addEventListener("input", () => {
            const cell = this.cells[Array.from(this.grid.children).indexOf(field.parentElement)];
            if (cell) {
                cell[type] = field.textContent;
            }
        });
        return field;
    }

    closeMenu() {
        if (!this.activeMenu) {
            return;
        }
        this.activeMenu.menu.hidden = true;
        this.activeMenu.menu.classList.remove("datos-cell-menu--opened");
        this.activeMenu.toggle.setAttribute("aria-expanded", "false");
        this.activeMenu = null;
        document.removeEventListener("pointerdown", this.handleOutsidePointer);
        document.removeEventListener("keydown", this.handleEscape, true);
    }

    destroy() {
        this.closeMenu();
        this.gridResizeObserver.disconnect();
    }

    updateCellSize(field, cell) {
        field.style.gridColumn = `span ${cell.span}`;
        field.dataset.span = String(cell.span);
        field.querySelectorAll(".datos-cell-width").forEach((option, index) => {
            const selected = index + 1 === cell.span;
            option.classList.toggle("is-selected", selected);
            option.setAttribute("aria-pressed", String(selected));
        });
        this.updateRowStarts();
    }

    // Celdas agrupadas por filas visibles, con su posición en pantalla.
    visibleRows() {
        const rows = [];
        Array.from(this.grid.children).forEach((field, index) => {
            const rect = field.getBoundingClientRect();
            const row = rows[rows.length - 1];
            if (row && Math.abs(rect.top - row[0].rect.top) <= 1) {
                row.push({ field, index, rect });
            } else {
                rows.push([{ field, index, rect }]);
            }
        });
        return rows;
    }

    updateRowStarts() {
        const rows = this.visibleRows();
        const rowSpans = rows.map(row => row.reduce((total, { field }) => total + Number(field.dataset.span), 0));
        rows.forEach((row, rowIndex) => row.forEach(({ field }, position) => {
            field.classList.toggle("is-row-start", position === 0);
            // La línea inferior llega hasta donde acaba la más larga de esta fila y la siguiente;
            // va en porcentaje del ancho de la primera celda, que es la que la dibuja.
            const line = position === 0
                ? `${Math.max(rowSpans[rowIndex], rowSpans[rowIndex + 1] || 0) / Number(field.dataset.span) * 100}%`
                : "";
            if (field.style.getPropertyValue("--row-line") !== line) {
                field.style.setProperty("--row-line", line);
            }
        }));
    }

    // Arrastra la celda desde su cuadro a cualquier hueco del bloque, también de otra fila.
    startMove(event, field) {
        const from = Array.from(this.grid.children).indexOf(field);
        let to = from;

        startGripDrag(event, {
            onStart: line => {
                this.closeMenu();
                field.classList.add("is-dragged");
                line.classList.add("block-drop-line--column");
            },
            onMove: (line, { clientX, clientY }) => {
                const rows = this.visibleRows();
                const row = rows.find(cells => clientY < cells[0].rect.bottom) || rows[rows.length - 1];
                const next = row.find(({ rect }) => clientX < (rect.left + rect.right) / 2);
                const last = row[row.length - 1];
                const slot = next ? next.index : last.index + 1;
                to = slot > from ? slot - 1 : slot;
                line.style.left = `${next ? next.rect.left : last.rect.right}px`;
                line.style.top = `${last.rect.top}px`;
                line.style.height = `${last.rect.height}px`;
            },
            onClear: () => field.classList.remove("is-dragged"),
            onDrop: () => {
                if (to !== from) {
                    this.moveCell(from, to);
                }
            }
        });
    }

    moveCell(from, to) {
        const field = this.grid.children[from];
        const target = this.grid.children[to];
        this.grid.insertBefore(field, to > from ? target.nextSibling : target);
        this.cells.splice(to, 0, ...this.cells.splice(from, 1));
        this.updateRowStarts();
        this.updateCellLabels();
        this.block.dispatchChange();
    }

    updateCellLabels() {
        Array.from(this.grid.children).forEach((field, index) => {
            const toggle = field.querySelector(".datos-cell-menu-toggle");
            const menu = field.querySelector(".datos-cell-menu");
            const deleteButton = field.querySelector(".datos-cell-delete");
            toggle.setAttribute("aria-label", `Opciones de la celda ${index + 1}`);
            menu.setAttribute("aria-label", `Ancho de la celda ${index + 1}`);
            deleteButton.setAttribute("aria-label", `Eliminar celda ${index + 1}`);
            field.querySelector(".datos-cell-header").setAttribute("aria-label", `Encabezado de la celda ${index + 1}`);
            field.querySelector(".datos-cell-content").setAttribute("aria-label", `Contenido de la celda ${index + 1}`);
        });
    }

    save() {
        return {
            cells: Array.from(this.grid.children).map(field => ({
                header: field.querySelector(".datos-cell-header").textContent,
                content: field.querySelector(".datos-cell-content").textContent,
                span: Number(field.dataset.span)
            }))
        };
    }
}

function readInitialDocument() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) {
            return {
                title: DEFAULT_TITLE,
                documentHeading: DEFAULT_DOCUMENT_HEADING,
                footerText: DEFAULT_FOOTER_TEXT,
                blocks: []
            };
        }

        const data = JSON.parse(stored);
        if (!data || typeof data.title !== "string" || !Array.isArray(data.blocks)) {
            throw new Error("El documento guardado tiene un formato no válido.");
        }

        return {
            title: data.title,
            titleMarkup: typeof data.titleMarkup === "string"
                ? data.titleMarkup
                : plainTextToTitleMarkup(data.title),
            documentHeading: typeof data.documentHeading === "string"
                ? data.documentHeading
                : DEFAULT_DOCUMENT_HEADING,
            footerText: typeof data.footerText === "string" ? data.footerText : DEFAULT_FOOTER_TEXT,
            fileKey: data.fileKey,
            blocks: data.blocks
        };
    } catch (error) {
        console.error("No se pudo recuperar el documento local:", error);
        return {
            title: DEFAULT_TITLE,
            documentHeading: DEFAULT_DOCUMENT_HEADING,
            footerText: DEFAULT_FOOTER_TEXT,
            blocks: [],
            error
        };
    }
}

const initialDocument = readInitialDocument();
const documentHeadingInput = document.getElementById("documentHeading");
const titleInput = document.getElementById("documentTitle");
const titleWeightToggle = document.getElementById("titleWeightToggle");
const titleWeightLabel = document.getElementById("titleWeightLabel");
const titleWeightPopover = document.getElementById("titleWeightPopover");
const titleEditor = document.querySelector(".document-title-editor");
const footerReference = document.getElementById("footerReference");
const breadcrumbTitle = document.getElementById("breadcrumbTitle");
const sidebarDocumentTitle = document.querySelector(".document-link-title");
const sidebarFileName = document.querySelector(".document-link-file");
const saveState = document.getElementById("saveState");
const saveStateText = document.getElementById("saveStateText");
const wordCount = document.getElementById("wordCount");
const toast = document.getElementById("toast");
const loadFileInput = document.getElementById("loadFileInput");
let saveTimer;
let toastTimer;
let activeTitleRange = null;

documentHeadingInput.value = initialDocument.documentHeading;
setTitleContent(initialDocument.title, initialDocument.titleMarkup);
resizeDocumentTitle();
footerReference.value = initialDocument.footerText;
document.getElementById("documentDate").textContent = new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "long",
    year: "numeric"
}).format(new Date()).toUpperCase();

function displayTitle(title) {
    const value = title.trim() || DEFAULT_TITLE;
    breadcrumbTitle.textContent = value;
    sidebarDocumentTitle.textContent = value;
    document.title = `${value} · Oficina`;
}

function escapeTitleText(text) {
    return text.replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    })[character]);
}

function plainTextToTitleMarkup(text) {
    return text.split(/\r?\n/).map(escapeTitleText).join("<br>");
}

function sanitizeTitleMarkup(markup) {
    const parsed = new DOMParser().parseFromString(markup, "text/html");
    const serialize = node => {
        if (node.nodeType === Node.TEXT_NODE) {
            return escapeTitleText(node.textContent).replace(/\r?\n/g, "<br>");
        }
        if (node.nodeType !== Node.ELEMENT_NODE) {
            return "";
        }

        const content = Array.from(node.childNodes, serialize).join("");
        if (node.tagName === "BR") {
            return "<br>";
        }
        if (node.tagName === "SPAN" && TITLE_FONT_WEIGHTS.has(node.dataset.fontWeight)) {
            return `<span data-font-weight="${node.dataset.fontWeight}">${content}</span>`;
        }
        return content;
    };

    return Array.from(parsed.body.childNodes, serialize).join("");
}

function getTitleText() {
    return (titleInput.innerText || titleInput.textContent || "").replace(/\u00a0/g, " ").replace(/\r/g, "").replace(/\n+$/, "");
}

function setTitleContent(text, markup = null) {
    titleInput.innerHTML = sanitizeTitleMarkup(markup || plainTextToTitleMarkup(text));
}

function resizeDocumentTitle() {
    titleInput.style.height = "auto";
    titleInput.style.height = `${titleInput.scrollHeight}px`;
}

window.addEventListener("resize", resizeDocumentTitle);

function updateTitleSelection() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) {
        activeTitleRange = null;
        titleEditor.classList.toggle("has-selection", !titleWeightPopover.hidden);
        return;
    }

    const range = selection.getRangeAt(0);
    if (!titleInput.contains(range.commonAncestorContainer)) {
        activeTitleRange = null;
        titleEditor.classList.toggle("has-selection", !titleWeightPopover.hidden);
        return;
    }

    activeTitleRange = range.cloneRange();
    titleEditor.classList.add("has-selection");
    const startElement = range.startContainer.nodeType === Node.ELEMENT_NODE
        ? range.startContainer
        : range.startContainer.parentElement;
    const weightSpan = startElement && startElement.closest("[data-font-weight]");
    const currentWeight = weightSpan && TITLE_FONT_WEIGHTS.has(weightSpan.dataset.fontWeight)
        ? weightSpan.dataset.fontWeight
        : DEFAULT_TITLE_FONT_WEIGHT;
    titleWeightLabel.textContent = currentWeight;
    titleWeightPopover.querySelectorAll("[data-title-weight]").forEach(option => {
        option.setAttribute("aria-pressed", String(option.dataset.titleWeight === currentWeight));
    });
}

document.addEventListener("selectionchange", updateTitleSelection);

function closeTitleWeightPopover(restoreFocus = false) {
    titleWeightPopover.hidden = true;
    titleWeightToggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", handleTitleWeightOutsidePointer);
    document.removeEventListener("keydown", handleTitleWeightEscape, true);
    if (restoreFocus) {
        titleWeightToggle.focus();
    }
}

function handleTitleWeightOutsidePointer(event) {
    if (!titleWeightPopover.contains(event.target) && !titleWeightToggle.contains(event.target)) {
        closeTitleWeightPopover();
    }
}

function handleTitleWeightEscape(event) {
    if (event.key === "Escape" && !titleWeightPopover.hidden) {
        closeTitleWeightPopover(true);
    }
}

titleWeightToggle.addEventListener("click", () => {
    if (!activeTitleRange) {
        return;
    }
    const isOpening = titleWeightPopover.hidden;
    titleWeightPopover.hidden = !isOpening;
    titleWeightToggle.setAttribute("aria-expanded", String(isOpening));
    if (isOpening) {
        document.addEventListener("pointerdown", handleTitleWeightOutsidePointer);
        document.addEventListener("keydown", handleTitleWeightEscape, true);
    } else {
        closeTitleWeightPopover();
    }
});

titleWeightToggle.addEventListener("mousedown", event => event.preventDefault());

titleWeightPopover.querySelectorAll("[data-title-weight]").forEach(option => {
    option.addEventListener("mousedown", event => event.preventDefault());
    option.addEventListener("click", () => {
        if (!activeTitleRange || !titleInput.contains(activeTitleRange.commonAncestorContainer)) {
            closeTitleWeightPopover();
            return;
        }

        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(activeTitleRange);
        const selectedContent = activeTitleRange.extractContents();
        selectedContent.querySelectorAll("[data-font-weight]").forEach(span => {
            span.removeAttribute("data-font-weight");
        });
        const formattedText = document.createElement("span");
        formattedText.dataset.fontWeight = option.dataset.titleWeight;
        formattedText.append(selectedContent);
        activeTitleRange.insertNode(formattedText);
        const formattedRange = document.createRange();
        formattedRange.selectNodeContents(formattedText);
        selection.removeAllRanges();
        selection.addRange(formattedRange);
        activeTitleRange = formattedRange.cloneRange();
        titleWeightLabel.textContent = option.dataset.titleWeight;
        titleWeightPopover.querySelectorAll("[data-title-weight]").forEach(weightOption => {
            weightOption.setAttribute(
                "aria-pressed",
                String(weightOption.dataset.titleWeight === option.dataset.titleWeight)
            );
        });
        closeTitleWeightPopover();
        resizeDocumentTitle();
        titleInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
});

titleInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        if (document.execCommand("insertLineBreak")) {
            titleInput.dispatchEvent(new Event("input", { bubbles: true }));
        } else {
            const selection = window.getSelection();
            if (selection && selection.rangeCount) {
                const lineBreak = document.createElement("br");
                const range = selection.getRangeAt(0);
                range.deleteContents();
                range.insertNode(lineBreak);
                range.setStartAfter(lineBreak);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
                titleInput.dispatchEvent(new Event("input", { bubbles: true }));
            }
        }
    }
});

titleInput.addEventListener("paste", event => {
    event.preventDefault();
    const pastedText = event.clipboardData.getData("text/plain");
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) {
        return;
    }
    const range = selection.getRangeAt(0);
    const currentLength = getTitleText().length;
    const selectedLength = titleInput.contains(range.commonAncestorContainer) ? range.toString().length : 0;
    const remainingLength = Math.max(
        0,
        Number(titleInput.dataset.maxlength) - currentLength + selectedLength
    );
    const text = pastedText.slice(0, remainingLength);
    const fragment = document.createDocumentFragment();
    text.split(/\r?\n/).forEach((line, index) => {
        if (index) {
            fragment.append(document.createElement("br"));
        }
        fragment.append(document.createTextNode(line));
    });
    range.deleteContents();
    range.insertNode(fragment);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    titleInput.dispatchEvent(new Event("input", { bubbles: true }));
});

function setSaveState(label, state = "") {
    saveStateText.textContent = label;
    saveState.title = label;
    saveState.classList.toggle("is-saving", state === "saving" || state === "unsaved");
    saveState.classList.toggle("is-error", state === "error");
}

function showToast(message, duration = 2800) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), duration);
}

function countWords(blocks) {
    const text = blocks.map(block => {
        const data = block.data || {};
        switch (block.type) {
            case "paragraph":
                return data.text || "";
            case "header":
                return `${data.text || ""} ${data.translation || ""}`;
            case "list":
                return Array.isArray(data.items) ? [...(data.headings || []), ...data.items].map(item =>
                    typeof item === "string" ? item : item.content || ""
                ).join(" ") : "";
            case "table":
                return Array.isArray(data.content) ? data.content.flat().join(" ") : "";
            case "signature":
                return Array.isArray(data.signatures)
                    ? data.signatures.map(signature => signature && `${signature.label || ""} ${signature.name || ""}`).join(" ") +
                        (typeof data.date === "string" ? ` FECHA / DATA ${data.date}` : "")
                    : "";
            case "datos":
                return Array.isArray(data.cells)
                    ? data.cells.map(cell => cell && `${cell.header || ""} ${cell.content || ""}`).join(" ")
                    : "";
            default:
                return "";
        }
    }).join(" ");
    const plainText = new DOMParser().parseFromString(text.replace(/<br\s*\/?>/gi, " "), "text/html").body.textContent || "";
    const words = plainText.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || [];
    wordCount.textContent = `${words.length} ${words.length === 1 ? "palabra" : "palabras"}`;
}

// Archivo del que procede el documento (ver saveDocument()). `savedContent` es lo que contiene el
// archivo; `confirmed`, si ya se ha aceptado sobrescribirlo; `key` lo une a la copia local.
let currentFile = {
    handle: null,
    name: null,
    lastModified: 0,
    confirmed: false,
    key: null,
    savedContent: comparableContent({
        titleMarkup: sanitizeTitleMarkup(plainTextToTitleMarkup(DEFAULT_TITLE)),
        documentHeading: DEFAULT_DOCUMENT_HEADING,
        footerText: DEFAULT_FOOTER_TEXT,
        blocks: []
    })
};
let latestContent = currentFile.savedContent;

function currentDocument(blocks) {
    return {
        title: getTitleText().trim() || DEFAULT_TITLE,
        titleMarkup: sanitizeTitleMarkup(titleInput.innerHTML),
        documentHeading: documentHeadingInput.value,
        footerText: footerReference.value,
        blocks
    };
}

// Lo que cuenta como cambio: ni los id de los bloques ni las fechas.
function comparableContent({ titleMarkup, documentHeading, footerText, blocks }) {
    return JSON.stringify([titleMarkup, documentHeading, footerText, blocks.map(({ type, data }) => [type, data])]);
}

function isDocumentDirty() {
    return latestContent !== currentFile.savedContent;
}

function updateFileState(data) {
    latestContent = comparableContent(data);
    sidebarFileName.textContent = currentFile.name || "Sin archivo";
    sidebarFileName.title = currentFile.name || "";
    if (isDocumentDirty()) {
        setSaveState("Cambios sin guardar", "unsaved");
    } else {
        setSaveState(currentFile.name ? "Guardado en archivo" : "Documento nuevo");
    }
}

function storeDocument(blocks) {
    const data = {
        version: 1,
        ...currentDocument(blocks),
        updatedAt: new Date().toISOString(),
        fileKey: currentFile.key
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    displayTitle(data.title);
    countWords(blocks);
    updateFileState(data);
}

// Opción «Clonar» del menú de todos los bloques: inserta debajo una copia con sus contenidos.
class CloneTune {
    static get isTune() {
        return true;
    }

    constructor({ api, block }) {
        this.api = api;
        this.block = block;
    }

    render() {
        return {
            icon: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M5.5 5.5h8v8h-8zM3 10.5h-.5v-8h8V3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/></svg>',
            title: "Clonar",
            name: "clone",
            closeOnActivate: true,
            onActivate: () => this.clone()
        };
    }

    async clone() {
        try {
            const { tool, data } = await this.block.save();
            const index = this.api.blocks.getBlockIndex(this.block.id) + 1;
            this.api.blocks.insert(tool, structuredClone(data), {}, index, true);
        } catch (error) {
            console.error("No se pudo clonar el bloque:", error);
            showToast("No se pudo clonar el bloque.");
        }
    }
}

const editor = new EditorJS({
    holder: "editor",
    placeholder: "Empieza a escribir o pulsa + para añadir un bloque…",
    minHeight: 120,
    inlineToolbar: true,
    tools: {
        header: {
            class: HeaderTool,
            inlineToolbar: true,
            config: { levels: [2], defaultLevel: 2, placeholder: "TÍTULO" }
        },
        paragraph: {
            class: ParagraphTool,
            inlineToolbar: true
        },
        list: {
            class: ListTool,
            inlineToolbar: true
        },
        table: {
            class: TableTool,
            inlineToolbar: true,
            config: { rows: 2, cols: 2, maxcols: TABLE_MAX_COLUMNS }
        },
        datos: DatosTool,
        signature: SignatureTool,
        clone: CloneTune
    },
    tunes: ["clone"],
    i18n: {
        messages: {
            tools: {
                table: {
                    "Add column to right": "Añadir columna",
                    "Delete column": "Eliminar columna",
                    "Add row below": "Añadir fila",
                    "Delete row": "Eliminar fila"
                }
            }
        }
    },
    data: { blocks: initialDocument.blocks },
    onChange() {
        schedulePagination();
        setSaveState("Actualizando…", "saving");
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
            try {
                const output = await editor.save();
                storeDocument(output.blocks);
            } catch (error) {
                console.error("No se pudo guardar el documento:", error);
                setSaveState("Error en la copia local", "error");
                showToast("No se pudo guardar. Comprueba el almacenamiento disponible.");
            }
        }, 650);
    }
});

window.editorInstance = editor;
displayTitle(initialDocument.title);

// Deshacer/rehacer de los bloques (editorjs-undo); los campos fijos usan el deshacer nativo.
let undo = null;

function resetUndoHistory(blocks) {
    if (!undo) {
        return;
    }
    undo.initialize(blocks);
    undo.clear();
}

// Correcciones de editorjs-undo para los cambios hechos desde el menú del bloque.
function patchUndo(history) {
    let changedBlockIndex = -1;

    // Cada paso apunta al bloque que cambió, no al que tiene el cursor: tras usar el menú
    // del bloque Editor.js no tiene bloque actual (-1) y el primer Ctrl+Z fallaba.
    const saveStep = history.save.bind(history);
    history.save = state => {
        const previous = history.stack[history.position].state;
        changedBlockIndex = state.length === previous.length
            ? state.findIndex((block, index) => JSON.stringify(block) !== JSON.stringify(previous[index]))
            : -1;
        try {
            saveStep(state);
        } finally {
            changedBlockIndex = -1;
        }
    };

    history.blocks = {
        ...editor.blocks,
        getCurrentBlockIndex: () => changedBlockIndex >= 0 ? changedBlockIndex : editor.blocks.getCurrentBlockIndex(),
        // blocks.update() mezcla los datos nuevos con los actuales, así que no borraría
        // claves opcionales (date, translation, columns); se sustituye el bloque entero.
        update: async (id, data) => {
            const block = editor.blocks.getById(id);
            if (block) {
                editor.blocks.insert(block.name, data, {}, editor.blocks.getBlockIndex(id), false, true, id);
            }
        }
    };

    // Un paso que cambia la lista de bloques (moverlos, insertar, clonar o borrar) se deshace y
    // rehace dibujando el documento entero: el complemento rehace mal un bloque insertado en
    // medio (lo añade al final) o un cambio de orden que sea el primer paso.
    const changesBlockList = (from, to) => from.length !== to.length ||
        from.some((block, index) => block.id !== to[index].id);

    const wrapStep = (name, offset) => {
        const original = history[name].bind(history);
        history[name] = async () => {
            const current = history.stack[history.position].state;
            const target = history.stack[history.position + offset]?.state;
            if (!target || !changesBlockList(current, target)) {
                return original();
            }
            history.position += offset;
            history.shouldSaveHistory = false;
            await editor.blocks.render({ blocks: target });
            // El cursor queda en el primer bloque que ha cambiado de sitio.
            const changed = target.findIndex((block, index) => block.id !== current[index]?.id);
            editor.caret.setToBlock(changed < 0 ? target.length - 1 : changed, "end");
            schedulePagination();
            storeDocument(target);
        };
    };
    wrapStep("undo", -1);
    wrapStep("redo", 1);

    // El complemento solo escucha los atajos dentro del editor, pero muchas opciones del menú
    // del bloque dejan el foco en <body>. Fuera de cualquier campo se le pasan los atajos.
    document.addEventListener("keydown", event => {
        if (!(event.ctrlKey || event.metaKey) || event.altKey) {
            return;
        }
        const target = event.target;
        if (history.holder.contains(target) || target.closest("input, textarea, [contenteditable='true']")) {
            return;
        }

        const key = event.key.toLowerCase();
        if (key === "z" && !event.shiftKey) {
            event.preventDefault();
            history.undo();
        } else if (key === "y" || (key === "z" && event.shiftKey)) {
            event.preventDefault();
            history.redo();
        }
    });
}

// Mover bloques arrastrando el botón ⠿; un clic sin arrastrar abre su menú como siempre.
// Editor.js 2.30.8 abre el menú en mousedown, así que ese evento se retiene y, si el ratón
// no llega a moverse, se le reenvía al soltar.
const BLOCK_DRAG_THRESHOLD = 5;
const BLOCK_DRAG_SCROLL_EDGE = 90;
const BLOCK_DRAG_SCROLL_STEP = 12;

function enableBlockDrag() {
    const holder = document.getElementById("editor");
    let hoveredBlock = null;
    let replaying = false;

    holder.addEventListener("mouseover", event => {
        hoveredBlock = event.target.closest(".ce-block") || hoveredBlock;
    });

    holder.addEventListener("mousedown", event => {
        const button = event.target.closest(".ce-toolbar__settings-btn");
        if (!button || replaying || event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();

        const blocks = Array.from(holder.querySelectorAll(".ce-block"));
        const hoveredIndex = blocks.indexOf(hoveredBlock);
        const from = hoveredIndex >= 0 ? hoveredIndex : editor.blocks.getCurrentBlockIndex();
        const source = blocks[from];
        const startX = event.clientX;
        const startY = event.clientY;
        let pointerY = startY;
        let line = null;
        let to = from;
        let frame = 0;

        const updateTarget = () => {
            const rects = blocks.map(block => block.getBoundingClientRect());
            const found = rects.findIndex(rect => pointerY < rect.top + rect.height / 2);
            const slot = found < 0 ? blocks.length : found;
            const edge = slot < blocks.length ? rects[slot] : rects[blocks.length - 1];
            to = slot > from ? slot - 1 : slot;
            line.style.top = `${slot < blocks.length ? edge.top : edge.bottom}px`;
            line.style.left = `${edge.left}px`;
            line.style.width = `${edge.width}px`;
        };

        const scrollAtEdges = () => {
            const step = pointerY < BLOCK_DRAG_SCROLL_EDGE ? -BLOCK_DRAG_SCROLL_STEP
                : pointerY > window.innerHeight - BLOCK_DRAG_SCROLL_EDGE ? BLOCK_DRAG_SCROLL_STEP : 0;
            if (step) {
                window.scrollBy(0, step);
                updateTarget();
            }
            frame = requestAnimationFrame(scrollAtEdges);
        };

        const move = moveEvent => {
            pointerY = moveEvent.clientY;
            if (!line) {
                const distance = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);
                if (!source || distance < BLOCK_DRAG_THRESHOLD) {
                    return;
                }
                editor.toolbar.toggleBlockSettings(false);
                line = document.createElement("div");
                line.className = "block-drop-line";
                document.body.append(line);
                document.body.classList.add("is-block-dragging");
                source.classList.add("is-dragged");
                frame = requestAnimationFrame(scrollAtEdges);
            }
            updateTarget();
        };

        const stop = () => {
            document.removeEventListener("mousemove", move);
            document.removeEventListener("mouseup", release);
            document.removeEventListener("keydown", cancel, true);
            window.removeEventListener("blur", stop);
            cancelAnimationFrame(frame);
            if (line) {
                line.remove();
                document.body.classList.remove("is-block-dragging");
                source.classList.remove("is-dragged");
            }
        };

        const release = () => {
            const dragged = Boolean(line);
            stop();
            if (!dragged) {
                replaying = true;
                button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
                replaying = false;
            } else if (to !== from) {
                editor.blocks.move(to, from);
                editor.toolbar.close();
            }
        };

        const cancel = keyEvent => {
            if (keyEvent.key === "Escape") {
                keyEvent.preventDefault();
                keyEvent.stopPropagation();
                stop();
            }
        };

        document.addEventListener("mousemove", move);
        document.addEventListener("mouseup", release);
        document.addEventListener("keydown", cancel, true);
        window.addEventListener("blur", stop);
    }, true);
}

// Los botones + y ⠿ se alinean con lo primero que se ve del bloque, sin contar márgenes ni
// rellenos: la línea superior de las cajas o la parte alta de las mayúsculas del texto.
// Editor.js 2.30.8 escribe `top` en .ce-toolbar según el primer campo del bloque; aquí se corrige
// en cuanto cambia, antes de que se pinte.
const TOOLBAR_BOX_SELECTOR = ".tc-table, .datos-grid, .firma-date, .firma-grid";
const TOOLBAR_TEXT_SELECTOR = ".ce-paragraph, .ce-header, .cdx-list__item, .cdx-list-headings__heading";
const TOOLBAR_ICON_OFFSET = 7; // Del borde del botón al dibujo del icono.
const TEXT_CAP_OFFSET = 0.37; // Del centro de la línea a lo alto de las mayúsculas (em, Roboto Condensed).

function alignBlockToolbar() {
    const holder = document.getElementById("editor");
    const toolbar = holder.querySelector(".ce-toolbar");
    if (!toolbar) {
        // Editor.js puede crear la barra algo después de isReady, cuando el navegador está libre.
        new MutationObserver((records, waiting) => {
            if (holder.querySelector(".ce-toolbar")) {
                waiting.disconnect();
                alignBlockToolbar();
            }
        }).observe(holder, { childList: true, subtree: true });
        return;
    }
    const plusButton = toolbar.querySelector(".ce-toolbar__plus");

    const visibleTop = block => {
        const box = block.querySelector(TOOLBAR_BOX_SELECTOR);
        if (box) {
            return box.getBoundingClientRect().top;
        }
        const text = block.querySelector(TOOLBAR_TEXT_SELECTOR);
        if (!text) {
            return null;
        }
        const style = getComputedStyle(text);
        return text.getBoundingClientRect().top + parseFloat(style.paddingTop) +
            parseFloat(style.lineHeight) / 2 - TEXT_CAP_OFFSET * parseFloat(style.fontSize);
    };

    const observer = new MutationObserver(() => {
        const top = parseFloat(toolbar.style.top);
        // En la vista móvil Editor.js pone la barra debajo del bloque.
        if (Number.isNaN(top) || window.innerWidth <= 650) {
            return;
        }
        const center = top + plusButton.offsetHeight / 2;
        const block = Array.from(holder.querySelectorAll(".ce-block"))
            .filter(item => item.offsetTop <= center).pop();
        const target = block ? visibleTop(block) : null;
        if (target !== null) {
            const offset = target - block.getBoundingClientRect().top - TOOLBAR_ICON_OFFSET;
            toolbar.style.top = `${Math.round(block.offsetTop + offset)}px`;
            observer.takeRecords();
        }
    });
    observer.observe(toolbar, { attributes: true, attributeFilter: ["style"] });
}

editor.isReady.then(() => {
    enableBlockDrag();
    alignBlockToolbar();
    undo = new Undo({
        editor,
        maxLength: 100,
        config: { shortcuts: { undo: "CMD+Z", redo: ["CMD+Y", "CMD+SHIFT+Z"] } }
    });
    patchUndo(undo);
    // Con los bloques que devuelve el editor, que siempre llevan id.
    const saved = editor.save();
    saved.then(({ blocks }) => resetUndoHistory(blocks.length ? blocks : initialDocument.blocks));
    countWords(initialDocument.blocks);
    if (!initialDocument.error) {
        Promise.all([saved, restoreCurrentFile()]).then(([{ blocks }]) => updateFileState(currentDocument(blocks)));
    }
    if (initialDocument.error) {
        setSaveState("No se pudo recuperar", "error");
        showToast("No se pudo recuperar el documento local. Puedes cargar una copia JSON.");
    } else if (!localStorage.getItem(STORAGE_KEY)) {
        storeDocument(initialDocument.blocks);
    }
}).catch(error => {
    console.error("No se pudo iniciar Editor.js:", error);
    setSaveState("Error al iniciar el editor", "error");
    showToast("No se pudo cargar el editor. Recarga la página e inténtalo de nuevo.");
});

function addBlock(type, level = 2) {
    const blockData = {
        paragraph: { text: "" },
        header: { text: "", level, translation: "" },
        list: { style: "unordered", items: [""] },
        table: { withHeadings: true, content: [["", ""], ["", ""]] },
        datos: { cells: Array.from({ length: 7 }, () => ({ header: "", content: "", span: 1 })) },
        signature: { signatures: [{ label: SIGNATURE_DEFAULT_LABEL, name: SIGNATURE_DEFAULT_NAME }] }
    };

    if (!SUPPORTED_BLOCKS.has(type)) {
        throw new Error(`Tipo de bloque no soportado: ${type}`);
    }

    editor.isReady
        .then(() => editor.blocks.insert(type, blockData[type]))
        .catch(error => {
            console.error("No se pudo insertar el bloque:", error);
            showToast("No se pudo añadir el bloque.");
        });
}

document.querySelectorAll("[data-block]").forEach(button => {
    button.addEventListener("click", () => {
        addBlock(button.dataset.block, Number(button.dataset.level) || 2);
    });
});

documentHeadingInput.addEventListener("input", () => {
    setSaveState("Actualizando…", "saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        try {
            const output = await editor.save();
            storeDocument(output.blocks);
        } catch (error) {
            console.error("No se pudo guardar la línea superior del título:", error);
            setSaveState("Error en la copia local", "error");
            showToast("No se pudo guardar. Comprueba el almacenamiento disponible.");
        }
    }, 650);
});

titleInput.addEventListener("input", () => {
    resizeDocumentTitle();
    displayTitle(getTitleText());
    setSaveState("Actualizando…", "saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        try {
            const output = await editor.save();
            storeDocument(output.blocks);
        } catch (error) {
            console.error("No se pudo guardar el título:", error);
            setSaveState("Error en la copia local", "error");
            showToast("No se pudo guardar. Comprueba el almacenamiento disponible.");
        }
    }, 650);
});

titleInput.addEventListener("beforeinput", event => {
    if (!event.inputType.startsWith("insert")) {
        return;
    }

    const selection = window.getSelection();
    const selectedLength = selection && selection.rangeCount &&
        titleInput.contains(selection.getRangeAt(0).commonAncestorContainer)
        ? selection.getRangeAt(0).toString().length
        : 0;
    const insertedLength = event.data ? event.data.length : 1;
    if (getTitleText().length - selectedLength + insertedLength > Number(titleInput.dataset.maxlength)) {
        event.preventDefault();
    }
});

function validateDocument(data) {
    const blocks = data && data.blocks;
    if (!Array.isArray(blocks)) {
        throw new Error("El JSON no contiene una lista de bloques de Editor.js.");
    }

    for (const block of blocks) {
        if (!block || !SUPPORTED_BLOCKS.has(block.type) || !block.data || typeof block.data !== "object") {
            throw new Error("El archivo contiene un bloque no compatible o incompleto.");
        }
    }

    const title = typeof data.title === "string" ? data.title : DEFAULT_TITLE;
    const titleMarkup = typeof data.titleMarkup === "string"
        ? sanitizeTitleMarkup(data.titleMarkup)
        : plainTextToTitleMarkup(title);
    const documentHeading = typeof data.documentHeading === "string"
        ? data.documentHeading
        : DEFAULT_DOCUMENT_HEADING;
    const footerText = typeof data.footerText === "string"
        ? data.footerText
        : DEFAULT_FOOTER_TEXT;
    return { title, titleMarkup, documentHeading, footerText, blocks };
}

// --- Archivo abierto: «Guardar» lo sobrescribe y «Guardar como» crea otro, que pasa a ser el abierto.
// Se necesita la File System Access API (Chrome y Edge; en Brave hay que activarla). Sin ella no
// hay acceso al archivo (`handle` es null) y ambos botones descargan una copia.
const FILE_DB_NAME = "oficina-archivo";
const FILE_STORE_NAME = "abierto";
const FILE_PICKER_OPTIONS = {
    id: "oficina-documentos",
    types: [{ description: "Documento JSON", accept: { "application/json": [".json"] } }]
};
const overwriteDialog = document.getElementById("overwriteDialog");
let savingFile = false;

// IndexedDB, porque localStorage no puede guardar el identificador del archivo.
async function withFileStore(mode, action) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(FILE_DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(FILE_STORE_NAME);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    try {
        return await new Promise((resolve, reject) => {
            const request = action(db.transaction(FILE_STORE_NAME, mode).objectStore(FILE_STORE_NAME));
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    } finally {
        db.close();
    }
}

function setCurrentFile(file) {
    currentFile = { ...file, key: crypto.randomUUID() };
    rememberCurrentFile();
}

function rememberCurrentFile() {
    const { confirmed, ...record } = currentFile;
    withFileStore("readwrite", store => store.put(record, "archivo"))
        .catch(error => console.warn("No se pudo recordar el archivo abierto:", error));
}

// Al recargar. Si la clave no coincide, la copia local es de otro documento (por ejemplo, de otra
// pestaña) y no se asocia, para no sobrescribir un archivo que no le corresponde.
async function restoreCurrentFile() {
    try {
        const record = await withFileStore("readonly", store => store.get("archivo"));
        if (record && record.key === initialDocument.fileKey && !currentFile.key) {
            currentFile = { ...record, confirmed: false };
        }
    } catch (error) {
        console.warn("No se pudo recuperar el archivo abierto:", error);
    }
}

async function hasUnsavedChanges() {
    const { blocks } = await editor.save();
    storeDocument(blocks);
    return isDocumentDirty();
}

// Devuelve "overwrite", "save-as" o "" (cancelar). `missing`: el archivo ya no existe.
function askOverwrite({ changed = false, missing = false } = {}) {
    overwriteDialog.querySelector("h2").textContent = missing
        ? `No se encuentra «${currentFile.name}»`
        : `Se sobrescribirá «${currentFile.name}»`;
    overwriteDialog.querySelector("p").textContent = missing
        ? "Se ha movido, borrado o cambiado de nombre. Puedes guardar el documento en un archivo nuevo."
        : changed
            ? "El archivo ha cambiado fuera de la aplicación desde que lo abriste. Si continúas, esos cambios se perderán."
            : "El contenido anterior del archivo se perderá. Para conservarlo, elige «Guardar como…».";
    overwriteDialog.querySelector("[value='overwrite']").hidden = missing;
    overwriteDialog.returnValue = "";
    overwriteDialog.showModal();
    return new Promise(resolve => {
        overwriteDialog.addEventListener("close", () => resolve(overwriteDialog.returnValue), { once: true });
    });
}

async function fileChangedOnDisk({ handle, lastModified }) {
    // Sin permiso de lectura (tras recargar) se comprueba después de pedirlo.
    if (await handle.queryPermission({ mode: "read" }) !== "granted") {
        return false;
    }
    return (await handle.getFile()).lastModified !== lastModified;
}

function suggestedFileName() {
    const title = getTitleText().trim() || DEFAULT_TITLE;
    return `${title.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-") || "documento"}.json`;
}

async function buildDocumentFile() {
    await editor.isReady;
    const { blocks } = await editor.save();
    storeDocument(blocks);
    const payload = {
        app: "Oficina",
        version: 1,
        ...currentDocument(blocks),
        updatedAt: new Date().toISOString()
    };
    return {
        content: comparableContent(payload),
        blob: new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    };
}

async function writeDocumentFile(handle) {
    const { content, blob } = await buildDocumentFile();
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    const { lastModified } = await handle.getFile();
    const saved = { handle, name: handle.name, savedContent: content, lastModified, confirmed: true };
    if (handle === currentFile.handle) {
        Object.assign(currentFile, saved);
        rememberCurrentFile();
    } else {
        setCurrentFile(saved);
    }
    // Se vuelve a leer el editor por si se ha escrito algo mientras se guardaba.
    await hasUnsavedChanges();
    showToast(`Guardado en «${handle.name}».`);
}

async function downloadDocument(fileName) {
    const { blob } = await buildDocumentFile();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Se ha descargado una copia: este navegador no puede modificar el archivo original." +
        (navigator.brave ? " Para permitirlo, activa «File System Access API» en brave://flags." : ""), 8000);
}

async function saveDocumentAs() {
    const fileName = suggestedFileName();
    // El selector se abre antes de cualquier espera para no perder la activación del clic.
    if (typeof window.showSaveFilePicker === "function") {
        let handle = null;
        try {
            handle = await window.showSaveFilePicker({
                ...FILE_PICKER_OPTIONS,
                suggestedName: fileName,
                ...(currentFile.handle && { startIn: currentFile.handle })
            });
        } catch (error) {
            if (error.name === "AbortError") return;
            console.warn("No se pudo abrir el selector de archivos; se usará la descarga:", error);
        }
        if (handle) {
            await writeDocumentFile(handle);
            return;
        }
    }
    await downloadDocument(fileName);
}

async function saveDocument() {
    const { handle, name } = currentFile;
    if (!handle) {
        if (name && typeof window.showSaveFilePicker !== "function") {
            await downloadDocument(name);
        } else {
            await saveDocumentAs();
        }
        return;
    }

    try {
        let changed = await fileChangedOnDisk(currentFile);
        let choice = !currentFile.confirmed || changed ? await askOverwrite({ changed }) : "overwrite";
        if (choice === "overwrite") {
            if (await handle.requestPermission({ mode: "readwrite" }) !== "granted") {
                showToast("No se ha guardado: falta el permiso para modificar el archivo.");
                return;
            }
            if (!changed && await fileChangedOnDisk(currentFile)) {
                choice = await askOverwrite({ changed: true });
            }
        }
        if (choice === "overwrite") {
            await writeDocumentFile(handle);
        } else if (choice === "save-as") {
            await saveDocumentAs();
        }
    } catch (error) {
        if (error.name !== "NotFoundError") {
            throw error;
        }
        if (await askOverwrite({ missing: true }) === "save-as") {
            await saveDocumentAs();
        }
    }
}

async function runSave(action) {
    if (savingFile) {
        return;
    }
    savingFile = true;
    try {
        await action();
    } catch (error) {
        console.error("No se pudo guardar el documento:", error);
        setSaveState("Error al guardar", "error");
        showToast("No se pudo guardar el documento.");
    } finally {
        savingFile = false;
    }
}

document.getElementById("saveButton").addEventListener("click", () => runSave(saveDocument));
document.getElementById("saveAsButton").addEventListener("click", () => runSave(saveDocumentAs));
document.addEventListener("keydown", event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "s") {
        return;
    }
    event.preventDefault();
    if (!event.repeat) {
        runSave(event.shiftKey ? saveDocumentAs : saveDocument);
    }
}, true);
document.getElementById("printButton").addEventListener("click", () => window.print());

// Sustituye el documento entero (al cargar un archivo o crear uno nuevo), lo guarda, cambia el
// archivo abierto y reinicia el historial de deshacer.
async function applyDocumentState({ blocks, title, titleMarkup, documentHeading, footerText }, file = {}) {
    await editor.isReady;
    if (blocks.length) {
        await editor.render({ blocks });
    } else {
        await editor.clear();
    }
    documentHeadingInput.value = documentHeading;
    setTitleContent(title, titleMarkup);
    titleWeightLabel.textContent = DEFAULT_TITLE_FONT_WEIGHT;
    titleWeightPopover.querySelectorAll("[data-title-weight]").forEach(option => {
        option.setAttribute("aria-pressed", String(option.dataset.titleWeight === DEFAULT_TITLE_FONT_WEIGHT));
    });
    resizeDocumentTitle();
    footerReference.value = footerText;
    displayTitle(getTitleText());
    const output = await editor.save();
    setCurrentFile({
        handle: null,
        name: null,
        ...file,
        confirmed: false,
        savedContent: comparableContent(currentDocument(output.blocks))
    });
    storeDocument(output.blocks);
    resetUndoHistory(output.blocks);
}

async function loadDocumentFile(file, handle = null) {
    try {
        const loaded = validateDocument(JSON.parse(await file.text()));
        if (await hasUnsavedChanges() &&
            !window.confirm("Hay cambios sin guardar en archivo que se perderán al cargar otro documento. ¿Quieres continuar?")) {
            return;
        }

        await applyDocumentState(loaded, { handle, name: file.name, lastModified: file.lastModified });
        showToast("Documento cargado correctamente.");
    } catch (error) {
        console.error("No se pudo cargar el documento:", error);
        showToast(`No se pudo cargar: ${error.message}`);
    }
}

// showOpenFilePicker da acceso al archivo para poder sobrescribirlo; el campo de archivo, no.
document.getElementById("loadButton").addEventListener("click", async () => {
    if (typeof window.showOpenFilePicker !== "function") {
        loadFileInput.click();
        return;
    }
    try {
        const [handle] = await window.showOpenFilePicker(FILE_PICKER_OPTIONS);
        await loadDocumentFile(await handle.getFile(), handle);
    } catch (error) {
        if (error.name !== "AbortError") {
            console.error("No se pudo abrir el archivo:", error);
            showToast("No se pudo abrir el archivo.");
        }
    }
});

loadFileInput.addEventListener("change", async event => {
    const file = event.target.files[0];
    if (file) {
        await loadDocumentFile(file);
        event.target.value = "";
    }
});

async function createNewDocument() {
    try {
        if (await hasUnsavedChanges() &&
            !window.confirm("Hay cambios sin guardar en archivo que se perderán al crear un documento nuevo. ¿Quieres continuar?")) {
            return;
        }
        await applyDocumentState({
            blocks: [],
            title: DEFAULT_TITLE,
            documentHeading: DEFAULT_DOCUMENT_HEADING,
            footerText: DEFAULT_FOOTER_TEXT
        });
        showToast("Documento nuevo creado.");
    } catch (error) {
        console.error("No se pudo crear un documento nuevo:", error);
        showToast("No se pudo crear el documento.");
    }
}

document.querySelector(".new-document-button").addEventListener("click", createNewDocument);

footerReference.addEventListener("input", () => {
    schedulePagination();
    setSaveState("Actualizando…", "saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        try {
            const output = await editor.save();
            storeDocument(output.blocks);
        } catch (error) {
            console.error("No se pudo guardar el pie del documento:", error);
            setSaveState("Error en la copia local", "error");
            showToast("No se pudo guardar. Comprueba el almacenamiento disponible.");
        }
    }, 650);
});

const documentPage = document.querySelector(".document-page");
const documentHeader = document.querySelector(".document-header");
const documentFooter = document.querySelector(".document-footer");
const editorHolder = document.getElementById("editor");
const pageLayer = document.getElementById("pageLayer");
const pageCount = document.getElementById("pageCount");
const documentPageNumber = document.getElementById("documentPageNumber");
let paginationFrame = 0;
let pageLayerPages = 0;

function mmToPx(mm) {
    return mm * 96 / 25.4;
}

function schedulePagination() {
    cancelAnimationFrame(paginationFrame);
    paginationFrame = requestAnimationFrame(paginateDocument);
}

// Empuja a la página siguiente los bloques que no caben antes del pie. En pantalla el
// salto es un margen (--page-break); al imprimir, un salto forzado más --page-content-top.
function paginateDocument() {
    const gap = parseFloat(getComputedStyle(documentPage).getPropertyValue("--page-gap")) || 0;
    const pageHeight = mmToPx(PAGE_HEIGHT_MM);
    const pitch = pageHeight + gap;
    const pageTop = documentPage.getBoundingClientRect().top;
    const contentTop = documentHeader.getBoundingClientRect().bottom - pageTop +
        parseFloat(getComputedStyle(documentHeader).marginBottom);
    const contentBottom = documentFooter.getBoundingClientRect().top - pageTop - mmToPx(PAGE_FOOTER_SPACE_MM);
    const pageStart = page => page * pitch + contentTop;
    const pageEnd = page => page * pitch + contentBottom;

    // Posiciones sin los saltos actuales, para no tener que reiniciarlos y medir de nuevo.
    let appliedBreaks = 0;
    const positions = Array.from(editorHolder.querySelectorAll(".ce-block"), block => {
        if (block.dataset.pageBreak) {
            appliedBreaks += parseFloat(getComputedStyle(block).marginTop) || 0;
        }
        const { top, bottom } = block.getBoundingClientRect();
        return {
            block,
            top: top - pageTop - appliedBreaks,
            bottom: bottom - pageTop - appliedBreaks,
            isHeading: Boolean(block.querySelector(".ce-header")),
            pageBreak: ""
        };
    });

    let page = 0;
    let shift = 0;
    positions.forEach((position, index) => {
        const top = position.top + shift;
        const bottom = position.bottom + shift;
        const fitsInPage = bottom - top <= contentBottom - contentTop;
        if (bottom > pageEnd(page) && top > pageStart(page) && (fitsInPage || top >= pageEnd(page))) {
            // Un encabezado no se queda solo al final de la página: baja con su contenido.
            const previous = positions[index - 1];
            const target = previous && previous.isHeading && !previous.pageBreak &&
                previous.top + shift > pageStart(page) ? previous : position;
            const push = pageStart(page + 1) - (target.top + shift);
            target.pageBreak = `${push.toFixed(2)}px`;
            shift += push;
            page += 1;
        }
        while (position.bottom + shift > pageEnd(page)) {
            page += 1;
        }
    });

    positions.forEach(({ block, pageBreak }) => {
        if (pageBreak && block.dataset.pageBreak !== pageBreak) {
            block.dataset.pageBreak = pageBreak;
            block.style.setProperty("--page-break", pageBreak);
        } else if (!pageBreak && block.dataset.pageBreak) {
            delete block.dataset.pageBreak;
            block.style.removeProperty("--page-break");
        }
    });

    const pages = page + 1;
    documentPage.style.setProperty("--page-count", String(pages));
    documentPage.style.setProperty("--page-content-top", `${contentTop.toFixed(2)}px`);
    pageCount.textContent = `${pages} ${pages === 1 ? "página" : "páginas"}`;
    renderPageLayer(pages);
}

function formatPageNumber(page, pages) {
    return `PÁGINA ${page} DE ${pages}`;
}

// Las hojas solo se reconstruyen al cambiar el número de páginas, para no quitar el foco a
// quien escribe en uno de sus pies; el texto del pie se sincroniza aparte.
function renderPageLayer(pages) {
    if (pages !== pageLayerPages) {
        buildPageSheets(pages);
    }
    pageLayer.querySelectorAll(".footer-reference").forEach(reference => {
        if (reference.value !== footerReference.value) {
            reference.value = footerReference.value;
        }
    });
}

function buildPageSheets(pages) {
    pageLayerPages = pages;
    documentPageNumber.textContent = formatPageNumber(1, pages);

    const sheets = Array.from({ length: pages }, (_, index) => {
        const sheet = document.createElement("div");
        sheet.className = "page-sheet";
        sheet.style.setProperty("--page-index", String(index));
        if (index > 0) {
            const header = documentHeader.cloneNode(true);
            header.querySelector("img").alt = "";

            const footer = documentFooter.cloneNode(true);
            // Editable como el de la página 1: su evento input es el que guarda el texto.
            const reference = footer.querySelector(".footer-reference");
            reference.addEventListener("input", () => {
                footerReference.value = reference.value;
                footerReference.dispatchEvent(new Event("input"));
            });
            footer.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
            footer.querySelector(".document-page-number").textContent = formatPageNumber(index + 1, pages);

            sheet.append(header, footer);
        }
        return sheet;
    });
    pageLayer.replaceChildren(...sheets);
}

const paginationObserver = new ResizeObserver(schedulePagination);
[documentHeader, titleEditor, editorHolder, documentFooter].forEach(element => {
    paginationObserver.observe(element);
});

// En pantalla el documento puede ser más estrecho que A4: se recalculan los saltos
// con la geometría de impresión para que el PDF coincida con lo que se imprime.
window.addEventListener("beforeprint", () => {
    cancelAnimationFrame(paginationFrame);
    documentPage.classList.add("is-printing");
    paginateDocument();
});

window.addEventListener("afterprint", () => {
    documentPage.classList.remove("is-printing");
    schedulePagination();
});
