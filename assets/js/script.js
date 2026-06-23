// === State ===
let pages = [];            // { id: "page_1", name: "Page 1", elements: [], background: { color, image } }
let currentPageIndex = 0;
let selectedElement = null;
let isDragging = false;
let isResizing = false;
let isPanning = false;
let offset = { x: 0, y: 0 };
let rafId = null;
let canvasSettings = { width: 1920, height: 1080, zoom: 100 };
const CANVAS_WIDTH_MIN = 320;
const CANVAS_WIDTH_MAX = 3840;
const CANVAS_HEIGHT_MIN = 240;
const CANVAS_HEIGHT_MAX = 2160;
const CANVAS_ZOOM_MIN = 25;
const CANVAS_ZOOM_MAX = 200;
const initializedElements = new WeakSet();
let pageCounter = 0;
let resizeState = null;
let panState = null;
let dragPointerTarget = null;
let codeEditorLanguage = 'html';
let canvasViewportRefreshId = null;
let devicePixelRatioWatcher = null;
let isSpacePanning = false;
let canvasAutoFit = true;
const supportsPointerEvents = typeof window !== 'undefined' && 'PointerEvent' in window;
const POINTER_START_EVENT = supportsPointerEvents ? 'pointerdown' : 'mousedown';
const POINTER_MOVE_EVENT = supportsPointerEvents ? 'pointermove' : 'mousemove';
const POINTER_END_EVENT = supportsPointerEvents ? 'pointerup' : 'mouseup';
const POINTER_CANCEL_EVENT = supportsPointerEvents ? 'pointercancel' : 'mouseup';
const TOOLBOX_MIME = 'application/x-editor-component';
const SUPPORTED_COMPONENT_TYPES = new Set([
    'button',
    'input',
    'text',
    'image',
    'container',
    'centerTextBox',
    'heading',
    'paragraph',
    'icon',
    'list',
    'panel'
]);

// DOM ссылки
const canvas = document.getElementById('canvas');
const canvasShell = document.getElementById('canvas-shell');
const selectionOverlay = document.getElementById('selection-overlay');
const inspector = document.getElementById('inspector');
const noSelection = document.getElementById('no-selection');
const propX = document.getElementById('prop-x');
const propY = document.getElementById('prop-y');
const propW = document.getElementById('prop-w');
const propH = document.getElementById('prop-h');
const radiusSection = document.getElementById('radius-section');
const propRadius = document.getElementById('prop-radius');
const propText = document.getElementById('prop-text');
const typographySection = document.getElementById('typography-section');
const propFontSize = document.getElementById('prop-font-size');
const headingSection = document.getElementById('heading-section');
const propHeadingLevel = document.getElementById('prop-heading-level');
const listSection = document.getElementById('list-section');
const propList = document.getElementById('prop-list');
const propListStyle = document.getElementById('prop-list-style');
const addListItemBtn = document.getElementById('add-list-item');
const linkSection = document.getElementById('link-section');
const propLinkPage = document.getElementById('prop-link-page');
const panelSection = document.getElementById('panel-section');
const propPanelPosition = document.getElementById('prop-panel-position');
const propPanelLogo = document.getElementById('prop-panel-logo');
const propPanelMenu = document.getElementById('prop-panel-menu');
const pageTabs = document.getElementById('page-tabs');
const canvasWidthInput = document.getElementById('canvas-width');
const canvasHeightInput = document.getElementById('canvas-height');
const canvasZoomInput = document.getElementById('canvas-zoom');
const canvasZoomValue = document.getElementById('canvas-zoom-value');
const canvasBgColorInput = document.getElementById('canvas-bg-color');
const canvasBgImageInput = document.getElementById('canvas-bg-image');
const canvasBgClearBtn = document.getElementById('canvas-bg-clear');
const canvasWorkspace = document.querySelector('.canvas-workspace');
const canvasScroll = document.querySelector('.canvas-scroll');
const horizontalRuler = document.getElementById('ruler-horizontal');
const verticalRuler = document.getElementById('ruler-vertical');
const codeEditorText = document.getElementById('code-editor-text');
const codeGenerateBtn = document.getElementById('code-generate-btn');
const codeCopyBtn = document.getElementById('code-copy-btn');
const codeDownloadBtn = document.getElementById('code-download-btn');
const codeTabButtons = document.querySelectorAll('.code-tab[data-code-lang]');
const panelToggleButtons = document.querySelectorAll('.panel-toggle[data-toggle-panel]');
const panelResizers = document.querySelectorAll('.panel-resizer[data-resizer]');
const exportProjectBtn = document.getElementById('export-project-btn');
const fitCanvasBtn = document.getElementById('fit-canvas-btn');
const resetCanvasBtn = document.getElementById('reset-canvas-btn');
const addPageBtn = document.getElementById('add-page-btn');
const deleteElementBtn = document.getElementById('delete-element-btn');
const alignButtons = document.querySelectorAll('[data-align]');

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    if (!canvas) return;

    setupCanvasControls();
    applyCanvasSettings();

    const savedProject = loadProjectFromStorage();
    if (savedProject) {
        pages = savedProject.pages;
        currentPageIndex = savedProject.currentPageIndex;
        syncPageCounterFromPages();
        applyStoredCanvasSettings(savedProject.canvasSettings);
        canvas.innerHTML = '';
        renderPage(currentPageIndex);
    } else {
        const defaultPage = { id: generatePageId(), name: 'Page 1', elements: [], background: createDefaultBackground(), code: { html: '', css: '', js: '' } };
        // Build the starter page from existing markup or default elements.
        const initialElements = canvas.children.length ? Array.from(canvas.children) : createStarterElements();
        initialElements.forEach(child => defaultPage.elements.push(child));
        canvas.innerHTML = '';
        pages.push(defaultPage);
        renderPage(0);
    }
    setupCanvasPanShortcuts();
    setupDragEvents();
    setupResizeHandles();
    setupToolboxDragDrop();
    setupEditorActions();
    setupCodeEditor();
    setupPanelToggles();
    setupPanelResizers();
    setupCanvasViewportObservers();
    updateFitButtonState();
    adaptCanvasAfterLayout({ center: true });
});

// Basic helpers moved to `editor-utils.js`

function isEditableTarget(target) {
    if (!(target instanceof Element)) return false;
    return !!target.closest('input, textarea, select, button, [contenteditable="true"]');
}

function isPrimaryPointer(event) {
    return event.button === undefined || event.button === 0;
}

function capturePointer(target, event) {
    if (!supportsPointerEvents || !target?.setPointerCapture || event.pointerId === undefined) return;
    try {
        target.setPointerCapture(event.pointerId);
    } catch (error) {
        // Pointer capture can fail if the pointer is already released.
    }
}

function releasePointer(target, event) {
    if (!supportsPointerEvents || !target?.releasePointerCapture || event?.pointerId === undefined) return;
    try {
        target.releasePointerCapture(event.pointerId);
    } catch (error) {
        // Ignore already released pointers.
    }
}

function setSpacePanning(active) {
    isSpacePanning = active;
    document.body.classList.toggle('is-space-panning', active);
}

function updateFitButtonState() {
    if (!fitCanvasBtn) return;
    fitCanvasBtn.classList.toggle('is-active', canvasAutoFit);
    fitCanvasBtn.setAttribute('aria-pressed', canvasAutoFit ? 'true' : 'false');
}

function setCanvasAutoFit(active) {
    canvasAutoFit = active;
    if (canvasSettings) {
        canvasSettings.autoFit = active;
    }
    updateFitButtonState();
}

function getCanvasFitProfile() {
    const body = document.body;
    const hiddenPanels = ['hide-left', 'hide-right', 'hide-code']
        .filter((className) => body.classList.contains(className)).length;

    if (hiddenPanels === 3) {
        return { inlineGap: 8, blockGap: 12, maxZoom: CANVAS_ZOOM_MAX };
    }

    if (hiddenPanels > 0) {
        return { inlineGap: 18, blockGap: 24, maxZoom: 180 };
    }

    return { inlineGap: 34, blockGap: 42, maxZoom: 150 };
}

function getCanvasFitZoom(maxZoom) {
    if (!canvasScroll) return canvasSettings.zoom;

    const profile = getCanvasFitProfile();
    const rulerWidth = 32;
    const rulerHeight = 28;
    const fitMaxZoom = Number.isFinite(maxZoom) ? maxZoom : profile.maxZoom;
    const availableWidth = Math.max(160, canvasScroll.clientWidth - rulerWidth - profile.inlineGap * 2);
    const availableHeight = Math.max(160, canvasScroll.clientHeight - rulerHeight - profile.blockGap * 2);
    const widthScale = availableWidth / Math.max(1, canvasSettings.width);
    const heightScale = availableHeight / Math.max(1, canvasSettings.height);
    const rawZoom = widthScale * 100;
    const minimumReadableZoom = Math.min(widthScale, heightScale) * 100;
    const roundedZoom = Math.floor(rawZoom / 5) * 5;

    return clampNumber(Math.max(roundedZoom, Math.floor(minimumReadableZoom / 5) * 5), CANVAS_ZOOM_MIN, Math.min(CANVAS_ZOOM_MAX, fitMaxZoom), 100);
}

function fitCanvasToWorkspace(options = {}) {
    if (!canvasZoomInput || !canvasScroll) return;
    const { center = true, maxZoom } = options;
    const nextZoom = getCanvasFitZoom(maxZoom);
    const currentZoom = clampNumber(canvasZoomInput.value, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX, 100);

    if (currentZoom === nextZoom) {
        refreshCanvasViewportMetrics();
        if (center) centerCanvasViewport({ vertical: 'top' });
        return;
    }

    canvasZoomInput.value = nextZoom;
    applyCanvasSettings({ skipAutoFitReset: true });

    if (center) {
        centerCanvasViewport({ vertical: 'top' });
    }
}

function adaptCanvasAfterLayout(options = {}) {
    const { center = true } = options;
    requestAnimationFrame(() => {
        refreshCanvasViewportMetrics();
        if (canvasAutoFit) {
            fitCanvasToWorkspace({ center });
            requestAnimationFrame(() => fitCanvasToWorkspace({ center }));
            return;
        }
        if (center) {
            centerCanvasViewport();
        }
    });
}

function setupCanvasPanShortcuts() {
    document.addEventListener('keydown', (event) => {
        if (event.code !== 'Space' || event.repeat || isEditableTarget(event.target)) return;
        event.preventDefault();
        setSpacePanning(true);
    });

    document.addEventListener('keyup', (event) => {
        if (event.code !== 'Space') return;
        setSpacePanning(false);
    });

    window.addEventListener('blur', () => {
        setSpacePanning(false);
    });
}

function setupEditorActions() {
    if (exportProjectBtn) {
        exportProjectBtn.addEventListener('click', exportProject);
    }
    if (fitCanvasBtn) {
        fitCanvasBtn.addEventListener('click', () => {
            setCanvasAutoFit(true);
            fitCanvasToWorkspace({ center: true });
        });
    }
    if (resetCanvasBtn) {
        resetCanvasBtn.addEventListener('click', resetCanvasView);
    }
    if (addPageBtn) {
        addPageBtn.addEventListener('click', addPage);
    }
    if (deleteElementBtn) {
        deleteElementBtn.addEventListener('click', deleteElement);
    }
    alignButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const alignType = btn.dataset.align;
            if (alignType) alignElement(alignType);
        });
    });
}

function createStarterElements() {
    const button = document.createElement('button');
    button.className = 'canvas-element element-btn';
    button.textContent = 'Кнопка';
    button.style.left = '50px';
    button.style.top = '50px';

    const title = document.createElement('div');
    title.className = 'canvas-element element-text';
    title.contentEditable = true;
    title.textContent = 'Заголовок макета';
    title.style.left = '50px';
    title.style.top = '120px';
    title.style.fontSize = '24px';
    title.style.fontWeight = 'bold';

    return [button, title];
}

function ensurePageCode(page) {
    if (!page) return { html: '', css: '', js: '' };
    if (!page.code) page.code = { html: '', css: '', js: '' };
    if (typeof page.code.html !== 'string') page.code.html = '';
    if (typeof page.code.css !== 'string') page.code.css = '';
    if (typeof page.code.js !== 'string') page.code.js = '';
    return page.code;
}

function getGeneratedCodeByLanguage(page, lang) {
    const safePage = page || pages[currentPageIndex];
    if (!safePage) return '';

    if (lang === 'css') {
        return `html, body {\n  margin: 0;\n  padding: 0;\n  min-height: 100%;\n}\nbody {\n  background: #f1f5f9;\n  min-height: 100vh;\n  min-height: 100dvh;\n  padding: 24px;\n  overflow: auto;\n}\n.canvas-wrap {\n  width: min(100%, ${canvasSettings.width}px);\n  margin: 0 auto;\n  overflow: auto;\n}\n.canvas {\n  width: ${canvasSettings.width}px;\n  height: ${canvasSettings.height}px;\n  ${buildCanvasBackgroundCSS(safePage.background)}\n  position: relative;\n  overflow: hidden;\n}\n.canvas > * { position: absolute; }\n@media (max-width: 768px) {\n  body { padding: 12px; }\n  .canvas-wrap { width: 100%; }\n}`;
    }

    if (lang === 'js') {
        if (typeof getDefaultExportScript === 'function') return getDefaultExportScript();
        return `document.querySelectorAll('[data-link-href]').forEach((el) => {\n  el.addEventListener('click', () => {\n    const href = el.getAttribute('data-link-href');\n    if (href) window.location.href = href;\n  });\n});`;
    }

    const exportPages = getExportPagesMeta();
    const pageFolderById = new Map(exportPages.map(p => [p.id, p.folderName]));
    const elementsHTML = safePage.elements.map(el => `  ${buildExportElementHTML(el, pageFolderById)}`).join('\n');
    return `<!DOCTYPE html>\n<html lang="ru">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <main class="canvas-wrap">\n    <div class="canvas">\n${elementsHTML}\n    </div>\n  </main>\n  <script src="script.js"><\/script>\n</body>\n</html>`;
}

function setActiveCodeTab(lang) {
    codeEditorLanguage = lang;
    codeTabButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.codeLang === lang));
}

function refreshCodeEditor() {
    if (!codeEditorText) return;
    const page = pages[currentPageIndex];
    if (!page) return;
    const codeStore = ensurePageCode(page);
    if (!codeStore[codeEditorLanguage]) {
        codeStore[codeEditorLanguage] = getGeneratedCodeByLanguage(page, codeEditorLanguage);
    }
    codeEditorText.value = codeStore[codeEditorLanguage];
}

function setupCodeEditor() {
    if (!codeEditorText || !codeTabButtons.length) return;

    codeTabButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const lang = btn.dataset.codeLang;
            if (!lang) return;
            const page = pages[currentPageIndex];
            if (page) {
                ensurePageCode(page)[codeEditorLanguage] = codeEditorText.value;
                saveProjectToStorage();
            }
            setActiveCodeTab(lang);
            refreshCodeEditor();
        });
    });

    codeEditorText.addEventListener('input', () => {
        const page = pages[currentPageIndex];
        if (!page) return;
        ensurePageCode(page)[codeEditorLanguage] = codeEditorText.value;
        saveProjectToStorage();
    });

    if (codeGenerateBtn) {
        codeGenerateBtn.addEventListener('click', () => {
            const page = pages[currentPageIndex];
            if (!page) return;
            ensurePageCode(page)[codeEditorLanguage] = getGeneratedCodeByLanguage(page, codeEditorLanguage);
            refreshCodeEditor();
            saveProjectToStorage();
        });
    }

    if (codeCopyBtn) {
        codeCopyBtn.addEventListener('click', async () => {
            if (!codeEditorText.value) return;
            try {
                await navigator.clipboard.writeText(codeEditorText.value);
                codeCopyBtn.textContent = 'Скопировано';
                setTimeout(() => { codeCopyBtn.textContent = 'Копировать'; }, 900);
            } catch (e) {
                codeEditorText.select();
                document.execCommand('copy');
            }
        });
    }

    if (codeDownloadBtn) {
        codeDownloadBtn.addEventListener('click', () => {
            const ext = codeEditorLanguage === 'html' ? 'html' : (codeEditorLanguage === 'css' ? 'css' : 'js');
            const blob = new Blob([codeEditorText.value || ''], { type: 'text/plain;charset=utf-8' });
            saveAs(blob, `page_${currentPageIndex + 1}.${ext}`);
        });
    }

    setActiveCodeTab(codeEditorLanguage);
    refreshCodeEditor();
}

function setupPanelToggles() {
    if (!panelToggleButtons.length) return;

    const classByPanel = {
        left: 'hide-left',
        right: 'hide-right',
        code: 'hide-code'
    };

    const syncToggleState = () => {
        panelToggleButtons.forEach((btn) => {
            const panel = btn.dataset.togglePanel;
            const hideClass = classByPanel[panel];
            if (!hideClass) return;
            const isActive = !document.body.classList.contains(hideClass);
            btn.classList.toggle('is-active', isActive);
        });
    };

    syncToggleState();

    panelToggleButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const panel = btn.dataset.togglePanel;
            const hideClass = classByPanel[panel];
            if (!hideClass) return;

            document.body.classList.toggle(hideClass);
            syncToggleState();
            setCanvasAutoFit(true);
            adaptCanvasAfterLayout({ center: true });
        });
    });
}

function setupPanelResizers() {
    if (!panelResizers.length) return;

    const body = document.body;
    const key = 'editorPanelSizes.v1';
    const defaults = {
        left: 240,
        right: 280,
        code: 340
    };
    const limits = {
        left: { min: 180, max: 460 },
        right: { min: 220, max: 520 },
        code: { min: 260, max: 760 }
    };

    const applyPanelWidth = (panel, valuePx) => {
        if (!Number.isFinite(valuePx)) return;
        const limit = limits[panel];
        if (!limit) return;
        const safeValue = clampNumber(valuePx, limit.min, limit.max, defaults[panel]);
        body.style.setProperty(`--${panel}-panel-width`, `${safeValue}px`);
    };

    const persistPanelWidths = () => {
        const snapshot = {
            left: parseFloat(getComputedStyle(body).getPropertyValue('--left-panel-width')) || defaults.left,
            right: parseFloat(getComputedStyle(body).getPropertyValue('--right-panel-width')) || defaults.right,
            code: parseFloat(getComputedStyle(body).getPropertyValue('--code-panel-width')) || defaults.code
        };
        localStorage.setItem(key, JSON.stringify(snapshot));
    };

    const restorePanelWidths = () => {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return;
            const saved = JSON.parse(raw);
            if (!saved || typeof saved !== 'object') return;
            applyPanelWidth('left', Number(saved.left));
            applyPanelWidth('right', Number(saved.right));
            applyPanelWidth('code', Number(saved.code));
        } catch (err) {
            // ignore invalid local storage payload
        }
    };

    restorePanelWidths();

    const canResize = (panel) => {
        if (window.matchMedia('(max-width: 768px)').matches) return false;
        if (panel === 'left') return !body.classList.contains('hide-left');
        if (panel === 'right') return !body.classList.contains('hide-right');
        if (panel === 'code') return !body.classList.contains('hide-code');
        return false;
    };

    const updateFromDrag = (panel, startWidth, deltaX) => {
        if (panel === 'left') return startWidth + deltaX;
        if (panel === 'right') return startWidth - deltaX;
        if (panel === 'code') return startWidth - deltaX;
        return startWidth;
    };

    panelResizers.forEach((resizer) => {
        const panel = resizer.dataset.resizer;
        if (!panel) return;

        resizer.addEventListener('dblclick', () => {
            applyPanelWidth(panel, defaults[panel]);
            persistPanelWidths();
            adaptCanvasAfterLayout({ center: true });
        });

        resizer.addEventListener(POINTER_START_EVENT, (e) => {
            if (!isPrimaryPointer(e) || !canResize(panel)) return;
            e.preventDefault();
            capturePointer(resizer, e);

            const varName = `--${panel}-panel-width`;
            const startWidth = parseFloat(getComputedStyle(body).getPropertyValue(varName)) || defaults[panel];
            const startX = e.clientX;

            body.classList.add('is-resizing-panels');

            const onMove = (moveEvent) => {
                const deltaX = moveEvent.clientX - startX;
                const nextWidth = updateFromDrag(panel, startWidth, deltaX);
                applyPanelWidth(panel, nextWidth);
                scheduleCanvasViewportRefresh();
            };

            const onUp = () => {
                body.classList.remove('is-resizing-panels');
                persistPanelWidths();
                adaptCanvasAfterLayout({ center: true });
                releasePointer(resizer, e);
                window.removeEventListener(POINTER_MOVE_EVENT, onMove);
                window.removeEventListener(POINTER_END_EVENT, onUp);
                if (POINTER_CANCEL_EVENT !== POINTER_END_EVENT) {
                    window.removeEventListener(POINTER_CANCEL_EVENT, onUp);
                }
            };

            window.addEventListener(POINTER_MOVE_EVENT, onMove);
            window.addEventListener(POINTER_END_EVENT, onUp);
            if (POINTER_CANCEL_EVENT !== POINTER_END_EVENT) {
                window.addEventListener(POINTER_CANCEL_EVENT, onUp);
            }
        });
    });
}

function setupCanvasControls() {
    if (!canvasWidthInput || !canvasHeightInput || !canvasZoomInput) return;

    const applyCanvasSizeChange = () => {
        applyCanvasSettings();
        if (canvasAutoFit) fitCanvasToWorkspace({ center: true });
    };

    canvasWidthInput.addEventListener('change', applyCanvasSizeChange);
    canvasHeightInput.addEventListener('change', applyCanvasSizeChange);
    canvasZoomInput.addEventListener('input', () => {
        setCanvasAutoFit(false);
        applyCanvasSettings();
    });

    if (canvasWorkspace) {
        canvasWorkspace.addEventListener('wheel', (e) => {
            if (!e.shiftKey && !e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            e.stopPropagation();
            const currentZoom = clampNumber(canvasZoomInput.value, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX, 100);
            const delta = e.deltaY < 0 ? 5 : -5;
            setCanvasAutoFit(false);
            setCanvasZoomAt(currentZoom + delta, e.clientX, e.clientY);
        }, { passive: false });
    }

    if (canvasBgColorInput) {
        canvasBgColorInput.addEventListener('input', updateCurrentPageBackgroundFromControls);
    }
    if (canvasBgImageInput) {
        canvasBgImageInput.addEventListener('change', updateCurrentPageBackgroundFromControls);
        canvasBgImageInput.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            updateCurrentPageBackgroundFromControls();
        });
    }
    if (canvasBgClearBtn) {
        canvasBgClearBtn.addEventListener('click', () => {
            if (canvasBgImageInput) canvasBgImageInput.value = '';
            updateCurrentPageBackgroundFromControls();
        });
    }
}

function setCanvasZoomAt(nextZoom, clientX, clientY) {
    if (!canvas || !canvasScroll || !canvasZoomInput) {
        if (canvasZoomInput) canvasZoomInput.value = clampNumber(nextZoom, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX, 100);
        applyCanvasSettings();
        return;
    }

    const beforeScale = getCanvasScale();
    const beforeCanvasRect = canvas.getBoundingClientRect();
    const beforeScrollRect = canvasScroll.getBoundingClientRect();
    const focusX = Number.isFinite(clientX) ? clientX : beforeCanvasRect.left + beforeCanvasRect.width / 2;
    const focusY = Number.isFinite(clientY) ? clientY : beforeCanvasRect.top + beforeCanvasRect.height / 2;
    const canvasPointX = clampNumber((focusX - beforeCanvasRect.left) / beforeScale, 0, canvasSettings.width, 0);
    const canvasPointY = clampNumber((focusY - beforeCanvasRect.top) / beforeScale, 0, canvasSettings.height, 0);
    const viewportX = focusX - beforeScrollRect.left;
    const viewportY = focusY - beforeScrollRect.top;

    canvasZoomInput.value = clampNumber(nextZoom, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX, 100);
    applyCanvasSettings();

    requestAnimationFrame(() => {
        const afterScale = getCanvasScale();
        const afterCanvasRect = canvas.getBoundingClientRect();
        const afterScrollRect = canvasScroll.getBoundingClientRect();
        const nextViewportX = afterCanvasRect.left - afterScrollRect.left + canvasPointX * afterScale;
        const nextViewportY = afterCanvasRect.top - afterScrollRect.top + canvasPointY * afterScale;
        canvasScroll.scrollLeft += Math.round(nextViewportX - viewportX);
        canvasScroll.scrollTop += Math.round(nextViewportY - viewportY);
        updateSelectionOverlay();
    });
}

function createRulerMark(axis, value, scale, isMajor) {
    const mark = document.createElement('span');
    mark.className = `ruler-mark${isMajor ? ' ruler-mark--major' : ''}`;
    const position = `${Math.round(value * scale)}px`;

    if (axis === 'horizontal') {
        mark.style.left = position;
    } else {
        mark.style.top = position;
    }

    return mark;
}

function createRulerLabel(axis, value, scale) {
    const label = document.createElement('span');
    label.className = 'ruler-label';
    label.textContent = String(value);
    const position = `${Math.round(value * scale)}px`;

    if (axis === 'horizontal') {
        label.style.left = position;
    } else {
        label.style.top = position;
    }

    return label;
}

function renderRuler(axis, ruler, length, scale) {
    if (!ruler) return;

    const scaledLength = Math.ceil(length * scale);
    const minorStep = scale < 0.75 ? 100 : 50;
    const majorStep = scale < 0.75 ? 200 : 100;
    const fragment = document.createDocumentFragment();

    ruler.style[axis === 'horizontal' ? 'width' : 'height'] = `${scaledLength}px`;

    for (let value = 0; value <= length; value += minorStep) {
        const isMajor = value % majorStep === 0;
        fragment.appendChild(createRulerMark(axis, value, scale, isMajor));

        if (isMajor && value > 0) {
            fragment.appendChild(createRulerLabel(axis, value, scale));
        }
    }

    ruler.replaceChildren(fragment);
}

function renderCanvasRulers(width, height, scale) {
    renderRuler('horizontal', horizontalRuler, width, scale);
    renderRuler('vertical', verticalRuler, height, scale);
}

function refreshCanvasViewportMetrics() {
    if (!canvas) return;

    const { width, height, zoom } = canvasSettings;
    const scale = zoom / 100;

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.style.transform = `scale(${scale})`;

    if (canvasShell) {
        canvasShell.style.width = `${Math.ceil(width * scale)}px`;
        canvasShell.style.height = `${Math.ceil(height * scale)}px`;
    }

    renderCanvasRulers(width, height, scale);

    updateSelectionOverlay();
}

function scheduleCanvasViewportRefresh() {
    if (canvasViewportRefreshId) cancelAnimationFrame(canvasViewportRefreshId);
    canvasViewportRefreshId = requestAnimationFrame(() => {
        canvasViewportRefreshId = null;
        refreshCanvasViewportMetrics();
        if (canvasAutoFit) {
            fitCanvasToWorkspace({ center: false });
        }
    });
}

function watchDevicePixelRatioChanges() {
    if (!window.matchMedia) return;

    if (devicePixelRatioWatcher) {
        devicePixelRatioWatcher.removeEventListener('change', watchDevicePixelRatioChanges);
    }

    devicePixelRatioWatcher = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    devicePixelRatioWatcher.addEventListener('change', watchDevicePixelRatioChanges);
    scheduleCanvasViewportRefresh();
}

function setupCanvasViewportObservers() {
    window.addEventListener('resize', scheduleCanvasViewportRefresh);
    window.addEventListener('orientationchange', scheduleCanvasViewportRefresh);

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', scheduleCanvasViewportRefresh);
        window.visualViewport.addEventListener('scroll', scheduleCanvasViewportRefresh);
    }

    watchDevicePixelRatioChanges();
}

function applyCanvasSettings(options = {}) {
    if (!canvas) return;
    const { skipAutoFitReset = false } = options;

    const width = clampNumber(canvasWidthInput?.value, CANVAS_WIDTH_MIN, CANVAS_WIDTH_MAX, 1920);
    const height = clampNumber(canvasHeightInput?.value, CANVAS_HEIGHT_MIN, CANVAS_HEIGHT_MAX, 1080);
    const zoom = clampNumber(canvasZoomInput?.value, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX, 100);

    if (!skipAutoFitReset && canvasSettings.zoom !== zoom) {
        setCanvasAutoFit(false);
    }

    canvasSettings = { width, height, zoom, autoFit: canvasAutoFit };
    refreshCanvasViewportMetrics();

    if (canvasWidthInput) canvasWidthInput.value = width;
    if (canvasHeightInput) canvasHeightInput.value = height;
    if (canvasZoomInput) canvasZoomInput.value = zoom;
    if (canvasZoomValue) canvasZoomValue.textContent = `${zoom}%`;

    if (selectedElement) updateInspector();
    saveProjectToStorage();
}

function resetCanvasView() {
    setCanvasAutoFit(false);
    if (canvasWidthInput) canvasWidthInput.value = 1920;
    if (canvasHeightInput) canvasHeightInput.value = 1080;
    if (canvasZoomInput) canvasZoomInput.value = 100;
    applyCanvasSettings();
    centerCanvasViewport();
}

function setupResizeHandles() {
    if (!selectionOverlay) return;
    selectionOverlay.querySelectorAll('.resize-handle').forEach(handle => {
        handle.addEventListener(POINTER_START_EVENT, (e) => {
            if (!selectedElement) return;
            if (!isPrimaryPointer(e)) return;
            e.preventDefault();
            e.stopPropagation();
            capturePointer(handle, e);

            isResizing = true;
            isDragging = false;
            resizeState = {
                dir: handle.dataset.dir || 'se',
                mouseX: e.clientX,
                mouseY: e.clientY,
                left: parseInt(selectedElement.style.left, 10) || 0,
                top: parseInt(selectedElement.style.top, 10) || 0,
                width: Math.max(10, selectedElement.offsetWidth),
                height: Math.max(10, selectedElement.offsetHeight),
                pointerTarget: handle
            };
        });
    });
}

function setupToolboxDragDrop() {
    const toolButtons = document.querySelectorAll('.tool-btn[data-element]');
    toolButtons.forEach((btn) => {
        btn.addEventListener('dragstart', (e) => {
            const elementType = btn.dataset.element;
            if (!elementType || !e.dataTransfer) return;
            e.dataTransfer.effectAllowed = 'copy';
            e.dataTransfer.setData(TOOLBOX_MIME, elementType);
            e.dataTransfer.setData('text/plain', elementType);
            btn.classList.add('tool-btn--dragging');
        });

        btn.addEventListener('dragend', () => {
            btn.classList.remove('tool-btn--dragging');
            canvas?.classList.remove('is-drop-target');
        });
    });

    if (!canvas) return;

    canvas.addEventListener('dragover', (e) => {
        const types = e.dataTransfer?.types ? Array.from(e.dataTransfer.types) : [];
        if (!types.includes(TOOLBOX_MIME) && !types.includes('text/plain')) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        canvas.classList.add('is-drop-target');
    });

    canvas.addEventListener('dragleave', () => {
        canvas.classList.remove('is-drop-target');
    });

    canvas.addEventListener('drop', (e) => {
        const droppedType = e.dataTransfer?.getData(TOOLBOX_MIME) || e.dataTransfer?.getData('text/plain');
        if (!droppedType || !SUPPORTED_COMPONENT_TYPES.has(droppedType)) return;
        e.preventDefault();
        canvas.classList.remove('is-drop-target');

        const scale = getCanvasScale();
        const rect = canvas.getBoundingClientRect();
        const x = Math.max(0, Math.round((e.clientX - rect.left) / scale));
        const y = Math.max(0, Math.round((e.clientY - rect.top) / scale));

        addElement(droppedType, { left: x, top: y });
    });
}

// List and panel helpers moved to `editor-utils.js`

function updateSelectionOverlay() {
    if (!selectionOverlay) return;
    if (!selectedElement) {
        selectionOverlay.classList.add('hidden');
        return;
    }

    const scale = getCanvasScale();
    const left = (parseInt(selectedElement.style.left, 10) || 0) * scale;
    const top = (parseInt(selectedElement.style.top, 10) || 0) * scale;
    const width = selectedElement.offsetWidth * scale;
    const height = selectedElement.offsetHeight * scale;

    selectionOverlay.classList.remove('hidden');
    selectionOverlay.style.left = `${left}px`;
    selectionOverlay.style.top = `${top}px`;
    selectionOverlay.style.width = `${width}px`;
    selectionOverlay.style.height = `${height}px`;
}

function applyResizeByDelta(dx, dy) {
    if (!selectedElement || !resizeState) return;
    const minSize = 20;
    const maxWidth = canvas.clientWidth;
    const maxHeight = canvas.clientHeight;

    const right = resizeState.left + resizeState.width;
    const bottom = resizeState.top + resizeState.height;
    let nextLeft = resizeState.left;
    let nextTop = resizeState.top;
    let nextWidth = resizeState.width;
    let nextHeight = resizeState.height;
    const dir = resizeState.dir;

    if (dir.includes('e')) {
        nextWidth = Math.max(minSize, Math.min(maxWidth - resizeState.left, resizeState.width + dx));
    }
    if (dir.includes('s')) {
        nextHeight = Math.max(minSize, Math.min(maxHeight - resizeState.top, resizeState.height + dy));
    }
    if (dir.includes('w')) {
        nextLeft = Math.max(0, Math.min(right - minSize, resizeState.left + dx));
        nextWidth = right - nextLeft;
    }
    if (dir.includes('n')) {
        nextTop = Math.max(0, Math.min(bottom - minSize, resizeState.top + dy));
        nextHeight = bottom - nextTop;
    }

    selectedElement.style.left = `${Math.round(nextLeft)}px`;
    selectedElement.style.top = `${Math.round(nextTop)}px`;
    selectedElement.style.width = `${Math.round(nextWidth)}px`;
    selectedElement.style.height = `${Math.round(nextHeight)}px`;
}

// === Переключение страниц ===
function renderPage(index) {
    currentPageIndex = index;
    ensurePageCode(pages[index]);
    canvas.innerHTML = '';
    selectedElement = null;
    inspector.classList.add('hidden');
    noSelection.classList.remove('hidden');
    updateSelectionOverlay();
    pages[index].elements.forEach(el => {
        initElement(el);
        canvas.appendChild(el);
    });
    const background = ensurePageBackground(pages[index]);
    syncBackgroundControls(background);
    applyCanvasBackground(background);
    renderPageTabs();
    renderLinkPageOptions();
    if (canvasAutoFit) {
        adaptCanvasAfterLayout({ center: true });
    } else {
        centerCanvasViewport();
    }
    refreshCodeEditor();
}

function renderPageTabs() {
    pageTabs.innerHTML = '';
    pages.forEach((page, idx) => {
        const tab = document.createElement('div');
        tab.className = 'page-tab' + (idx === currentPageIndex ? ' active' : '');
        tab.addEventListener('click', () => switchPage(idx));

        const label = document.createElement('span');
        label.textContent = page.name;
        tab.appendChild(label);

        if (pages.length > 1) {
            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.textContent = '✕';
            deleteBtn.addEventListener('click', (event) => deletePage(idx, event));
            tab.appendChild(deleteBtn);
        }
        pageTabs.appendChild(tab);
    });
}

function switchPage(idx) {
    if (idx === currentPageIndex) return;
    // Сохраняем текущие элементы страницы
    pages[currentPageIndex].elements = Array.from(canvas.children);
    if (codeEditorText) ensurePageCode(pages[currentPageIndex])[codeEditorLanguage] = codeEditorText.value;
    renderPage(idx);
    saveProjectToStorage();
}

function addPage() {
    const name = prompt('Название страницы:', `Page ${pages.length + 1}`);
    if (!name) return;
    pages.push({ id: generatePageId(), name, elements: [], background: createDefaultBackground(), code: { html: '', css: '', js: '' } });
    renderPage(pages.length - 1);
    saveProjectToStorage();
}

function deletePage(idx, event) {
    if (event) event.stopPropagation();
    if (pages.length <= 1) return;
    const removedId = pages[idx].id;
    pages.splice(idx, 1);
    cleanupLinksToRemovedPage(removedId);
    if (currentPageIndex >= pages.length) currentPageIndex = pages.length - 1;
    renderPage(currentPageIndex);
    saveProjectToStorage();
}

function cleanupLinksToRemovedPage(removedId) {
    pages.forEach(page => {
        page.elements.forEach(el => {
            if (el.dataset.pageLinkId === removedId) {
                delete el.dataset.pageLinkId;
            }
        });
    });
}

// === Добавление элементов ===
function addElement(type, options = {}) {
    let el;
    const left = Number.isFinite(options.left) ? options.left : 300;
    const top = Number.isFinite(options.top) ? options.top : 200;
    const defaults = { left: `${left}px`, top: `${top}px` };
    switch(type) {
        case 'button':
            el = document.createElement('button');
            el.className = 'canvas-element element-btn';
            el.innerText = 'Кнопка';
            break;
        case 'input':
            el = document.createElement('input');
            el.className = 'canvas-element element-input';
            el.placeholder = 'Введите текст...';
            break;
        case 'text':
            el = document.createElement('div');
            el.className = 'canvas-element element-text';
            el.contentEditable = true;
            el.innerText = 'Редактируемый текст';
            break;
        case 'image':
            const url = prompt('URL изображения:', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200');
            if (!url) return;
            el = document.createElement('img');
            el.src = url;
            el.className = 'canvas-element element-img';
            break;
        case 'container':
            el = document.createElement('div');
            el.className = 'canvas-element element-container';
            el.style.width = '200px';
            el.style.height = '120px';
            break;
        case 'centerTextBox':
            el = document.createElement('div');
            el.className = 'canvas-element element-center-text-box';
            el.contentEditable = true;
            el.innerText = 'Текст по центру';
            el.style.width = '260px';
            el.style.height = '120px';
            break;
        case 'heading':
            el = document.createElement('h2');
            el.className = 'canvas-element element-heading';
            el.innerText = 'Заголовок';
            break;
        case 'paragraph':
            el = document.createElement('p');
            el.className = 'canvas-element element-paragraph';
            el.innerText = 'Текст параграфа.';
            break;
        case 'icon':
            el = document.createElement('span');
            el.className = 'canvas-element element-icon';
            el.innerText = '⭐';
            break;
        case 'list':
            el = document.createElement('div');
            el.className = 'canvas-element element-list';
            el.dataset.listStyle = 'disc';
            setListItemsToElement(el, ['Пункт 1', 'Пункт 2']);
            break;
    }
    if (!el && type === 'panel') {
        el = document.createElement('div');
        el.className = 'canvas-element element-panel';
        applyPanelPosition(el, 'top');
        applyPanelSizePreset(el, 'top');
        ensurePanelStructure(el);
        setPanelLogoText(el, 'LOGO');
        setPanelMenuLines(el, ['Главная', 'Услуги', 'Контакты']);
    }
    if (!el) return;
    el.style.left = defaults.left;
    el.style.top = defaults.top;
    initElement(el);
    canvas.appendChild(el);
    selectElement(el);
    saveCurrentPageElements();
}

function shouldStartCanvasPan(event) {
    const target = event.target;
    const isMiddleButton = event.button === 1;
    const isSpaceDrag = isSpacePanning && isPrimaryPointer(event);
    const isTouchEmptyArea = supportsPointerEvents
        && event.pointerType === 'touch'
        && target instanceof Element
        && !target.closest('.canvas-element, .resize-handle, input, textarea, select, button');

    return isMiddleButton || isSpaceDrag || isTouchEmptyArea;
}

function startCanvasPan(event) {
    if (!canvasScroll || !shouldStartCanvasPan(event)) return false;

    event.preventDefault();
    capturePointer(canvasScroll, event);
    isPanning = true;
    isDragging = false;
    isResizing = false;
    resizeState = null;
    panState = {
        startX: event.clientX,
        startY: event.clientY,
        pointerTarget: canvasScroll
    };
    canvasScroll.classList.add('is-panning');
    return true;
}

function finishPointerInteraction(event) {
    if (panState?.pointerTarget) releasePointer(panState.pointerTarget, event);
    if (resizeState?.pointerTarget) releasePointer(resizeState.pointerTarget, event);
    if (dragPointerTarget) releasePointer(dragPointerTarget, event);

    isPanning = false;
    isDragging = false;
    isResizing = false;
    resizeState = null;
    panState = null;
    dragPointerTarget = null;
    if (canvasScroll) {
        canvasScroll.classList.remove('is-panning');
    }
    if (rafId) cancelAnimationFrame(rafId);
    saveCurrentPageElements();
}

// === Drag & Drop ===
function setupDragEvents() {
    if (canvasScroll) {
        canvasScroll.addEventListener(POINTER_START_EVENT, (e) => {
            startCanvasPan(e);
        });

        canvasScroll.addEventListener('auxclick', (e) => {
            if (e.button === 1) {
                e.preventDefault();
            }
        });
    }

    window.addEventListener(POINTER_MOVE_EVENT, (e) => {
        if (isPanning && canvasScroll && panState) {
            e.preventDefault();
            const dx = e.clientX - panState.startX;
            const dy = e.clientY - panState.startY;
            canvasScroll.scrollLeft -= dx;
            canvasScroll.scrollTop -= dy;
            panState.startX = e.clientX;
            panState.startY = e.clientY;
            return;
        }

        if (isResizing && selectedElement && resizeState) {
            e.preventDefault();
            const scale = getCanvasScale();
            const dx = (e.clientX - resizeState.mouseX) / scale;
            const dy = (e.clientY - resizeState.mouseY) / scale;
            applyResizeByDelta(dx, dy);
            updateInspector();
            saveCurrentPageElements();
            return;
        }

        if (!isDragging || !selectedElement) return;
        e.preventDefault();
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            const canvasRect = canvas.getBoundingClientRect();
            const scale = getCanvasScale();
            const maxX = Math.max(0, canvas.clientWidth - selectedElement.offsetWidth);
            const maxY = Math.max(0, canvas.clientHeight - selectedElement.offsetHeight);
            let x = (e.clientX - canvasRect.left) / scale - offset.x;
            let y = (e.clientY - canvasRect.top) / scale - offset.y;
            x = Math.round(x / 5) * 5;
            y = Math.round(y / 5) * 5;
            x = Math.min(maxX, Math.max(0, x));
            y = Math.min(maxY, Math.max(0, y));
            selectedElement.style.left = `${x}px`;
            selectedElement.style.top = `${y}px`;
            updateInspector();
            saveCurrentPageElements();
        });
    });
    window.addEventListener(POINTER_END_EVENT, finishPointerInteraction);
    if (POINTER_CANCEL_EVENT !== POINTER_END_EVENT) {
        window.addEventListener(POINTER_CANCEL_EVENT, finishPointerInteraction);
    }
}

function initElement(el) {
    if (initializedElements.has(el)) return;
    initializedElements.add(el);

    el.addEventListener(POINTER_START_EVENT, (e) => {
        if (!isPrimaryPointer(e) || isPanning || isSpacePanning) return;
        e.stopPropagation();
        capturePointer(el, e);
        dragPointerTarget = el;
        selectElement(el);
        isDragging = true;
        const rect = el.getBoundingClientRect();
        const scale = getCanvasScale();
        offset.x = (e.clientX - rect.left) / scale;
        offset.y = (e.clientY - rect.top) / scale;
    });
    if (el.contentEditable === 'true') {
        el.addEventListener('keydown', (e) => {
            if (e.key !== 'Tab') return;
            e.preventDefault();
            insertTabIntoContentEditable(el);
            saveCurrentPageElements();
        });
        el.addEventListener('input', () => saveCurrentPageElements());
    }
    // отслеживаем изменения input
    if (el.tagName === 'INPUT') {
        el.addEventListener('input', () => saveCurrentPageElements());
    }

    // Масштабирование изображения колесом мыши
    if (el.tagName === 'IMG') {
        el.addEventListener('wheel', (e) => {
            if (e.shiftKey) return;
            e.preventDefault();
            e.stopPropagation();

            const currentWidth = parseInt(el.style.width, 10) || el.offsetWidth || 150;
            const direction = e.deltaY < 0 ? 1 : -1;
            const nextWidth = Math.min(1200, Math.max(40, currentWidth + direction * 12));

            el.style.width = `${nextWidth}px`;
            el.style.height = 'auto';
            if (selectedElement === el) updateInspector();
            saveCurrentPageElements();
        }, { passive: false });
    }
}

canvas.addEventListener('click', (e) => {
    if (e.target === canvas) {
        deselectElement();
    }
});

function selectElement(el) {
    document.querySelectorAll('.canvas-element').forEach(e => e.classList.remove('selected'));
    selectedElement = el;
    el.classList.add('selected');
    noSelection.classList.add('hidden');
    inspector.classList.remove('hidden');
    updateInspector();
    updateSelectionOverlay();
}

function deselectElement() {
    if (selectedElement) selectedElement.classList.remove('selected');
    selectedElement = null;
    noSelection.classList.remove('hidden');
    inspector.classList.add('hidden');
    updateSelectionOverlay();
}

function supportsPageLink(el) {
    return !!el && el.tagName !== 'INPUT';
}

function supportsTypography(el) {
    return !!el
        && el.tagName !== 'IMG'
        && !el.classList.contains('element-list')
        && !el.classList.contains('element-panel');
}

function supportsRadius(el) {
    if (!el) return false;
    if (el.classList.contains('element-text')) return false;
    if (el.classList.contains('element-heading')) return false;
    if (el.classList.contains('element-paragraph')) return false;
    if (el.classList.contains('element-icon')) return false;
    return true;
}

function isHeadingElement(el) {
    return !!el && /^H[1-6]$/.test(el.tagName);
}

function replaceElementTag(sourceEl, newTagName) {
    const replacement = document.createElement(newTagName);
    replacement.className = sourceEl.className;
    replacement.style.cssText = sourceEl.style.cssText;
    replacement.innerHTML = sourceEl.innerHTML;
    replacement.contentEditable = sourceEl.contentEditable;

    Object.keys(sourceEl.dataset).forEach((key) => {
        replacement.dataset[key] = sourceEl.dataset[key];
    });

    sourceEl.replaceWith(replacement);
    initElement(replacement);
    return replacement;
}

function renderLinkPageOptions() {
    if (!propLinkPage) return;
    const previousValue = propLinkPage.value;
    propLinkPage.innerHTML = '<option value="">Без перехода</option>';

    pages.forEach((page, idx) => {
        if (idx === currentPageIndex) return;
        const option = document.createElement('option');
        option.value = page.id;
        option.textContent = page.name;
        propLinkPage.appendChild(option);
    });

    if (Array.from(propLinkPage.options).some(option => option.value === previousValue)) {
        propLinkPage.value = previousValue;
    } else {
        propLinkPage.value = '';
    }
}

function updateInspector() {
    if (!selectedElement) return;
    propX.value = parseInt(selectedElement.style.left) || 0;
    propY.value = parseInt(selectedElement.style.top) || 0;
    if (propW) propW.value = Math.round(selectedElement.offsetWidth);
    if (propH) propH.value = Math.round(selectedElement.offsetHeight);
    const isImg = selectedElement.tagName === 'IMG';
    const isList = selectedElement.classList.contains('element-list');
    const isPanel = isPanelElement(selectedElement);
    const isHeading = isHeadingElement(selectedElement);
    const showTypography = supportsTypography(selectedElement);
    const showRadius = supportsRadius(selectedElement);
    document.getElementById('content-section').classList.toggle('hidden', isImg || isList || isPanel);
    if (typographySection) {
        typographySection.classList.toggle('hidden', !showTypography);
    }
    if (headingSection) {
        headingSection.classList.toggle('hidden', !isHeading);
    }
    if (listSection) {
        listSection.classList.toggle('hidden', !isList);
    }
    if (panelSection) {
        panelSection.classList.toggle('hidden', !isPanel);
    }
    if (radiusSection) {
        radiusSection.classList.toggle('hidden', !showRadius);
    }
    const showLinkSection = supportsPageLink(selectedElement);
    if (linkSection) {
        linkSection.classList.toggle('hidden', !showLinkSection);
    }

    if (!isImg && !isList && !isPanel) {
        if (selectedElement.tagName === 'INPUT') {
            propText.value = selectedElement.placeholder || '';
        } else {
            propText.value = selectedElement.innerText || '';
        }
    }
    if (showTypography && propFontSize) {
        const computedSize = parseFloat(window.getComputedStyle(selectedElement).fontSize || '16');
        propFontSize.value = Number.isFinite(computedSize) ? Math.round(computedSize) : 16;
    }
    if (showRadius && propRadius) {
        const computedRadius = parseFloat(window.getComputedStyle(selectedElement).borderRadius || '0');
        propRadius.value = Number.isFinite(computedRadius) ? Math.max(0, Math.round(computedRadius)) : 0;
    }
    if (isHeading && propHeadingLevel) {
        propHeadingLevel.value = selectedElement.tagName.toLowerCase();
    }

    if (isList && propList) {
        propList.value = getListItemsFromElement(selectedElement).join('\n');
    }
    if (isList && propListStyle) {
        propListStyle.value = getListStyleFromElement(selectedElement);
    }
    if (isPanel) {
        ensurePanelStructure(selectedElement);
        if (propPanelPosition) {
            propPanelPosition.value = selectedElement.dataset.panelPosition || 'top';
        }
        if (propPanelLogo) {
            propPanelLogo.value = getPanelLogoText(selectedElement);
        }
        if (propPanelMenu) {
            propPanelMenu.value = getPanelMenuLines(selectedElement).join('\n');
        }
    }

    if (showLinkSection && propLinkPage) {
        renderLinkPageOptions();
        const selectedTarget = selectedElement.dataset.pageLinkId || '';
        if (Array.from(propLinkPage.options).some(option => option.value === selectedTarget)) {
            propLinkPage.value = selectedTarget;
        } else {
            propLinkPage.value = '';
        }
    }

    updateSelectionOverlay();
}

// Обновление позиции из инспектора
[propX, propY].forEach(input => {
    input.addEventListener('input', () => {
        if (!selectedElement) return;
        selectedElement.style.left = propX.value + 'px';
        selectedElement.style.top = propY.value + 'px';
        updateSelectionOverlay();
        saveCurrentPageElements();
    });
});

[propW, propH].forEach(input => {
    if (!input) return;
    input.addEventListener('input', () => {
        if (!selectedElement) return;

        const width = Math.max(10, parseInt(propW.value, 10) || selectedElement.offsetWidth);
        const height = Math.max(10, parseInt(propH.value, 10) || selectedElement.offsetHeight);
        selectedElement.style.width = `${width}px`;
        selectedElement.style.height = `${height}px`;

        updateInspector();
        saveCurrentPageElements();
    });
});

if (propRadius) {
    propRadius.addEventListener('input', () => {
        if (!selectedElement || !supportsRadius(selectedElement)) return;
        const radius = Math.max(0, Math.min(300, parseInt(propRadius.value, 10) || 0));
        selectedElement.style.borderRadius = `${radius}px`;
        saveCurrentPageElements();
    });
}

propText.addEventListener('input', () => {
    if (!selectedElement) return;
    if (selectedElement.tagName === 'INPUT') {
        selectedElement.placeholder = propText.value;
    } else {
        selectedElement.innerText = propText.value;
    }
    saveCurrentPageElements();
});

if (propText) {
    propText.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        e.preventDefault();
        insertTabIntoField(propText);
        propText.dispatchEvent(new Event('input'));
    });
}

if (propFontSize) {
    propFontSize.addEventListener('input', () => {
        if (!selectedElement || !supportsTypography(selectedElement)) return;
        const size = Math.max(8, Math.min(200, parseInt(propFontSize.value, 10) || 16));
        selectedElement.style.fontSize = `${size}px`;
        saveCurrentPageElements();
    });
}

if (propHeadingLevel) {
    propHeadingLevel.addEventListener('change', () => {
        if (!selectedElement || !isHeadingElement(selectedElement)) return;
        const nextTag = propHeadingLevel.value.toLowerCase();
        if (!/^h[1-6]$/.test(nextTag) || selectedElement.tagName.toLowerCase() === nextTag) return;
        const replaced = replaceElementTag(selectedElement, nextTag);
        selectElement(replaced);
        saveCurrentPageElements();
    });
}

if (propList) {
    propList.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        e.preventDefault();
        updateListIndentInField(propList, !e.shiftKey);
        propList.dispatchEvent(new Event('input'));
    });

    propList.addEventListener('input', () => {
        if (!selectedElement || !selectedElement.classList.contains('element-list')) return;
        const items = (propList.value || '').split(/\r?\n/);
        setListItemsToElement(selectedElement, items);
        saveCurrentPageElements();
    });
}

if (propListStyle) {
    propListStyle.addEventListener('change', () => {
        if (!selectedElement || !selectedElement.classList.contains('element-list')) return;
        selectedElement.dataset.listStyle = propListStyle.value || 'disc';
        const lines = propList ? propList.value : '';
        setListItemsToElement(selectedElement, lines);
        updateInspector();
        saveCurrentPageElements();
    });
}

if (addListItemBtn) {
    addListItemBtn.addEventListener('click', () => {
        if (!selectedElement || !selectedElement.classList.contains('element-list') || !propList) return;
        const nextValue = propList.value.trim().length > 0 ? `${propList.value}\nНовый пункт` : 'Новый пункт';
        propList.value = nextValue;
        propList.dispatchEvent(new Event('input'));
        propList.focus();
        propList.selectionStart = propList.selectionEnd = propList.value.length;
    });
}

if (propLinkPage) {
    propLinkPage.addEventListener('change', () => {
        if (!selectedElement || !supportsPageLink(selectedElement)) return;
        const targetPageId = propLinkPage.value;
        if (targetPageId) {
            selectedElement.dataset.pageLinkId = targetPageId;
        } else {
            delete selectedElement.dataset.pageLinkId;
        }
        saveCurrentPageElements();
    });
}

if (propPanelPosition) {
    propPanelPosition.addEventListener('change', () => {
        if (!selectedElement || !isPanelElement(selectedElement)) return;
        const nextPosition = propPanelPosition.value || 'top';
        applyPanelPosition(selectedElement, nextPosition);
        applyPanelSizePreset(selectedElement, nextPosition);
        updateInspector();
        saveCurrentPageElements();
    });
}

if (propPanelLogo) {
    propPanelLogo.addEventListener('input', () => {
        if (!selectedElement || !isPanelElement(selectedElement)) return;
        setPanelLogoText(selectedElement, propPanelLogo.value);
        saveCurrentPageElements();
    });
}

if (propPanelMenu) {
    propPanelMenu.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        e.preventDefault();
        insertTabIntoField(propPanelMenu);
        propPanelMenu.dispatchEvent(new Event('input'));
    });

    propPanelMenu.addEventListener('input', () => {
        if (!selectedElement || !isPanelElement(selectedElement)) return;
        setPanelMenuLines(selectedElement, propPanelMenu.value);
        saveCurrentPageElements();
    });
}

function alignElement(type) {
    if (!selectedElement) return;
    const cw = canvas.clientWidth;
    const ew = selectedElement.offsetWidth;
    if (type === 'left') selectedElement.style.left = '20px';
    if (type === 'center') selectedElement.style.left = (cw / 2 - ew / 2) + 'px';
    if (type === 'right') selectedElement.style.left = (cw - ew - 20) + 'px';
    updateInspector();
    saveCurrentPageElements();
}

function deleteElement() {
    if (!selectedElement) return;
    selectedElement.remove();
    deselectElement();
    saveCurrentPageElements();
}

// Сохраняем элементы текущей страницы в массив pages
function saveCurrentPageElements() {
    pages[currentPageIndex].elements = Array.from(canvas.children);
    saveProjectToStorage();
}


