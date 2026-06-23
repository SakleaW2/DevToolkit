const imageFileInput = document.getElementById('image-file');
const imageFormatSelect = document.getElementById('image-format');
const imageQualityInput = document.getElementById('image-quality');
const imageConvertBtn = document.getElementById('image-convert');
const imageDownloadLink = document.getElementById('image-download');
const imagePreview = document.getElementById('image-preview');
const imageStatus = document.getElementById('image-status');

const textFromFormat = document.getElementById('text-from-format');
const textToFormat = document.getElementById('text-to-format');
const textInput = document.getElementById('text-input');
const textOutput = document.getElementById('text-output');
const textConvertBtn = document.getElementById('text-convert');
const textDownloadBtn = document.getElementById('text-download');
const textStatus = document.getElementById('text-status');
const base64FileInput = document.getElementById('base64-file');
const base64EncodeBtn = document.getElementById('base64-encode');
const base64DecodeBtn = document.getElementById('base64-decode');
const base64Text = document.getElementById('base64-text');
const base64Filename = document.getElementById('base64-filename');
const base64DownloadBtn = document.getElementById('base64-download');
const base64Status = document.getElementById('base64-status');

let imageDownloadUrl = '';

if (imageConvertBtn) {
    imageConvertBtn.addEventListener('click', convertImage);
}
if (textConvertBtn) {
    textConvertBtn.addEventListener('click', convertText);
}
if (textDownloadBtn) {
    textDownloadBtn.addEventListener('click', downloadTextResult);
}
if (base64EncodeBtn) {
    base64EncodeBtn.addEventListener('click', encodeFileToBase64);
}
if (base64DecodeBtn) {
    base64DecodeBtn.addEventListener('click', decodeBase64Preview);
}
if (base64DownloadBtn) {
    base64DownloadBtn.addEventListener('click', downloadBase64AsFile);
}

function setImageStatus(message, isError = false) {
    if (!imageStatus) return;
    imageStatus.textContent = message;
    imageStatus.classList.toggle('is-error', isError);
}

function resetImageDownload() {
    if (imageDownloadUrl) {
        URL.revokeObjectURL(imageDownloadUrl);
        imageDownloadUrl = '';
    }
    if (imageDownloadLink) {
        imageDownloadLink.href = '#';
        imageDownloadLink.classList.add('disabled');
        imageDownloadLink.removeAttribute('download');
    }
}

function convertImage() {
    const file = imageFileInput?.files?.[0];
    if (!file) {
        setImageStatus('Сначала выберите изображение.', true);
        return;
    }

    const targetMime = imageFormatSelect?.value || 'image/png';
    const quality = Math.max(0.1, Math.min(1, (Number(imageQualityInput?.value) || 90) / 100));

    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                setImageStatus('Не удалось получить контекст canvas.', true);
                return;
            }
            ctx.drawImage(img, 0, 0);

            canvas.toBlob((blob) => {
                if (!blob) {
                    setImageStatus('Ошибка конвертации изображения.', true);
                    return;
                }

                resetImageDownload();
                imageDownloadUrl = URL.createObjectURL(blob);
                const ext = targetMime === 'image/jpeg' ? 'jpg' : targetMime === 'image/webp' ? 'webp' : 'png';
                if (imageDownloadLink) {
                    imageDownloadLink.href = imageDownloadUrl;
                    imageDownloadLink.download = `converted.${ext}`;
                    imageDownloadLink.classList.remove('disabled');
                }
                if (imagePreview) {
                    imagePreview.src = imageDownloadUrl;
                    imagePreview.classList.remove('hidden');
                }
                setImageStatus(`Готово: ${canvas.width}x${canvas.height}, формат ${ext.toUpperCase()}.`);
            }, targetMime, quality);
        };
        img.onerror = () => setImageStatus('Файл не похож на корректное изображение.', true);
        img.src = String(reader.result || '');
    };
    reader.onerror = () => setImageStatus('Ошибка чтения файла.', true);
    reader.readAsDataURL(file);
}

function setTextStatus(message, isError = false) {
    if (!textStatus) return;
    textStatus.textContent = message;
    textStatus.classList.toggle('is-error', isError);
}

function detectTextFormat(content) {
    const trimmed = content.trim();
    if (!trimmed) return 'txt';
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
        return 'json';
    }
    if (trimmed.includes(',') && trimmed.split('\n').length >= 2) {
        return 'csv';
    }
    if (/^\s*[-*#]/m.test(trimmed)) {
        return 'md';
    }
    return 'txt';
}

function parseCsvLine(line) {
    const result = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                cell += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
            continue;
        }
        if (ch === ',' && !inQuotes) {
            result.push(cell);
            cell = '';
            continue;
        }
        cell += ch;
    }
    result.push(cell);
    return result;
}

function toCsvCell(value) {
    const stringValue = String(value ?? '');
    if (/[,"\n]/.test(stringValue)) {
        return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
}

function convertText() {
    const raw = textInput?.value || '';
    if (!raw.trim()) {
        setTextStatus('Введите текст для конвертации.', true);
        if (textOutput) textOutput.value = '';
        return;
    }

    const inputFormat = (textFromFormat?.value === 'auto' ? detectTextFormat(raw) : textFromFormat?.value) || 'txt';
    const outputFormat = textToFormat?.value || 'txt';

    try {
        let model;

        if (inputFormat === 'json') {
            model = JSON.parse(raw);
        } else if (inputFormat === 'csv') {
            const rows = raw.split(/\r?\n/).filter(Boolean).map(parseCsvLine);
            const headers = rows[0] || [];
            model = rows.slice(1).map((row) => {
                const obj = {};
                headers.forEach((header, index) => {
                    obj[header || `col_${index + 1}`] = row[index] ?? '';
                });
                return obj;
            });
        } else if (inputFormat === 'md') {
            model = raw.split(/\r?\n/).map((line) => line.replace(/^\s{0,3}(#{1,6}|\*|-)\s*/, ''));
        } else {
            model = raw.split(/\r?\n/);
        }

        let result = '';
        if (outputFormat === 'json') {
            result = JSON.stringify(model, null, 2);
        } else if (outputFormat === 'csv') {
            const objects = Array.isArray(model) ? model : [model];
            const normalized = objects.map((item) => (typeof item === 'object' && item !== null ? item : { value: item }));
            const headers = Array.from(normalized.reduce((set, item) => {
                Object.keys(item).forEach((key) => set.add(key));
                return set;
            }, new Set()));
            const lines = [headers.join(',')];
            normalized.forEach((rowObj) => {
                lines.push(headers.map((header) => toCsvCell(rowObj[header])).join(','));
            });
            result = lines.join('\n');
        } else if (outputFormat === 'md') {
            const lines = Array.isArray(model) ? model : [model];
            result = lines.map((line) => `- ${String(line ?? '')}`).join('\n');
        } else {
            if (Array.isArray(model)) {
                if (model.length && typeof model[0] === 'object' && model[0] !== null) {
                    result = model.map((item) => Object.values(item).join(' | ')).join('\n');
                } else {
                    result = model.map((item) => String(item ?? '')).join('\n');
                }
            } else if (typeof model === 'object' && model !== null) {
                result = Object.entries(model).map(([k, v]) => `${k}: ${v}`).join('\n');
            } else {
                result = String(model ?? '');
            }
        }

        if (textOutput) textOutput.value = result;
        setTextStatus(`Готово: ${inputFormat.toUpperCase()} -> ${outputFormat.toUpperCase()}.`);
    } catch (error) {
        if (textOutput) textOutput.value = '';
        setTextStatus('Ошибка формата данных. Проверьте входной текст.', true);
    }
}

function downloadTextResult() {
    const value = textOutput?.value || '';
    if (!value.trim()) {
        setTextStatus('Сначала сделайте конвертацию.', true);
        return;
    }

    const ext = textToFormat?.value || 'txt';
    const blob = new Blob([value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `converted.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function setBase64Status(message, isError = false) {
    if (!base64Status) return;
    base64Status.textContent = message;
    base64Status.classList.toggle('is-error', isError);
}

function encodeFileToBase64() {
    const file = base64FileInput?.files?.[0];
    if (!file) {
        setBase64Status('Сначала выберите файл.', true);
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIndex = dataUrl.indexOf(',');
        const rawBase64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
        if (base64Text) base64Text.value = rawBase64;
        if (base64Filename && !base64Filename.value.trim()) base64Filename.value = `decoded.${(file.name.split('.').pop() || 'bin')}`;
        setBase64Status(`Готово: ${file.name} -> Base64.`);
    };
    reader.onerror = () => setBase64Status('Ошибка чтения файла.', true);
    reader.readAsDataURL(file);
}

function decodeBase64Preview() {
    const value = (base64Text?.value || '').trim();
    if (!value) {
        setBase64Status('Вставьте Base64 строку.', true);
        return;
    }
    try {
        atob(value);
        setBase64Status('Base64 корректный. Можно скачать файл.');
    } catch (error) {
        setBase64Status('Некорректный Base64.', true);
    }
}

function downloadBase64AsFile() {
    const value = (base64Text?.value || '').trim();
    if (!value) {
        setBase64Status('Нет данных для сохранения.', true);
        return;
    }
    try {
        const binary = atob(value);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'application/octet-stream' });
        const name = (base64Filename?.value || '').trim() || 'decoded.bin';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setBase64Status(`Файл ${name} сохранен.`);
    } catch (error) {
        setBase64Status('Ошибка декодирования Base64.', true);
    }
}
