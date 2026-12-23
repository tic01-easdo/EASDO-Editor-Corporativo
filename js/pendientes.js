"use strict";

// TEMPORAL: cuadro «Propuestas y pendientes» de la barra lateral. Las notas se guardan en
// docs/pendientes.txt y se comparten con commit y push. Para quitarlo, ver CLAUDE.md.
(() => {
    const FILE_URL = "docs/pendientes.txt";
    const FILE_NAME = "pendientes.txt";
    const DRAFT_KEY = "oficina-pendientes";
    const DB_NAME = "oficina-pendientes";
    const STORE_NAME = "archivo";

    const field = document.getElementById("notesField");
    const button = document.getElementById("notesSave");
    const status = document.getElementById("notesStatus");
    // Último contenido conocido del archivo; null si no se ha podido leer.
    let base = null;

    // Git puede cambiar los finales de línea según el sistema.
    const normalize = text => text.replace(/\r\n/g, "\n");

    function merge(fileText, ownText) {
        return fileText.trim() ? `${fileText.trimEnd()}\n\n--- Tus cambios sin guardar ---\n${ownText}` : ownText;
    }

    function update() {
        const saved = field.value === base;
        status.textContent = saved ? "Guardado" : "Sin guardar en el archivo";
        try {
            if (saved) {
                localStorage.removeItem(DRAFT_KEY);
            } else {
                localStorage.setItem(DRAFT_KEY, JSON.stringify({ base, text: field.value }));
            }
        } catch (error) {
            console.error("No se pudo conservar el borrador de las notas:", error);
        }
    }

    async function load() {
        let draft = null;
        try {
            draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
        } catch (error) {
            console.error("No se pudo recuperar el borrador de las notas:", error);
        }
        try {
            const response = await fetch(FILE_URL, { cache: "no-store" });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            base = normalize(await response.text());
        } catch (error) {
            console.error("No se pudieron leer las notas:", error);
        }

        if (!draft || typeof draft.text !== "string" || draft.text === base) {
            field.value = base || "";
        } else if (base === null || draft.base === base) {
            field.value = draft.text;
        } else {
            field.value = merge(base, draft.text);
            showToast("Las notas han cambiado: revisa y vuelve a guardar.");
        }
        field.disabled = false;
        button.disabled = false;
        if (base === null && !field.value) {
            status.textContent = "No se pudo leer el archivo";
        } else {
            update();
        }
    }

    // El archivo elegido se recuerda en IndexedDB, que admite guardar el identificador.
    async function withStore(mode, action) {
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            return await new Promise((resolve, reject) => {
                const request = action(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
        } finally {
            db.close();
        }
    }

    async function getFileHandle() {
        const stored = await withStore("readonly", store => store.get(FILE_NAME)).catch(() => null);
        if (stored) {
            const options = { mode: "readwrite" };
            if (await stored.queryPermission(options) === "granted" ||
                await stored.requestPermission(options) === "granted") {
                return stored;
            }
            throw new Error("No se ha dado permiso para escribir en el archivo.");
        }
        showToast(`Elige el archivo docs/${FILE_NAME} de la aplicación.`);
        const [handle] = await window.showOpenFilePicker({
            types: [{ description: "Notas", accept: { "text/plain": [".txt"] } }]
        });
        if (handle.name !== FILE_NAME) {
            throw new Error(`Hay que elegir el archivo ${FILE_NAME}.`);
        }
        await withStore("readwrite", store => store.put(handle, FILE_NAME))
            .catch(error => console.error("No se pudo recordar el archivo de notas:", error));
        return handle;
    }

    function download() {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([field.value], { type: "text/plain;charset=utf-8" }));
        link.download = FILE_NAME;
        link.click();
        URL.revokeObjectURL(link.href);
        showToast(`Copia el archivo descargado a docs/${FILE_NAME}.`);
    }

    async function save() {
        if (!window.showOpenFilePicker) {
            download();
            return;
        }
        button.disabled = true;
        try {
            const handle = await getFileHandle();
            const fileText = normalize(await (await handle.getFile()).text());
            const text = field.value;
            // Si el archivo ha cambiado desde que se leyó (p. ej. por un git pull), no se pisa.
            if (fileText !== base && fileText !== text) {
                base = fileText;
                field.value = merge(fileText, text);
                update();
                showToast("Las notas han cambiado: revisa y vuelve a guardar.");
                return;
            }
            const writable = await handle.createWritable();
            await writable.write(text);
            await writable.close();
            base = text;
            update();
            showToast("Notas guardadas. Haz commit y push para compartirlas.");
        } catch (error) {
            // AbortError: se ha cerrado el diálogo sin elegir archivo.
            if (error.name !== "AbortError") {
                console.error("No se pudieron guardar las notas:", error);
                // Si el archivo recordado ya no existe, la próxima vez se vuelve a elegir.
                if (error.name === "NotFoundError") {
                    await withStore("readwrite", store => store.delete(FILE_NAME)).catch(() => {});
                }
                showToast("No se pudieron guardar las notas.");
            }
        } finally {
            button.disabled = false;
        }
    }

    field.addEventListener("input", update);
    button.addEventListener("click", save);
    load();
})();
