const PROJECT_STORAGE_KEY = 'studioUI.editorProject.v1';

function parseStoredElement(html) {
    const template = document.createElement('template');
    template.innerHTML = String(html || '').trim();
    const el = template.content.firstElementChild;
    if (!el || !el.classList.contains('canvas-element')) return null;
    return el;
}

function normalizeStoredPage(rawPage, index) {
    const page = {
        id: typeof rawPage?.id === 'string' ? rawPage.id : generatePageId(),
        name: typeof rawPage?.name === 'string' && rawPage.name.trim() ? rawPage.name : `Page ${index + 1}`,
        elements: [],
        background: rawPage?.background || createDefaultBackground(),
        code: rawPage?.code || { html: '', css: '', js: '' }
    };
    ensurePageBackground(page);
    ensurePageCode(page);
    page.elements = Array.isArray(rawPage?.elements)
        ? rawPage.elements.map(parseStoredElement).filter(Boolean)
        : [];
    return page;
}

function serializePage(page) {
    return {
        id: page.id,
        name: page.name,
        background: ensurePageBackground(page),
        code: ensurePageCode(page),
        elements: page.elements.map((el) => el.outerHTML)
    };
}

function loadProjectFromStorage() {
    try {
        const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data || !Array.isArray(data.pages) || data.pages.length === 0) return null;
        const restoredPages = data.pages.map(normalizeStoredPage).filter(Boolean);
        if (!restoredPages.length) return null;
        return {
            pages: restoredPages,
            currentPageIndex: clampNumber(data.currentPageIndex, 0, restoredPages.length - 1, 0),
            canvasSettings: data.canvasSettings || null
        };
    } catch (error) {
        return null;
    }
}

function applyStoredCanvasSettings(settings) {
    if (!settings) return;
    if (typeof setCanvasAutoFit === 'function') {
        setCanvasAutoFit(settings.autoFit !== false);
    }
    if (canvasWidthInput) canvasWidthInput.value = clampNumber(settings.width, 320, 3840, 1920);
    if (canvasHeightInput) canvasHeightInput.value = clampNumber(settings.height, 240, 2160, 1080);
    if (canvasZoomInput) canvasZoomInput.value = clampNumber(settings.zoom, 25, 200, 100);
    applyCanvasSettings({ skipAutoFitReset: true });
}

let autosaveStatusTimer = null;

function updateAutosaveStatus(message) {
    const status = document.getElementById('autosave-status');
    if (!status) return;
    status.textContent = message;
    status.classList.add('is-visible');

    if (autosaveStatusTimer) clearTimeout(autosaveStatusTimer);
    autosaveStatusTimer = setTimeout(() => {
        status.classList.remove('is-visible');
    }, 1400);
}

function saveProjectToStorage() {
    if (!pages.length) return;
    try {
        const payload = {
            currentPageIndex,
            canvasSettings,
            pages: pages.map(serializePage)
        };
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(payload));
        updateAutosaveStatus('Сохранено');
    } catch (error) {
        updateAutosaveStatus('Не сохранено');
    }
}

function syncPageCounterFromPages() {
    pageCounter = pages.reduce((max, page) => {
        const match = String(page.id || '').match(/^page_(\d+)$/);
        return match ? Math.max(max, Number(match[1])) : max;
    }, pageCounter);
}
