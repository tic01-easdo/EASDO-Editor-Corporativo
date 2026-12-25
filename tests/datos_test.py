"""Prueba de los cuadros para mover y editar las celdas del bloque datos (DatosTool en js/editor.js).

Requisitos: Google Chrome y Playwright (pip3 install --user playwright).
Uso, con el servidor en marcha (py -3 -m http.server 8000):

    python3 tests/datos_test.py [URL] [CARPETA_DE_CAPTURAS]
"""

import re
import sys
import zlib

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/index.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
MOD = "Meta" if sys.platform == "darwin" else "Control"

# Dos filas: A (3) · B (2) · C (2) y D (4) · E (1).
CELLS = [{"header": name, "content": name.lower(), "span": span}
         for name, span in (("A", 3), ("B", 2), ("C", 2), ("D", 4), ("E", 1))]
GRIP = ".datos-cell-menu-toggle"
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("OK    " if ok else "FALLA ") + name + (f"  -> {detail}" if not ok and detail else ""))


def cells(page):
    return page.evaluate("async () => (await editorInstance.save()).blocks.find(b => b.type === 'datos')?.data.cells")


def order(page):
    return "".join(cell["header"] for cell in cells(page))


def load(page, data=CELLS):
    page.mouse.move(5, 5)
    page.evaluate("""async cells => {
        window.scrollTo(0, 0);
        await editorInstance.render({ blocks: [
            { type: "paragraph", data: { text: "Uno" } }, { type: "datos", data: { cells } }
        ] });
        await new Promise(resolve => setTimeout(resolve, 400));
        resetUndoHistory((await editorInstance.save()).blocks);
    }""", data)
    page.wait_for_timeout(200)


def cell(page, index):
    return page.locator(".datos-cell").nth(index)


def grab(page, index):
    cell(page, index).hover()
    box = cell(page, index).locator(GRIP).bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()


def drag(page, start, end, after, release=True):
    grab(page, start)
    box = cell(page, end).bounding_box()
    page.mouse.move(box["x"] + box["width"] * (0.8 if after else 0.2), box["y"] + box["height"] / 2, steps=8)
    if release:
        page.mouse.up()
        page.wait_for_timeout(600)


def open_menu(page, index):
    grab(page, index)
    page.mouse.up()
    page.wait_for_timeout(200)


def shot(page, name):
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/{name}.png", clip={"x": 420, "y": 330, "width": 810, "height": 240})


def undo_redo(page, name, before, after):
    page.keyboard.press(f"{MOD}+z")
    page.wait_for_timeout(500)
    check(f"{name}: un Ctrl+Z lo deshace", cells(page) == before, str(cells(page)))
    page.keyboard.press(f"{MOD}+y")
    page.wait_for_timeout(500)
    check(f"{name}: Ctrl+Y lo rehace", cells(page) == after, str(cells(page)))


def with_spans(*spans):
    return [{"header": chr(65 + i), "content": "x", "span": span} for i, span in enumerate(spans)]


def check_lines(page, name, expected):
    """`expected`: columna en la que acaba la línea inferior de cada fila."""
    lines = page.evaluate("""() => {
        const column = document.querySelector(".datos-grid").getBoundingClientRect().width / 7;
        return [...document.querySelectorAll(".datos-cell.is-row-start")].map(cell =>
            Math.round(parseFloat(getComputedStyle(cell, "::after").width) / column * 100) / 100);
    }""")
    check(f"Líneas · {name}", lines == expected, f"esperado {expected}, hay {lines}")


def lines_case(page):
    example = with_spans(1, 1, 1, 3, 1, 2, 2, 5)  # Filas de 7, 4 y 5 columnas.
    load(page, example)
    check_lines(page, "la fila de abajo es más larga", [7, 5, 5])
    shot(page, "lineas")
    open_menu(page, 7)
    cell(page, 7).locator(".datos-cell-width").nth(5).click()
    page.wait_for_timeout(300)
    check_lines(page, "tras cambiar un ancho", [7, 6, 6])
    load(page, example)
    open_menu(page, 7)
    cell(page, 7).locator(".datos-cell-delete").click()
    page.wait_for_timeout(300)
    check_lines(page, "tras eliminar la última fila", [7, 4])
    load(page, with_spans(6, 4))
    check_lines(page, "la fila de arriba es más larga", [6, 4])
    drag(page, 0, 1, True)
    check_lines(page, "tras mover", [6, 6])


def pdf_lines(pdf):
    """Líneas horizontales del PDF: (posición vertical, inicio, fin, si es negra)."""
    lines = []
    for match in re.finditer(rb"stream\r?\n(.*?)endstream", pdf, re.S):
        try:
            text = zlib.decompress(match.group(1)).decode("latin1")
        except zlib.error:
            continue
        color = None
        for line in text.splitlines():
            if line.endswith(" rg"):
                color = line
            rect = re.match(r"^([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re$", line)
            if rect:
                x, y, width, height = map(float, rect.groups())
                if height <= 1.5 and width > 50:
                    lines.append((y, x, x + width, color.endswith("0 0 0 rg")))
    return lines


def pdf_case(page):
    """Chrome imprime los fondos en blanco si «Gráficos de fondo» está desactivado (lo habitual)."""
    load(page, with_spans(1, 1, 1, 3, 1, 2, 2, 5))
    for background, name in ((False, "sin gráficos de fondo"), (True, "con gráficos de fondo")):
        lines = pdf_lines(page.pdf(prefer_css_page_size=True, print_background=background))
        check(f"PDF {name}: todas las líneas son negras", lines and all(line[3] for line in lines), str(lines))
        left = min((line[1] for line in lines), default=0)
        column = (max((line[2] for line in lines), default=7) - left) / 7
        ends = [round((max(line[2] for line in lines if line[0] == y and line[3]) - left) / column, 1)
                for y in sorted({line[0] for line in lines if line[3]})]
        check(f"PDF {name}: llegan hasta su columna", ends == [7, 7, 5, 5], str(ends))


def add_case(page):
    load(page)
    button = page.locator(".datos-add-cell")
    opacity = "() => getComputedStyle(document.querySelector('.datos-add-cell')).opacity"
    page.wait_for_timeout(200)
    check("Botón +: oculto sin el ratón encima", page.evaluate(opacity) == "0")
    cell(page, 1).hover()
    page.wait_for_timeout(250)
    check("Botón +: aparece con el ratón sobre el bloque", page.evaluate(opacity) == "1")
    button.hover()
    page.wait_for_timeout(250)
    check("Botón +: sigue visible al ir a él", page.evaluate(opacity) == "1")
    icon, grid = button.locator("svg").bounding_box(), page.locator(".datos-grid").bounding_box()
    check("Botón +: a la derecha y a la altura de la línea superior",
          abs(icon["y"] - grid["y"]) <= 1 and 5 <= icon["x"] - grid["x"] - grid["width"] <= 8, f"{icon} {grid}")
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/anadir.png", clip={"x": 420, "y": 330, "width": 810, "height": 240})
    button.click()
    page.wait_for_timeout(600)
    added = CELLS + [{"header": "", "content": "", "span": 1}]
    check("Botón +: añade una celda al final", cells(page) == added, str(cells(page)))
    check("Botón +: el cursor queda en la celda nueva", page.evaluate(
        "() => document.activeElement === [...document.querySelectorAll('.datos-cell-header')].pop()"))
    undo_redo(page, "Botón +", CELLS, added)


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

        for name, start, end, after, expected in (
                ("A la derecha", 0, 1, True, "BACDE"),
                ("A la izquierda", 2, 0, False, "CABDE"),
                ("A la fila de abajo", 1, 3, True, "ACDBE"),
                ("A la fila de arriba", 4, 0, True, "AEBCD"),
                ("Al final", 0, 4, True, "BCDEA"),
                ("En el mismo sitio", 1, 1, True, "ABCDE")):
            load(page)
            drag(page, start, end, after)
            moved = [next(c for c in CELLS if c["header"] == letter) for letter in expected]
            check(f"{name}: queda en su sitio", cells(page) == moved, order(page))
            check(f"{name}: no abre el menú ni deja restos", page.locator(
                ".datos-cell-menu:visible, .block-drop-line, .is-dragged, body.is-block-dragging").count() == 0)
            if expected != "ABCDE":
                undo_redo(page, name, CELLS, moved)

        load(page)
        drag(page, 0, 3, True, release=False)
        check("Arrastre: muestra la línea de destino", page.locator(".block-drop-line--column").count() == 1)
        shot(page, "arrastre")
        page.keyboard.press("Escape")
        page.mouse.up()
        page.wait_for_timeout(300)
        check("Escape: cancela sin abrir el menú",
              cells(page) == CELLS and page.locator(".datos-cell-menu:visible").count() == 0)

        load(page)
        check("El cuadro está oculto sin el ratón encima", page.evaluate(
            f"() => [...document.querySelectorAll('{GRIP}')].every(e => getComputedStyle(e).opacity === '0')"))
        for index, name in ((0, "primera"), (2, "ultima"), (3, "segunda-fila")):
            open_menu(page, index)
            menu = cell(page, index).locator(".datos-cell-menu")
            labels = menu.locator("button").all_inner_texts()
            check(f"Menú ({name}): ancho y eliminar", labels[:7] == list("1234567") and len(labels) == 8
                  and "eliminar celda" in labels[7].lower(), str(labels))
            check(f"Menú ({name}): marca el ancho actual",
                  menu.locator(".is-selected").all_inner_texts() == [str(CELLS[index]["span"])])
            box, grid = menu.bounding_box(), page.locator(".datos-grid").bounding_box()
            check(f"Menú ({name}): cabe en el bloque", box["x"] >= grid["x"] - 1
                  and box["x"] + box["width"] <= grid["x"] + grid["width"] + 1, f"{box} {grid}")
            shot(page, f"menu-{name}")
            page.keyboard.press("Escape")

        load(page)
        open_menu(page, 1)
        cell(page, 1).locator(".datos-cell-width").nth(6).click()
        page.wait_for_timeout(600)
        wide = [{**c, "span": 7} if c["header"] == "B" else c for c in CELLS]
        check("Ancho 7: se guarda", cells(page) == wide, str(cells(page)))
        check("Ancho 7: ocupa toda la fila", abs(cell(page, 1).bounding_box()["width"]
              - page.locator(".datos-grid").bounding_box()["width"]) < 1)
        undo_redo(page, "Ancho 7", CELLS, wide)

        load(page)
        open_menu(page, 1)
        cell(page, 1).locator(".datos-cell-delete").click()
        page.wait_for_timeout(600)
        without = [c for c in CELLS if c["header"] != "B"]
        check("Eliminar: quita la celda", cells(page) == without, order(page))
        undo_redo(page, "Eliminar", CELLS, without)

        load(page, CELLS[:1])
        open_menu(page, 0)
        cell(page, 0).locator(".datos-cell-delete").click()
        page.wait_for_timeout(300)
        check("Eliminar la única celda: no falla", page.locator(".datos-cell").count() == 0)

        # Tras mover, el texto y el ancho deben ir a la celda correcta.
        load(page)
        drag(page, 0, 4, True)
        cell(page, 4).locator(".datos-cell-content").click()
        page.keyboard.press("End")
        page.keyboard.type("!")
        open_menu(page, 4)
        cell(page, 4).locator(".datos-cell-width").nth(1).click()
        page.wait_for_timeout(300)
        check("Celda movida: se edita bien", cells(page)[4] == {"header": "A", "content": "a!", "span": 2}, str(cells(page)))
        starts = page.evaluate("() => [...document.querySelectorAll('.datos-cell')].map(e => e.classList.contains('is-row-start'))")
        check("Celda movida: bordes de fila", starts == [True, False, True, False, False], str(starts))

        lines_case(page)
        add_case(page)
        pdf_case(page)
        page.emulate_media(media="print")
        check("Los botones no salen al imprimir", page.locator(f"{GRIP}:visible, .datos-add-cell:visible").count() == 0)

        # El 404 del favicon.ico no tiene que ver con el editor.
        errors = [error for error in errors if "404" not in error]
        check("Sin errores en la consola", not errors, "; ".join(errors[:5]))
        browser.close()

    failures = results.count(False)
    print(f"\n{len(results) - failures}/{len(results)} correctas")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
