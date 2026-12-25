"""Prueba de «Guardar», «Guardar como», «Cargar» y «Documento nuevo» (js/editor.js).

Los selectores de archivos del sistema no se pueden manejar desde Playwright: se sustituyen por
otros que devuelven archivos reales del almacenamiento privado del navegador. No toca docs/.

Requisitos: Google Chrome y Playwright (pip3 install --user playwright).
Uso, con el servidor en marcha (py -3 -m http.server 8000):

    python3 tests/save_test.py [URL] [CARPETA_DE_CAPTURAS]
"""

import json
import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/index.html"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
MOD = "Meta" if sys.platform == "darwin" else "Control"

PICKERS = """
window.picker = { open: null, save: null, suggested: null, saves: 0, cancel: false };
window.showOpenFilePicker = async () => {
    const root = await navigator.storage.getDirectory();
    return [await root.getFileHandle(window.picker.open)];
};
window.showSaveFilePicker = async options => {
    window.picker.saves += 1;
    window.picker.suggested = options.suggestedName;
    if (window.picker.cancel) throw new DOMException("cancelado", "AbortError");
    const root = await navigator.storage.getDirectory();
    return root.getFileHandle(window.picker.save || options.suggestedName, { create: true });
};
"""
NO_PICKERS = "delete window.showOpenFilePicker; delete window.showSaveFilePicker;"
READY = "() => typeof undo !== 'undefined' && undo && document.getElementById('saveStateText').textContent !== 'Cargando…'"
ORIGINAL = {"app": "Oficina", "version": 1, "title": "PROPUESTA", "documentHeading": "CENTRO", "footerText": "PIE",
            "blocks": [{"type": "paragraph", "data": {"text": "Original"}}]}

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("OK    " if ok else "FALLA ") + name + (f"  -> {detail}" if not ok and detail else ""))


class App:
    def __init__(self, browser, script=PICKERS):
        self.context = browser.new_context(viewport={"width": 1400, "height": 900}, accept_downloads=True)
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.page.add_init_script(script)
        self.confirms = []
        self.accept = True
        self.errors = []
        self.page.on("dialog", self.on_dialog)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("console", lambda m: m.type == "error" and "404" not in m.text and self.errors.append(m.text))
        self.page.goto(URL)
        self.page.wait_for_function(READY)

    def on_dialog(self, dialog):
        self.confirms.append(dialog.message)
        dialog.accept() if self.accept else dialog.dismiss()

    def set(self, **values):
        self.page.evaluate("values => Object.assign(window.picker, values)", values)

    def write(self, name, data):
        self.page.evaluate("""async ([name, text]) => {
            await new Promise(resolve => setTimeout(resolve, 20));
            const root = await navigator.storage.getDirectory();
            const writable = await (await root.getFileHandle(name, { create: true })).createWritable();
            await writable.write(text);
            await writable.close();
        }""", [name, json.dumps(data)])

    def read(self, name):
        text = self.page.evaluate("""async name => {
            const root = await navigator.storage.getDirectory();
            return (await (await root.getFileHandle(name)).getFile()).text();
        }""", name)
        return json.loads(text)

    def text(self, name):
        return self.read(name)["blocks"][0]["data"]["text"]

    def open(self, name="PROPUESTA.json"):
        self.set(open=name)
        self.page.click("#loadButton")
        self.page.wait_for_timeout(350)

    def edit(self, text):
        self.page.locator(".ce-paragraph").first.click()
        self.page.keyboard.press(f"{MOD}+a")
        self.page.keyboard.type(text)
        self.page.wait_for_timeout(1300)  # Editor.js agrupa cambios 400 ms y el guardado espera 650.

    def save(self):
        self.page.click("#saveButton")
        self.page.wait_for_timeout(350)

    def answer(self, value):
        self.page.click(f"#overwriteDialog [value='{value}']")
        self.page.wait_for_timeout(400)

    @property
    def asking(self):
        return self.page.locator("#overwriteDialog").is_visible()

    @property
    def state(self):
        self.page.wait_for_function("() => document.getElementById('saveStateText').textContent !== 'Actualizando…'")
        return self.page.inner_text("#saveStateText")

    @property
    def file(self):
        return self.page.inner_text(".document-link-file")

    def shot(self, name):
        if SHOTS:
            self.page.screenshot(path=f"{SHOTS}/{name}.png")

    def close(self, name):
        check(f"{name}: sin errores en la consola", not self.errors, "; ".join(self.errors[:3]))
        self.context.close()


def overwrite_case(browser):
    app = App(browser)
    check("Al empezar: documento nuevo, sin archivo", (app.state, app.file) == ("Documento nuevo", "Sin archivo"), app.state)
    app.write("PROPUESTA.json", ORIGINAL)
    app.open()
    check("Cargar: no pregunta si no hay cambios", not app.confirms)
    check("Cargar: muestra el archivo", (app.state, app.file) == ("Guardado en archivo", "PROPUESTA.json"), f"{app.state} {app.file}")
    app.edit("Uno")
    check("Editar: hay cambios sin guardar", app.state == "Cambios sin guardar", app.state)
    app.save()
    check("Guardar: avisa la primera vez con el nombre", app.asking and "PROPUESTA.json" in app.page.inner_text("#overwriteTitle"))
    app.shot("aviso")
    app.answer("")
    check("Cancelar: no toca el archivo", app.text("PROPUESTA.json") == "Original" and app.state == "Cambios sin guardar")
    app.save()
    app.page.keyboard.press("Escape")
    app.page.wait_for_timeout(200)
    check("Escape: no toca el archivo", app.text("PROPUESTA.json") == "Original")
    app.save()
    app.answer("overwrite")
    check("Sobrescribir: guarda en el mismo archivo", app.text("PROPUESTA.json") == "Uno")
    saved = app.read("PROPUESTA.json")
    check("Sobrescribir: el archivo está completo", (saved["app"], saved["title"], saved["documentHeading"], saved["footerText"])
          == ("Oficina", "PROPUESTA", "CENTRO", "PIE") and "fileKey" not in saved, str(saved))
    check("Sobrescribir: no quedan cambios", app.state == "Guardado en archivo", app.state)
    app.edit("Dos")
    app.save()
    check("Segundo guardado: no avisa", not app.asking and app.text("PROPUESTA.json") == "Dos")
    app.edit("Tres")
    app.page.keyboard.press(f"{MOD}+s")
    app.page.wait_for_timeout(400)
    check("Ctrl/Cmd+S guarda", app.text("PROPUESTA.json") == "Tres")

    app.edit("Mío")
    app.write("PROPUESTA.json", ORIGINAL)
    app.save()
    check("Archivo cambiado fuera: vuelve a avisar", app.asking and "fuera de la aplicación" in app.page.inner_text("#overwriteText"))
    app.answer("overwrite")
    check("Archivo cambiado fuera: se puede sobrescribir", app.text("PROPUESTA.json") == "Mío")

    app.edit("Antes de recargar")
    app.page.reload()
    app.page.wait_for_function(READY)
    check("Recargar: recuerda el archivo y los cambios",
          (app.state, app.file) == ("Cambios sin guardar", "PROPUESTA.json"), f"{app.state} {app.file}")
    app.save()
    check("Recargar: vuelve a avisar", app.asking)
    app.answer("overwrite")
    check("Recargar: guarda en el mismo archivo", app.text("PROPUESTA.json") == "Antes de recargar")
    app.close("Sobrescribir")


def save_as_case(browser):
    app = App(browser)
    app.write("PROPUESTA.json", ORIGINAL)
    app.open()
    app.edit("Copia")
    app.page.locator("#documentTitle").click()
    app.page.keyboard.press(f"{MOD}+a")
    app.page.keyboard.type("ACTA: 2026")
    app.page.wait_for_timeout(1300)  # Editor.js agrupa cambios 400 ms y el guardado espera 650.
    app.set(cancel=True)
    app.page.click("#saveAsButton")
    app.page.wait_for_timeout(300)
    check("Guardar como: propone el título", app.page.evaluate("() => picker.suggested") == "ACTA- 2026.json")
    check("Guardar como: cancelar no cambia nada", (app.state, app.file) == ("Cambios sin guardar", "PROPUESTA.json"))
    app.set(cancel=False)
    app.save()
    app.answer("save-as")
    check("Aviso → Guardar como: crea el archivo", app.text("ACTA- 2026.json") == "Copia")
    check("Guardar como: el original queda intacto", app.read("PROPUESTA.json") == ORIGINAL)
    check("Guardar como: la copia pasa a ser el archivo abierto",
          (app.state, app.file) == ("Guardado en archivo", "ACTA- 2026.json"), f"{app.state} {app.file}")
    app.edit("Copia 2")
    app.save()
    check("Guardar como: el siguiente «Guardar» va a la copia sin avisar",
          not app.asking and app.text("ACTA- 2026.json") == "Copia 2" and app.read("PROPUESTA.json") == ORIGINAL)
    app.set(save="OTRO.json")
    app.page.keyboard.press(f"{MOD}+Shift+s")
    app.page.wait_for_timeout(400)
    check("Ctrl/Cmd+Mayús+S guarda como", app.file == "OTRO.json" and app.text("OTRO.json") == "Copia 2")

    # Preguntar solo si hay cambios.
    app.confirms.clear()
    app.page.click(".new-document-button")
    app.page.wait_for_timeout(400)
    check("Documento nuevo: no pregunta sin cambios", not app.confirms and (app.state, app.file) == ("Documento nuevo", "Sin archivo"))
    app.open()
    app.edit("Cambio")
    app.accept = False
    app.page.click(".new-document-button")
    app.page.wait_for_timeout(400)
    check("Documento nuevo: pregunta con cambios y se puede cancelar", len(app.confirms) == 1 and app.file == "PROPUESTA.json")
    app.open("OTRO.json")
    check("Cargar: pregunta con cambios y se puede cancelar", len(app.confirms) == 2 and app.file == "PROPUESTA.json"
          and app.state == "Cambios sin guardar")
    app.accept = True
    app.open("OTRO.json")
    check("Cargar: al aceptar cambia de archivo", app.file == "OTRO.json" and app.state == "Guardado en archivo")

    app.page.click(".new-document-button")
    app.page.wait_for_timeout(400)
    app.set(save="NUEVO.json", saves=0)
    app.save()
    check("Documento nuevo: «Guardar» pide dónde", not app.asking and app.page.evaluate("() => picker.saves") == 1
          and app.file == "NUEVO.json")
    app.close("Guardar como")


def problems_case(browser):
    app = App(browser)
    app.write("PROPUESTA.json", ORIGINAL)
    app.write("MALO.json", {"blocks": [{"type": "desconocido", "data": {}}]})
    app.open()
    app.open("MALO.json")
    check("Archivo no válido: sigue abierto el anterior", app.file == "PROPUESTA.json" and app.state == "Guardado en archivo")
    check("Archivo no válido: solo ese error en la consola", len(app.errors) == 1, str(app.errors))
    app.errors.clear()

    app.edit("Sin permiso")
    app.page.evaluate("""() => {
        window.realPermission = FileSystemHandle.prototype.requestPermission;
        FileSystemHandle.prototype.requestPermission = async () => "denied";
    }""")
    app.save()
    app.answer("overwrite")
    check("Permiso denegado: no guarda y siguen los cambios",
          app.text("PROPUESTA.json") == "Original" and app.state == "Cambios sin guardar")
    app.page.evaluate("() => { FileSystemHandle.prototype.requestPermission = window.realPermission; }")

    app.page.evaluate("async () => (await navigator.storage.getDirectory()).removeEntry('PROPUESTA.json')")
    app.save()
    if app.asking and app.page.locator("#overwriteDialog [value='overwrite']").is_visible():
        app.answer("overwrite")
    check("Archivo borrado: ofrece «Guardar como»", app.asking and "No se encuentra" in app.page.inner_text("#overwriteTitle")
          and not app.page.locator("#overwriteDialog [value='overwrite']").is_visible())
    app.set(save="RECUPERADO.json")
    app.answer("save-as")
    check("Archivo borrado: se guarda en otro", app.file == "RECUPERADO.json" and app.text("RECUPERADO.json") == "Sin permiso")

    # Otra pestaña cambia el archivo recordado: la copia local no debe asociarse a él.
    app.page.evaluate("""() => {
        const data = JSON.parse(localStorage.getItem("oficina-document-v1"));
        localStorage.setItem("oficina-document-v1", JSON.stringify({ ...data, fileKey: "otra" }));
    }""")
    app.page.reload()
    app.page.wait_for_function(READY)
    check("Otra pestaña: no asocia un archivo ajeno", (app.state, app.file) == ("Cambios sin guardar", "Sin archivo"), f"{app.state} {app.file}")

    for width in (1100, 820, 700, 420):
        app.page.set_viewport_size({"width": width, "height": 700})
        app.page.wait_for_timeout(150)
        fits = app.page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth &&
            document.getElementById("saveButton").getBoundingClientRect().right <= innerWidth""")
        check(f"La barra superior cabe a {width}px", fits)
        app.shot(f"ancho-{width}")
    app.close("Problemas")


def download_case(browser):
    app = App(browser, NO_PICKERS)
    app.page.set_input_files("#loadFileInput", files=[{
        "name": "PROPUESTA.json", "mimeType": "application/json", "buffer": json.dumps(ORIGINAL).encode()}])
    app.page.wait_for_timeout(400)
    check("Sin la función: muestra el archivo cargado", app.file == "PROPUESTA.json")
    app.edit("Descarga")
    with app.page.expect_download() as download:
        app.page.click("#saveButton")
    check("Sin la función: «Guardar» descarga con el nombre del archivo", download.value.suggested_filename == "PROPUESTA.json")
    app.page.wait_for_timeout(200)
    check("Sin la función: explica que el original no cambia", "no puede modificar" in app.page.inner_text("#toast")
          and app.state == "Cambios sin guardar", app.state)
    app.page.locator("#documentTitle").click()
    app.page.keyboard.press(f"{MOD}+a")
    app.page.keyboard.type("OTRA")
    with app.page.expect_download() as download:
        app.page.click("#saveAsButton")
    check("Sin la función: «Guardar como» descarga con el título", download.value.suggested_filename == "OTRA.json")
    app.close("Sin la función")


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        for case in (overwrite_case, save_as_case, problems_case, download_case):
            try:
                case(browser)
            except Exception as error:  # Que un fallo no impida ver los demás casos.
                check(f"{case.__name__} termina", False, str(error)[:400])
        print("Fin de los casos")
        browser.close()

    failures = results.count(False)
    print(f"\n{len(results) - failures}/{len(results)} correctas")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
