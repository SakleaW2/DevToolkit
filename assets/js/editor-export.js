function getExportPagesMeta() {
    const used = new Set();
    return pages.map((page, idx) => {
        const baseName = page.name
            .toLowerCase()
            .trim()
            .replace(/\s+/g, '_')
            .replace(/[^a-z0-9_-]/g, '') || `page_${idx + 1}`;
        let folderName = baseName;
        let suffix = 2;
        while (used.has(folderName)) {
            folderName = `${baseName}_${suffix}`;
            suffix += 1;
        }
        used.add(folderName);
        return { ...page, folderName };
    });
}

function buildExportElementHTML(sourceEl, pageFolderById) {
    const clone = sourceEl.cloneNode(true);
    const left = parseInt(sourceEl.style.left, 10) || 0;
    const top = parseInt(sourceEl.style.top, 10) || 0;

    clone.classList.remove('selected', 'canvas-element');
    clone.style.position = 'absolute';
    clone.style.left = `${left}px`;
    clone.style.top = `${top}px`;

    if (clone.tagName === 'INPUT') {
        clone.value = sourceEl.value || '';
        if (sourceEl.value) {
            clone.setAttribute('value', sourceEl.value);
        } else {
            clone.removeAttribute('value');
        }
    }

    const targetPageId = sourceEl.dataset.pageLinkId;
    const targetFolderName = pageFolderById.get(targetPageId);
    if (targetPageId && targetFolderName) {
        clone.setAttribute('data-link-href', `../${targetFolderName}/index.html`);
        if (clone.tagName !== 'INPUT') {
            clone.style.cursor = 'pointer';
        }
    }

    return clone.outerHTML;
}

function escapeHtmlText(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getExportPageCode(page) {
    if (typeof ensurePageCode === 'function') return ensurePageCode(page);
    if (!page.code) page.code = { html: '', css: '', js: '' };
    return page.code;
}

function getDefaultExportScript() {
    return `document.querySelectorAll('[data-link-href]').forEach((el) => {
    el.addEventListener('click', () => {
        const href = el.getAttribute('data-link-href');
        if (href) window.location.href = href;
    });
});`;
}

function isGeneratedCssSnapshot(page, css) {
    const value = String(css || '').trim();
    if (!value) return true;

    if (typeof getGeneratedCodeByLanguage === 'function') {
        const currentGenerated = String(getGeneratedCodeByLanguage(page, 'css') || '').trim();
        if (value === currentGenerated) return true;
    }

    const legacyGeneratedCss = /^\.canvas\s*\{[\s\S]*\.canvas\s*>\s*\*\s*\{\s*position:\s*absolute;\s*\}\s*$/;
    return legacyGeneratedCss.test(value);
}

function isGeneratedJsSnapshot(js) {
    const value = String(js || '').trim();
    return !value || value === getDefaultExportScript().trim();
}

async function exportProject() {
    saveCurrentPageElements();
    const zip = new JSZip();
    const exportPages = getExportPagesMeta();
    const pageFolderById = new Map(exportPages.map(page => [page.id, page.folderName]));

    for (let i = 0; i < exportPages.length; i++) {
        const page = exportPages[i];
        const folderName = page.folderName;
        const folder = zip.folder(folderName);

        const elementsHTML = page.elements.map(el => `    ${buildExportElementHTML(el, pageFolderById)}`).join('\n');
        const pageCode = getExportPageCode(page);
        const customCss = isGeneratedCssSnapshot(page, pageCode.css) ? '' : String(pageCode.css || '').trim();
        const customJs = isGeneratedJsSnapshot(pageCode.js) ? '' : String(pageCode.js || '').trim();

        const css = `
html, body { margin:0; padding:0; min-height:100%; }
body { background:#f1f5f9; font-family:sans-serif; min-height:100vh; min-height:100dvh; padding:24px; overflow:auto; }
.canvas-wrap { width:min(100%, ${canvasSettings.width}px); margin:0 auto; overflow:auto; border-radius:12px; }
.canvas { width:${canvasSettings.width}px; height:${canvasSettings.height}px; ${buildCanvasBackgroundCSS(page.background)} position:relative; box-shadow:0 20px 50px rgba(0,0,0,0.1); overflow:hidden; transform-origin:top left; }
.element-btn { padding:10px 20px; background:#6366f1; color:white; border:none; border-radius:6px; font-weight:500; position:absolute; }
.element-input { padding:10px; border:1px solid #94a3b8; border-radius:4px; width:150px; position:absolute; }
.element-text { min-width:100px; padding:5px; font-size:16px; color:#1e293b; position:absolute; }
.element-img { width:150px; height:auto; border-radius:4px; position:absolute; }
.element-container { min-width:150px; min-height:80px; background:#f1f5f9; border:1px dashed #94a3b8; border-radius:8px; position:absolute; }
.element-center-text-box { min-width:170px; min-height:80px; padding:10px; background:#eef2ff; border:1px solid #c7d2fe; border-radius:8px; color:#1e1b4b; font-weight:600; display:flex; align-items:center; justify-content:center; text-align:center; position:absolute; }
.element-heading { font-size:32px; font-weight:800; color:#0f172a; position:absolute; }
.element-paragraph { font-size:14px; color:#475569; max-width:200px; position:absolute; }
.element-icon { font-size:30px; position:absolute; }
.element-list { color:#1e293b; position:absolute; line-height:1.45; }
.element-list ul, .element-list ol { margin:0; padding-left:22px; }
.element-panel { position:absolute; display:flex; align-items:center; justify-content:space-between; gap:14px; padding:12px 14px; background:#ffffff; border:1px solid #cbd5e1; border-radius:10px; box-shadow:0 8px 18px rgba(15,23,42,0.08); color:#0f172a; }
.element-panel .panel-logo { font-weight:800; letter-spacing:0; white-space:nowrap; }
.element-panel .panel-menu { display:flex; flex-wrap:wrap; gap:10px; }
.element-panel .panel-menu span { padding:4px 8px; border-radius:6px; background:#eef2ff; color:#312e81; font-size:12px; line-height:1.2; white-space:nowrap; }
.element-panel.panel-pos-left, .element-panel.panel-pos-right { flex-direction:column; align-items:flex-start; justify-content:flex-start; }
.element-panel.panel-pos-left .panel-menu, .element-panel.panel-pos-right .panel-menu { flex-direction:column; width:100%; }
.element-list .list-decimal-tree, .element-list .list-decimal-tree ol { list-style:none; margin:0; padding-left:24px; counter-reset:item; }
.element-list .list-decimal-tree > li { display:block; }
.element-list .list-decimal-tree > li::before { content:counters(item,".") ". "; counter-increment:item; font-weight:600; color:#334155; }
@media (max-width: 768px) { body { padding:12px; } .canvas-wrap { width:100%; border-radius:8px; } }
${customCss ? `\n/* Custom CSS from StudioUI code panel */\n${customCss}\n` : ''}`;
        const js = customJs || getDefaultExportScript();
        const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtmlText(page.name)}</title><link rel="stylesheet" href="style.css"></head>
<body><main class="canvas-wrap"><div class="canvas">
${elementsHTML}
</div></main><script src="script.js"></script></body></html>`;

        folder.file("index.html", html);
        folder.file("style.css", css);
        folder.file("script.js", js);
    }

    const content = await zip.generateAsync({ type: "blob" });
    saveAs(content, "studio_ui_project.zip");
}
