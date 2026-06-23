function generatePageId() {
    pageCounter += 1;
    return `page_${pageCounter}`;
}

function createDefaultBackground() {
    return { color: '#ffffff', image: '' };
}

function ensurePageBackground(page) {
    if (!page.background) page.background = createDefaultBackground();
    if (!page.background.color) page.background.color = '#ffffff';
    if (!page.background.image) page.background.image = '';
    return page.background;
}

function escapeCssUrl(url) {
    return String(url || '').replace(/["\\]/g, '\\$&');
}

function buildCanvasBackgroundCSS(background) {
    const bg = background || createDefaultBackground();
    const color = bg.color || '#ffffff';
    const image = (bg.image || '').trim();
    if (image) {
        return `background-color:${color}; background-image:url("${escapeCssUrl(image)}"); background-size:cover; background-position:center; background-repeat:no-repeat;`;
    }
    return `background-color:${color}; background-image:none;`;
}

function applyCanvasBackground(background) {
    if (!canvas) return;
    const bg = background || createDefaultBackground();
    const image = (bg.image || '').trim();

    canvas.style.backgroundColor = bg.color || '#ffffff';
    if (image) {
        canvas.style.backgroundImage = `url("${escapeCssUrl(image)}")`;
        canvas.style.backgroundSize = 'cover';
        canvas.style.backgroundPosition = 'center';
        canvas.style.backgroundRepeat = 'no-repeat';
    } else {
        canvas.style.backgroundImage = 'none';
        canvas.style.backgroundSize = 'auto';
        canvas.style.backgroundPosition = '0 0';
        canvas.style.backgroundRepeat = 'no-repeat';
    }
}

function syncBackgroundControls(background) {
    const bg = background || createDefaultBackground();
    if (canvasBgColorInput) canvasBgColorInput.value = bg.color || '#ffffff';
    if (canvasBgImageInput) canvasBgImageInput.value = bg.image || '';
}

function updateCurrentPageBackgroundFromControls() {
    const page = pages[currentPageIndex];
    if (!page) return;
    const background = ensurePageBackground(page);
    if (canvasBgColorInput) background.color = canvasBgColorInput.value || '#ffffff';
    if (canvasBgImageInput) background.image = (canvasBgImageInput.value || '').trim();
    applyCanvasBackground(background);
    if (typeof saveProjectToStorage === 'function') saveProjectToStorage();
}

function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    if (Number.isNaN(number)) return fallback;
    return Math.min(max, Math.max(min, number));
}

function getCanvasScale() {
    return canvasSettings.zoom / 100;
}

function centerCanvasViewport(options = {}) {
    if (!canvasScroll) return;
    const { vertical = 'top' } = options;
    requestAnimationFrame(() => {
        const maxLeft = Math.max(0, canvasScroll.scrollWidth - canvasScroll.clientWidth);
        const maxTop = Math.max(0, canvasScroll.scrollHeight - canvasScroll.clientHeight);
        canvasScroll.scrollLeft = Math.round(maxLeft / 2);
        canvasScroll.scrollTop = vertical === 'center' ? Math.round(maxTop / 2) : 0;
    });
}

function insertTabIntoField(field) {
    const start = field.selectionStart || 0;
    const end = field.selectionEnd || 0;
    const value = field.value || '';
    field.value = `${value.slice(0, start)}    ${value.slice(end)}`;
    field.selectionStart = field.selectionEnd = start + 4;
}

function updateListIndentInField(field, increase) {
    const value = field.value || '';
    const start = field.selectionStart || 0;
    const end = field.selectionEnd || 0;
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndRaw = value.indexOf('\n', end);
    const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
    const block = value.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const updated = lines.map((line) => {
        if (increase) return `    ${line}`;
        if (line.startsWith('    ')) return line.slice(4);
        if (line.startsWith('\t')) return line.slice(1);
        return line.replace(/^ {1,3}/, '');
    });
    const nextBlock = updated.join('\n');
    field.value = `${value.slice(0, lineStart)}${nextBlock}${value.slice(lineEnd)}`;

    if (increase) {
        field.selectionStart = start + 4;
        field.selectionEnd = end + 4;
    } else {
        const removed = block.length - nextBlock.length;
        field.selectionStart = Math.max(lineStart, start - removed);
        field.selectionEnd = Math.max(field.selectionStart, end - removed);
    }
}

function insertTabIntoContentEditable(el) {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const tabNode = document.createTextNode('    ');
    range.insertNode(tabNode);
    range.setStartAfter(tabNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
}

function getListStyleFromElement(el) {
    return el.dataset.listStyle || 'disc';
}

function applyListStyleToList(list, style) {
    list.classList.remove('list-decimal-tree');
    list.style.listStyleType = '';

    if (style === 'decimal-tree') {
        list.classList.add('list-decimal-tree');
        return;
    }

    list.style.listStyleType = style;
}

function createListNodeByStyle(style) {
    const ordered = style === 'decimal-tree' || style === 'decimal' || style === 'upper-roman' || style === 'lower-roman';
    const list = document.createElement(ordered ? 'ol' : 'ul');
    applyListStyleToList(list, style);
    return list;
}

function parseListLines(text) {
    const lines = (text || '').split(/\r?\n/);
    const items = [];
    lines.forEach((rawLine) => {
        if (!rawLine.trim()) return;
        const indentToken = (rawLine.match(/^[\t ]*/) || [''])[0];
        const indentSize = indentToken.split('').reduce((sum, ch) => sum + (ch === '\t' ? 4 : 1), 0);
        const level = Math.max(0, Math.floor(indentSize / 4));
        items.push({ level, text: rawLine.trim() });
    });
    if (items.length === 0) {
        items.push({ level: 0, text: 'Пункт' });
    }
    return items;
}

function buildNestedList(items, style) {
    const root = createListNodeByStyle(style);
    const listStack = [root];
    const liStack = [];
    let prevLevel = 0;

    items.forEach((item, index) => {
        let level = Math.max(0, item.level);
        if (index === 0) level = 0;
        if (level > prevLevel + 1) level = prevLevel + 1;

        while (listStack.length - 1 > level) {
            listStack.pop();
            liStack.pop();
        }

        while (listStack.length - 1 < level) {
            const parentLi = liStack[liStack.length - 1];
            if (!parentLi) break;
            const nested = createListNodeByStyle(style);
            parentLi.appendChild(nested);
            listStack.push(nested);
        }

        const li = document.createElement('li');
        li.textContent = item.text || 'Пункт';
        listStack[listStack.length - 1].appendChild(li);
        liStack[listStack.length - 1] = li;
        prevLevel = level;
    });

    return root;
}

function readListItemText(li) {
    let text = '';
    li.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            text += node.textContent || '';
        }
    });
    return text.trim();
}

function collectListLines(list, level, out) {
    Array.from(list.children).forEach((child) => {
        if (child.tagName !== 'LI') return;
        const text = readListItemText(child);
        if (text) out.push(`${'    '.repeat(level)}${text}`);
        const nested = Array.from(child.children).find((node) => node.tagName === 'UL' || node.tagName === 'OL');
        if (nested) {
            collectListLines(nested, level + 1, out);
        }
    });
}

function getListItemsFromElement(el) {
    const root = Array.from(el.children).find((node) => node.tagName === 'UL' || node.tagName === 'OL');
    if (!root) return [];
    const lines = [];
    collectListLines(root, 0, lines);
    return lines;
}

function setListItemsToElement(el, items) {
    const style = getListStyleFromElement(el);
    const parsedItems = parseListLines(Array.isArray(items) ? items.join('\n') : String(items || ''));
    const listNode = buildNestedList(parsedItems, style);
    el.innerHTML = '';
    el.appendChild(listNode);
}

function isPanelElement(el) {
    return !!el && el.classList.contains('element-panel');
}

function ensurePanelStructure(el) {
    if (!isPanelElement(el)) return;

    let logo = el.querySelector('.panel-logo');
    if (!logo) {
        logo = document.createElement('div');
        logo.className = 'panel-logo';
        logo.textContent = 'LOGO';
        el.prepend(logo);
    }

    let menu = el.querySelector('.panel-menu');
    if (!menu) {
        menu = document.createElement('div');
        menu.className = 'panel-menu';
        el.appendChild(menu);
    }

    if (!menu.children.length) {
        ['Главная', 'О нас', 'Контакты'].forEach((item) => {
            const node = document.createElement('span');
            node.textContent = item;
            menu.appendChild(node);
        });
    }
}

function applyPanelPosition(el, position) {
    if (!isPanelElement(el)) return;
    const safePosition = ['top', 'left', 'right', 'bottom'].includes(position) ? position : 'top';
    el.dataset.panelPosition = safePosition;
    el.classList.remove('panel-pos-top', 'panel-pos-left', 'panel-pos-right', 'panel-pos-bottom');
    el.classList.add(`panel-pos-${safePosition}`);
}

function applyPanelSizePreset(el, position) {
    if (!isPanelElement(el)) return;
    if (position === 'left' || position === 'right') {
        el.style.width = '220px';
        el.style.height = '380px';
        return;
    }
    el.style.width = '640px';
    el.style.height = '68px';
}

function getPanelLogoText(el) {
    ensurePanelStructure(el);
    const logo = el.querySelector('.panel-logo');
    return logo ? (logo.textContent || '').trim() : '';
}

function setPanelLogoText(el, value) {
    ensurePanelStructure(el);
    const logo = el.querySelector('.panel-logo');
    if (!logo) return;
    logo.textContent = (value || '').trim() || 'LOGO';
}

function getPanelMenuLines(el) {
    ensurePanelStructure(el);
    const menu = el.querySelector('.panel-menu');
    if (!menu) return [];
    return Array.from(menu.children)
        .map((item) => (item.textContent || '').trim())
        .filter(Boolean);
}

function setPanelMenuLines(el, lines) {
    ensurePanelStructure(el);
    const menu = el.querySelector('.panel-menu');
    if (!menu) return;

    const parsed = (Array.isArray(lines) ? lines : String(lines || '').split(/\r?\n/))
        .map((line) => String(line).trim())
        .filter(Boolean);
    const finalItems = parsed.length ? parsed : ['Главная', 'О нас', 'Контакты'];

    menu.innerHTML = '';
    finalItems.forEach((item) => {
        const node = document.createElement('span');
        node.textContent = item;
        menu.appendChild(node);
    });
}
