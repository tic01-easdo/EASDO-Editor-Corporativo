"""Prueba de los cuadros para mover y editar columnas y filas de las tablas (TableTool en js/editor.js).

Requisitos: Google Chrome y Playwright (pip3 install --user playwright).
Uso, con el servidor en marcha (py -3 -m http.server 8000):

    python3 tests/table_test.py [URL]
"""

import copy
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/index.html"
MOD = "Meta" if sys.platform == "darwin" else "Control"

HEADINGS = {
    "withHeadings": True,
    "stretched": False,
    "content": [["A", "B", "C"], ["a1", "<b>b1</b>", "c1"], ["", "", ""], ["a3", "b3", "c3"]],
    "colWidths": [50, 30, 20],
}
PLAIN = {"withHeadings": False, "stretched": False, "content": [["1", "x"], ["2", "y"], ["3", "z"]]}
COLUMN = ".tc-toolbox--column"
ROW = ".tc-toolbox--row"

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("OK    " if ok else "FALLA ") + name + (f"  -> {detail}" if not ok and detail else ""))


def table_data(page):
    return page.evaluate("async () => (await editorInstance.save()).blocks.find(b => b.type === 'table').data")


def load(page, data):
    page.mouse.move(5, 5)
    page.evaluate("""async data => {
        window.scrollTo(0, 0);
        await editorInstance.render({ blocks: [
            { type: "paragraph", data: { text: "Uno" } }, { type: "table", data }
        ] });
        await new Promise(resolve => setTimeout(resolve, 400));
        resetUndoHistory((await editorInstance.save()).blocks);
    }""", copy.deepcopy(data))
    page.wait_for_timeout(300)


def cell_box(page, row, column):
    return page.locator(".tc-row").nth(row - 1).locator(".tc-cell").nth(column - 1).bounding_box()


def hover_cell(page, row, column):
    box = cell_box(page, row, column)
    page.wait_for_timeout(200)  # La librería atiende como mucho un movimiento cada 150 ms.
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.wait_for_timeout(250)


def grab(page, axis, row, column):
    hover_cell(page, row, column)
    box = page.locator(f"{axis} .tc-toolbox__toggler").bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()


def drag(page, axis, start, end, after, release=True):
    """Arrastra desde la celda `start` hasta la primera o la segunda mitad (`after`) de `end`."""
    grab(page, axis, *start)
    box = cell_box(page, *end)
    part = 0.8 if after else 0.2
    page.mouse.move(box["x"] + box["width"] * part, box["y"] + box["height"] * part, steps=8)
    if release:
        page.mouse.up()
        page.wait_for_timeout(700)


def menu_open(page):
    return page.locator(".tc-popover--opened").count() > 0


def press(page, combo):
    page.keyboard.press(combo)
    page.wait_for_timeout(600)


def move_case(page, name, data, axis, start, end, after, expected):
    load(page, data)
    drag(page, axis, start, end, after)
    moved = table_data(page)
    check(f"{name}: queda en su sitio", moved == expected, f"esperado {expected}, hay {moved}")
    check(f"{name}: no abre el menú", not menu_open(page))
    check(f"{name}: no deja restos", page.locator(
        ".block-drop-line, .tc-cell--selected, .tc-row--selected, body.is-block-dragging").count() == 0)
    if moved == data:
        return
    press(page, f"{MOD}+z")
    check(f"{name}: un Ctrl+Z lo deshace", table_data(page) == data, str(table_data(page)))
    press(page, f"{MOD}+y")
    check(f"{name}: Ctrl+Y lo rehace", table_data(page) == expected, str(table_data(page)))


def reorder_columns(data, order):
    result = copy.deepcopy(data)
    result["content"] = [[row[i] for i in order] for row in data["content"]]
    if "colWidths" in data:
        result["colWidths"] = [data["colWidths"][i] for i in order]
    return result


def reorder_rows(data, order):
    return {**copy.deepcopy(data), "content": [data["content"][i] for i in order]}


def menu_case(page, name, axis, cell, label, expected, clicks=1):
    load(page, PLAIN)
    grab(page, axis, *cell)
    page.mouse.up()
    page.wait_for_timeout(200)
    check(f"{name}: el clic abre el menú", menu_open(page))
    for _ in range(clicks):
        page.locator(f"{axis} .tc-popover__item", has_text=label).click()
    page.wait_for_timeout(700)
    content = table_data(page)["content"]
    check(f"{name}: cambia la tabla", content == expected, str(content))
    press(page, f"{MOD}+z")
    check(f"{name}: un Ctrl+Z lo deshace", table_data(page) == PLAIN, str(table_data(page)))


def block_menu(page, selector, item=None):
    """Abre el menú ⠿ del bloque, devuelve sus opciones y, si se indica, pulsa `item`."""
    page.locator(selector).first.hover()
    page.wait_for_timeout(200)
    page.click(".ce-toolbar__settings-btn")
    page.wait_for_timeout(200)
    options = page.locator(".ce-popover--opened .ce-popover-item:visible")
    labels = [label.strip() for label in options.all_text_contents()]
    if item:
        options.filter(has_text=item).first.click()
        page.wait_for_timeout(600)
    else:
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
    return labels


def heading_case(page):
    """«Quitar encabezado» y «Añadir encabezado»: el texto quitado se recupera en su columna."""
    remove, add = "Quitar encabezado", "Añadir encabezado"
    content = HEADINGS["content"]
    without = {**HEADINGS, "withHeadings": False, "content": content[1:]}

    load(page, HEADINGS)
    labels = block_menu(page, ".tc-cell", remove)
    check("Encabezado: el menú tiene una sola opción", remove in labels and add not in labels
          and not any("eadings" in label for label in labels), str(labels))
    check("Encabezado: se quita la fila", table_data(page) == without, str(table_data(page)))
    press(page, f"{MOD}+z")
    check("Encabezado: un Ctrl+Z lo recupera", table_data(page) == HEADINGS, str(table_data(page)))
    press(page, f"{MOD}+y")
    check("Encabezado: Ctrl+Y lo vuelve a quitar", table_data(page) == without, str(table_data(page)))

    load(page, HEADINGS)
    block_menu(page, ".tc-cell", remove)
    labels = block_menu(page, ".tc-cell", add)
    check("Encabezado: al añadirlo vuelve su texto", add in labels and table_data(page) == HEADINGS, str(table_data(page)))

    load(page, HEADINGS)
    block_menu(page, ".tc-cell", remove)
    drag(page, COLUMN, (1, 1), (1, 3), True)  # B C A
    grab(page, COLUMN, 1, 1)
    page.mouse.up()
    page.locator(f"{COLUMN} .tc-popover__item", has_text="Añadir columna").click()  # B · C A
    page.wait_for_timeout(300)
    grab(page, COLUMN, 1, 3)
    page.mouse.up()
    for _ in range(2):
        page.locator(f"{COLUMN} .tc-popover__item", has_text="Eliminar columna").click()  # B · A
    page.wait_for_timeout(300)
    block_menu(page, ".tc-cell", add)
    check("Encabezado: sigue a las columnas movidas, añadidas y eliminadas",
          table_data(page)["content"] == [["B", "", "A"], ["<b>b1</b>", "", "a1"], ["", "", ""], ["b3", "", "a3"]],
          str(table_data(page)))

    load(page, PLAIN)
    block_menu(page, ".tc-cell", add)
    check("Encabezado: sin uno anterior se añade una fila vacía",
          table_data(page) == {**PLAIN, "withHeadings": True, "content": [["", ""]] + PLAIN["content"]}, str(table_data(page)))

    load(page, {**HEADINGS, "content": content[:1]})
    block_menu(page, ".tc-cell", remove)
    check("Encabezado: si era la única fila queda una vacía", table_data(page)["content"] == [["", "", ""]])
    block_menu(page, ".tc-cell", add)
    check("Encabezado: y se recupera", table_data(page)["content"] == [["A", "B", "C"], ["", "", ""]])

    load(page, HEADINGS)
    grab(page, ROW, 1, 1)
    page.mouse.up()
    for _ in range(2):
        page.locator(f"{ROW} .tc-popover__item", has_text="Eliminar fila").click()
    page.wait_for_timeout(500)
    check("Encabezado: eliminarlo desde su cuadro es quitarlo", table_data(page) == without, str(table_data(page)))
    check("Encabezado: no quedan filas marcadas", page.locator(".tc-row--selected").count() == 0)
    block_menu(page, ".tc-cell", add)
    check("Encabezado: también se recupera desde el menú", table_data(page) == HEADINGS)
    check("Encabezado: vuelve sin marcar", page.locator(".tc-row--selected").count() == 0)

    page.evaluate("() => editorInstance.blocks.insert('table')")
    page.wait_for_timeout(300)
    check("Una tabla nueva empieza con encabezado", page.locator(".tc-table--heading").count() == 2)

    # Los otros menús que alternan.
    page.evaluate("""() => editorInstance.render({ blocks: [
        { type: "paragraph", data: { text: "Uno" } },
        { type: "header", data: { text: "HOLA", level: 2, translation: "HOLA VAL" } }] })""")
    page.wait_for_timeout(400)
    labels = block_menu(page, ".ce-paragraph", "Tamaño pequeño")
    check("Texto: una sola opción de tamaño", sum("Tamaño" in label for label in labels) == 1, str(labels))
    check("Texto: alterna", "Tamaño normal" in block_menu(page, ".ce-paragraph"))
    labels = block_menu(page, ".ce-header", "Monolingüe")
    check("Heading: una sola opción de idioma", "Bilingüe" not in labels, str(labels))
    block_menu(page, ".ce-header", "Bilingüe")
    check("Heading: recupera la segunda línea", page.locator(".ce-header-translation").text_content() == "HOLA VAL")


def toolbar_case(page):
    """Los iconos + y ⠿ empiezan a la altura de lo primero que se ve en cada bloque."""
    signature = {"signatures": [{"label": "F", "name": "N"}]}
    cases = [
        ("párrafo", "paragraph", {"text": "HOLA"}, None),
        ("párrafo Small", "paragraph", {"text": "HOLA", "size": "small"}, None),
        ("encabezado", "header", {"text": "UNO", "level": 2}, None),
        ("encabezado bilingüe", "header", {"text": "UNO", "level": 2, "translation": "DOS"}, None),
        ("lista", "list", {"style": "unordered", "items": ["A", "B"]}, None),
        ("lista con headings", "list",
         {"style": "headings", "columns": 2, "headings": ["H", "I"], "items": ["a", "b"]}, None),
        ("tabla", "table", HEADINGS, ".tc-table"),
        ("tabla sin encabezado", "table", PLAIN, ".tc-table"),
        ("datos", "datos", {"cells": [{"header": "H", "content": "C", "span": 3}]}, ".datos-grid"),
        ("firma", "signature", signature, ".firma-grid"),
        ("firma con fecha", "signature", {**signature, "date": "1"}, ".firma-date"),
    ]
    page.mouse.move(5, 5)
    page.evaluate("""async blocks => {
        await editorInstance.render({ blocks });
        await new Promise(resolve => setTimeout(resolve, 400));
    }""", [{"type": kind, "data": data} for _, kind, data, _ in cases])
    for index, (name, _, _, box) in enumerate(cases):
        page.locator(".ce-block").nth(index).hover()
        page.wait_for_timeout(250)
        # En los textos, lo alto de las mayúsculas se mide a partir de la línea base real.
        difference = page.evaluate("""([index, box]) => {
            const block = document.querySelectorAll(".ce-block")[index];
            const icon = document.querySelector(".ce-toolbar__plus svg path").getBoundingClientRect().top - 1;
            if (box) {
                return icon - block.querySelector(box).getBoundingClientRect().top;
            }
            const text = block.querySelector(".ce-paragraph, .ce-header, .cdx-list__item, .cdx-list-headings__heading");
            const mark = document.createElement("span");
            mark.style.cssText = "display:inline-block;width:0;height:0";
            text.prepend(mark);
            const baseline = mark.getBoundingClientRect().bottom;
            mark.remove();
            const context = document.createElement("canvas").getContext("2d");
            const style = getComputedStyle(text);
            context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            return icon - (baseline - context.measureText("H").actualBoundingBoxAscent);
        }""", [index, box])
        check(f"Iconos alineados: {name}", abs(difference) <= 1.2, f"{difference:.1f}px")


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 1000})
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda message: message.type == "error" and errors.append(message.text))
        page.goto(URL)
        page.wait_for_function("() => typeof undo !== 'undefined' && undo")

        move_case(page, "Columna a la derecha", HEADINGS, COLUMN, (2, 1), (2, 3), True,
                  reorder_columns(HEADINGS, [1, 2, 0]))
        move_case(page, "Columna a la izquierda", HEADINGS, COLUMN, (2, 3), (2, 1), False,
                  reorder_columns(HEADINGS, [2, 0, 1]))
        move_case(page, "Columna sin anchos", PLAIN, COLUMN, (1, 1), (1, 2), True, reorder_columns(PLAIN, [1, 0]))
        move_case(page, "Fila abajo", PLAIN, ROW, (1, 1), (3, 1), True, reorder_rows(PLAIN, [1, 2, 0]))
        move_case(page, "Fila arriba", PLAIN, ROW, (3, 1), (1, 1), False, reorder_rows(PLAIN, [2, 0, 1]))
        move_case(page, "Fila vacía", HEADINGS, ROW, (3, 1), (4, 1), True, reorder_rows(HEADINGS, [0, 1, 3, 2]))
        move_case(page, "Fila sobre el encabezado", HEADINGS, ROW, (4, 1), (1, 1), False,
                  reorder_rows(HEADINGS, [0, 3, 1, 2]))
        move_case(page, "Soltar en el mismo sitio", PLAIN, ROW, (2, 1), (2, 1), True, PLAIN)

        load(page, HEADINGS)
        drag(page, ROW, (1, 1), (3, 1), True)
        check("Encabezado: no se mueve", table_data(page) == HEADINGS)

        load(page, PLAIN)
        drag(page, COLUMN, (1, 1), (1, 2), True, release=False)
        check("Arrastre: muestra la línea de destino", page.locator(".block-drop-line--column").count() == 1)
        page.keyboard.press("Escape")
        page.mouse.up()
        page.wait_for_timeout(500)
        check("Escape: cancela sin abrir el menú", table_data(page) == PLAIN and not menu_open(page))

        menu_case(page, "Menú · añadir columna", COLUMN, (1, 1), "Añadir columna",
                  [["1", "", "x"], ["2", "", "y"], ["3", "", "z"]])
        menu_case(page, "Menú · añadir fila", ROW, (1, 1), "Añadir fila",
                  [["1", "x"], ["", ""], ["2", "y"], ["3", "z"]])
        menu_case(page, "Menú · eliminar columna", COLUMN, (1, 1), "Eliminar columna", [["x"], ["y"], ["z"]], 2)
        menu_case(page, "Menú · eliminar fila", ROW, (2, 1), "Eliminar fila", [["1", "x"], ["3", "z"]], 2)

        narrow = {**HEADINGS, "colWidths": [86, 8, 6]}
        for name, data, column, expected in (
                ("desde el menú", HEADINGS, 1, [25, 25, 30, 20]),
                ("con el botón +", HEADINGS, None, [50, 30, 10, 10]),
                ("junto a una estrecha", narrow, 2, [43, 8, 43, 6]),
                ("sin anchos ajustados", PLAIN, 1, None)):
            load(page, data)
            if column:
                grab(page, COLUMN, 2, column)
                page.mouse.up()
                page.locator(f"{COLUMN} .tc-popover__item", has_text="Añadir columna").click()
            else:
                page.locator(".tc-add-column svg").click()
            page.wait_for_timeout(700)
            widths = table_data(page).get("colWidths")
            check(f"Ancho de la columna nueva {name}", widths == expected, str(widths))
            press(page, f"{MOD}+z")
            check(f"Ancho de la columna nueva {name}: un Ctrl+Z lo deshace", table_data(page) == data)

        load(page, PLAIN)
        icons = page.evaluate("""() => ["column", "row"].map(axis => {
            const svg = document.querySelector(`.tc-add-${axis} svg`);
            const rect = svg.querySelector("rect").getBoundingClientRect();
            const table = document.querySelector(".tc-table").getBoundingClientRect();
            return { svg: svg.outerHTML, x: rect.left - table.left, y: rect.top - table.top,
                     right: rect.left - table.right, bottom: rect.top - table.bottom };
        })""")
        check("Los dos + tienen el mismo dibujo", icons[0]["svg"] == icons[1]["svg"])
        check("El + de columna se alinea con la línea superior", abs(icons[0]["y"]) <= 1 and 5 <= icons[0]["right"] <= 8, str(icons[0]))
        check("El + de fila se alinea con el borde izquierdo", abs(icons[1]["x"]) <= 1 and 6 <= icons[1]["bottom"] <= 9, str(icons[1]))
        opacities = """() => ["column", "row"].map(axis =>
            getComputedStyle(document.querySelector(`.tc-add-${axis} svg`)).opacity)"""
        check("Los + están ocultos sin el ratón encima", page.evaluate(opacities) == ["0", "0"])
        hover_cell(page, 2, 1)
        check("Los + aparecen con el ratón sobre la tabla", page.evaluate(opacities) == ["1", "1"])
        for axis in ("column", "row"):
            page.locator(f".tc-add-{axis} svg").hover()
            page.wait_for_timeout(250)
            check(f"Los + siguen visibles al ir al de {axis}", page.evaluate(opacities) == ["1", "1"])
        page.locator(".tc-add-row svg").click()
        page.wait_for_timeout(300)
        check("El + de fila añade una fila al final", table_data(page)["content"] == PLAIN["content"] + [["", ""]])
        heading_case(page)
        toolbar_case(page)
        page.emulate_media(media="print")
        check("Los + no salen al imprimir", page.locator(".tc-add-column:visible, .tc-add-row:visible").count() == 0)
        page.emulate_media(media="screen")

        load(page, HEADINGS)
        for name, axis, row, expected in (
                ("columna", COLUMN, 2, ["Añadir columna", "Eliminar columna"]),
                ("encabezado", ROW, 1, ["Añadir fila", "Eliminar fila"]),
                ("fila", ROW, 2, ["Añadir fila", "Eliminar fila"])):
            grab(page, axis, row, 1)
            page.mouse.up()
            page.wait_for_timeout(200)
            labels = page.locator(f"{axis} .tc-popover__item:visible .tc-popover__item-label").all_text_contents()
            check(f"Menú de {name}: solo añadir y eliminar", labels == expected, str(labels))
            page.locator(f"{axis} .tc-toolbox__toggler").click()

        load(page, HEADINGS)
        drag(page, ROW, (3, 1), (4, 1), True)
        page.wait_for_timeout(900)  # Guardado automático.
        page.reload()
        page.wait_for_function("() => typeof undo !== 'undefined' && undo")
        check("Al recargar se conservan las filas vacías",
              table_data(page) == reorder_rows(HEADINGS, [0, 1, 3, 2]), str(table_data(page)))

        # Editor.js crea la barra de + y ⠿ antes o después de isReady según la carga.
        for _ in range(12):
            page.reload()
            page.wait_for_function("() => typeof undo !== 'undefined' && undo")
        page.locator(".ce-block:has(.tc-table)").hover()
        page.wait_for_timeout(250)
        offset = page.evaluate("""() => document.querySelector(".ce-toolbar__plus svg path").getBoundingClientRect().top - 1
            - document.querySelector(".tc-table").getBoundingClientRect().top""")
        check("Tras recargar varias veces, el editor arranca y alinea los iconos", abs(offset) <= 1.2, f"{offset:.1f}px")

        # El 404 del favicon.ico no tiene que ver con el editor.
        errors = [error for error in errors if "404" not in error]
        check("Sin errores en la consola", not errors, "; ".join(errors[:5]))
        browser.close()

    failures = results.count(False)
    print(f"\n{len(results) - failures}/{len(results)} correctas")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
