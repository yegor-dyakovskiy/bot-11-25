const OUTPUT_WIDTH = 1080;
const POST_HEIGHT = 1080;
const PORTRAIT_HEIGHT = 1350;
const STORY_HEIGHT = 1920;
const MAX_FILE_SIZE = 20 * 1024 * 1024;

const elements = {
  date: document.querySelector('#dateText'), title: document.querySelector('#titleText'),
  dateCount: document.querySelector('#dateCount'), titleCount: document.querySelector('#titleCount'),
  input: document.querySelector('#photoInput'), zone: document.querySelector('#uploadZone'),
  uploadTitle: document.querySelector('#uploadTitle'), uploadHint: document.querySelector('#uploadHint'),
  canvas: document.querySelector('#previewCanvas'), empty: document.querySelector('#previewEmpty'),
  frame: document.querySelector('#previewFrame'), badge: document.querySelector('#previewBadge'),
  previewColumn: document.querySelector('.preview-column'),
  download: document.querySelector('#downloadButton'), status: document.querySelector('#status'),
  resetCrop: document.querySelector('#resetCrop'),
};
const previewContext = elements.canvas.getContext('2d');
const outputCanvas = document.createElement('canvas');
const outputContext = outputCanvas.getContext('2d', { alpha: false });
let format = 'post';
let sourceImage = null;
let sourceUrl = null;
let loadVersion = 0;
const cropFocus = { x: .5, y: .5 };
let dragPoint = null;
const DRAFT_KEY = 'gorny-photo-draft-v1';
const DRAFT_DB = 'gorny-photo-drafts';
const DRAFT_STORE = 'assets';

function openDraftDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DRAFT_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(DRAFT_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storeDraftPhoto(file) {
  const db = await openDraftDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(DRAFT_STORE, 'readwrite');
    tx.objectStore(DRAFT_STORE).put({ file, name: file.name, type: file.type }, 'current');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
}

async function readDraftPhoto() {
  const db = await openDraftDb();
  const result = await new Promise((resolve, reject) => {
    const request = db.transaction(DRAFT_STORE, 'readonly').objectStore(DRAFT_STORE).get('current');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}

let persistTimer;
function persistDraft() {
  const state = {
    date: elements.date.value,
    title: elements.title.value,
    format,
    cropX: cropFocus.x,
    cropY: cropFocus.y,
  };
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); } catch { /* storage can be unavailable in private browsing */ }
}
function queueDraftSave() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persistDraft, 150);
}

function restoreDraftFields() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (!saved) return;
    elements.date.value = typeof saved.date === 'string' ? saved.date : '';
    elements.title.value = typeof saved.title === 'string' ? saved.title : '';
    format = ['post', 'portrait', 'story-down', 'story-up'].includes(saved.format) ? saved.format : 'post';
    cropFocus.x = Number.isFinite(saved.cropX) ? Math.max(0, Math.min(1, saved.cropX)) : .5;
    cropFocus.y = Number.isFinite(saved.cropY) ? Math.max(0, Math.min(1, saved.cropY)) : .5;
    for (const button of document.querySelectorAll('.format-option')) {
      const selected = button.dataset.format === format;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    for (const [input, counter] of [[elements.date, elements.dateCount], [elements.title, elements.titleCount]]) {
      counter.textContent = `${input.value.length} / 30`;
    }
  } catch { /* ignore an invalid or inaccessible saved draft */ }
}

function announce(message, isError = false) {
  elements.status.textContent = message;
  elements.status.style.color = isError ? '#a23d37' : '';
}

function resizeCanvas() {
  const story = format === 'story-up' || format === 'story-down';
  elements.frame.classList.toggle('story', story);
  elements.frame.classList.toggle('feed-portrait', format === 'portrait');
  if (!sourceImage) {
    elements.frame.style.width = '';
    elements.frame.style.height = '';
  }
  elements.badge.textContent = format === 'post' ? '1080 × 1080' : format === 'portrait' ? '1080 × 1350' : '1080 × 1920';
}

function drawWrappedLine(context, text, x, y, maxWidth, lineHeight, align = 'left') {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  context.textAlign = align;
  const fittedLines = lines.slice(0, 2);
  fittedLines.forEach((part, index) => context.fillText(part, x, y + index * lineHeight, maxWidth));
  return fittedLines.length;
}

function paint() {
  if (!sourceImage) return;
  const width = OUTPUT_WIDTH;
  const height = format === 'post' ? POST_HEIGHT : format === 'portrait' ? PORTRAIT_HEIGHT : STORY_HEIGHT;
  const scale = Math.max(width / sourceImage.width, height / sourceImage.height);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  const cropX = (sourceImage.width - cropWidth) * cropFocus.x;
  const cropY = (sourceImage.height - cropHeight) * cropFocus.y;
  if (outputCanvas.width !== width) outputCanvas.width = width;
  if (outputCanvas.height !== height) outputCanvas.height = height;
  outputContext.clearRect(0, 0, width, height);
  outputContext.drawImage(sourceImage, cropX, cropY, cropWidth, cropHeight, 0, 0, width, height);

  const isPost = format === 'post' || format === 'portrait';
  const gradientHeight = isPost ? height * .28 : height * .14;
  const isTop = format === 'story-up';
  const gradient = outputContext.createLinearGradient(isPost ? 0 : width, isPost ? height * .72 : 0, isPost ? 0 : width * .4, isPost ? height : 0);
  gradient.addColorStop(0, 'rgba(25,91,108,0)');
  gradient.addColorStop(1, 'rgba(25,91,108,1)');
  const storyInset = height * .13;
  const gradientY = isPost ? height - gradientHeight : isTop ? storyInset : height - gradientHeight - storyInset;
  outputContext.fillStyle = gradient;
  outputContext.fillRect(0, gradientY, width, gradientHeight);

  const date = elements.date.value.trim().slice(0, 100).toLocaleUpperCase('ru');
  const title = elements.title.value.trim().slice(0, 100).toLocaleUpperCase('ru');
  const size = isPost ? 65 : 60;
  const left = isPost ? width / 2 : 50;
  const align = isPost ? 'center' : 'left';
  const y = isPost ? height - 150 : gradientY + gradientHeight * .4;
  const secondLineY = isPost ? y + 110 : y + gradientHeight * .32;
  outputContext.font = `${size}px CenturyGothic, sans-serif`;
  outputContext.fillStyle = '#fff';
  outputContext.textBaseline = 'alphabetic';
  outputContext.shadowColor = 'rgba(0,0,0,.12)';
  outputContext.shadowBlur = 2;
  drawWrappedLine(outputContext, date, left, y, isPost ? width - 80 : width - 100, size * 1.1, align);
  drawWrappedLine(outputContext, title, left, secondLineY, isPost ? width - 80 : width - 100, size * 1.1, align);
  outputContext.shadowBlur = 0;

  const maxPreviewWidth = Math.max(1, elements.previewColumn.clientWidth);
  const maxPreviewHeight = Math.max(1, Math.min(620, window.innerHeight * .65));
  const previewScale = Math.min(1, maxPreviewWidth / sourceImage.width, maxPreviewHeight / sourceImage.height);
  const previewWidth = Math.max(1, Math.round(sourceImage.width * previewScale));
  const previewHeight = Math.max(1, Math.round(sourceImage.height * previewScale));
  if (elements.canvas.width !== previewWidth) elements.canvas.width = previewWidth;
  if (elements.canvas.height !== previewHeight) elements.canvas.height = previewHeight;
  elements.frame.style.width = `${previewWidth}px`;
  elements.frame.style.height = `${previewHeight}px`;
  elements.frame.classList.add('has-image');
  previewContext.clearRect(0, 0, previewWidth, previewHeight);
  previewContext.drawImage(sourceImage, 0, 0, previewWidth, previewHeight);

  const maskX = cropX / sourceImage.width * previewWidth;
  const maskY = cropY / sourceImage.height * previewHeight;
  const maskWidth = cropWidth / sourceImage.width * previewWidth;
  const maskHeight = cropHeight / sourceImage.height * previewHeight;
  previewContext.fillStyle = 'rgba(13,25,25,.48)';
  previewContext.fillRect(0, 0, previewWidth, maskY);
  previewContext.fillRect(0, maskY + maskHeight, previewWidth, previewHeight - maskY - maskHeight);
  previewContext.fillRect(0, maskY, maskX, maskHeight);
  previewContext.fillRect(maskX + maskWidth, maskY, previewWidth - maskX - maskWidth, maskHeight);
  previewContext.drawImage(outputCanvas, maskX, maskY, maskWidth, maskHeight);
  previewContext.strokeStyle = 'rgba(255,255,255,.95)';
  previewContext.lineWidth = Math.max(2, previewWidth / 450);
  previewContext.strokeRect(maskX, maskY, maskWidth, maskHeight);
  previewContext.strokeStyle = 'rgba(255,255,255,.5)';
  previewContext.lineWidth = Math.max(1, previewWidth / 900);
  previewContext.beginPath();
  previewContext.moveTo(maskX + maskWidth / 3, maskY);
  previewContext.lineTo(maskX + maskWidth / 3, maskY + maskHeight);
  previewContext.moveTo(maskX + maskWidth * 2 / 3, maskY);
  previewContext.lineTo(maskX + maskWidth * 2 / 3, maskY + maskHeight);
  previewContext.moveTo(maskX, maskY + maskHeight / 3);
  previewContext.lineTo(maskX + maskWidth, maskY + maskHeight / 3);
  previewContext.moveTo(maskX, maskY + maskHeight * 2 / 3);
  previewContext.lineTo(maskX + maskWidth, maskY + maskHeight * 2 / 3);
  previewContext.stroke();
  elements.empty.hidden = true;
  elements.canvas.hidden = false;
  elements.download.disabled = false;
}

async function loadImage(file) {
  if (file.size > MAX_FILE_SIZE) throw new Error('Файл больше 20 МБ. Выбери фотографию меньшего размера.');
  let imageFile = file;
  const looksHeic = /\.hei[cf]$/i.test(file.name) || /heic|heif/i.test(file.type);
  if (looksHeic) {
    try {
      const bitmap = await createImageBitmap(file);
      return bitmap;
    } catch {
      announce('Подготавливаю HEIC…');
      try {
        const { default: heic2any } = await import('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');
        const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: .92 });
        imageFile = Array.isArray(converted) ? converted[0] : converted;
      } catch {
        throw new Error('Этот браузер не открыл HEIC. Открой страницу с интернетом или выбери JPG/PNG.');
      }
    }
  }
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(imageFile, { imageOrientation: 'from-image' }); } catch { /* use image element */ }
  }
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = URL.createObjectURL(imageFile);
  const image = new Image();
  image.src = sourceUrl;
  await image.decode();
  return image;
}

elements.input.addEventListener('change', async () => {
  const file = elements.input.files?.[0];
  if (!file) return;
  const version = ++loadVersion;
  elements.download.disabled = true;
  announce('Загружаю фотографию…');
  try {
    const image = await loadImage(file);
    if (version !== loadVersion) { image.close?.(); return; }
    sourceImage?.close?.();
    sourceImage = image;
    cropFocus.x = .5;
    cropFocus.y = .5;
    elements.uploadTitle.textContent = file.name;
    elements.uploadHint.textContent = 'Нажми, чтобы выбрать другое фото';
    paint();
    try { await storeDraftPhoto(file); } catch { announce('Фото открыто. Браузер не смог сохранить его для следующего визита.', true); }
    persistDraft();
    elements.resetCrop.disabled = false;
    announce('Готово. Можно скачать изображение.');
  } catch (error) {
    sourceImage = null;
    elements.resetCrop.disabled = true;
    elements.frame.classList.remove('has-image');
    elements.frame.style.width = '';
    elements.frame.style.height = '';
    elements.canvas.hidden = true;
    elements.empty.hidden = false;
    announce(error.message || 'Не удалось открыть фотографию.', true);
  }
});

document.querySelectorAll('.format-option').forEach(button => button.addEventListener('click', () => {
  format = button.dataset.format;
  document.querySelectorAll('.format-option').forEach(option => {
    const selected = option === button;
    option.classList.toggle('selected', selected);
    option.setAttribute('aria-pressed', String(selected));
  });
  resizeCanvas();
  paint();
  persistDraft();
}));

for (const [input, counter] of [[elements.date, elements.dateCount], [elements.title, elements.titleCount]]) {
  input.addEventListener('input', () => {
    counter.textContent = `${input.value.length} / 30`;
    paint();
    queueDraftSave();
  });
}
elements.canvas.addEventListener('pointerdown', event => {
  if (!sourceImage) return;
  dragPoint = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  elements.canvas.setPointerCapture(event.pointerId);
});
elements.canvas.addEventListener('pointermove', event => {
  if (!dragPoint || dragPoint.pointerId !== event.pointerId || !sourceImage) return;
  const width = OUTPUT_WIDTH;
  const height = format === 'post' ? POST_HEIGHT : format === 'portrait' ? PORTRAIT_HEIGHT : STORY_HEIGHT;
  const scale = Math.max(width / sourceImage.width, height / sourceImage.height);
  const extraX = sourceImage.width - width / scale;
  const extraY = sourceImage.height - height / scale;
  const bounds = elements.canvas.getBoundingClientRect();
  if (extraX > 0) cropFocus.x = Math.max(0, Math.min(1, cropFocus.x - (event.clientX - dragPoint.x) * sourceImage.width / bounds.width / extraX));
  if (extraY > 0) cropFocus.y = Math.max(0, Math.min(1, cropFocus.y - (event.clientY - dragPoint.y) * sourceImage.height / bounds.height / extraY));
  dragPoint.x = event.clientX;
  dragPoint.y = event.clientY;
  paint();
  queueDraftSave();
});
function stopDragging(event) {
  if (dragPoint?.pointerId === event.pointerId) dragPoint = null;
}
elements.canvas.addEventListener('pointerup', stopDragging);
elements.canvas.addEventListener('pointercancel', stopDragging);
window.addEventListener('resize', () => { if (sourceImage) paint(); });
elements.resetCrop.addEventListener('click', () => {
  cropFocus.x = .5;
  cropFocus.y = .5;
  paint();
  persistDraft();
});
elements.zone.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); elements.input.click(); }
});
elements.zone.tabIndex = 0;
elements.download.addEventListener('click', () => {
  if (!sourceImage) return;
  outputCanvas.toBlob(blob => {
    if (!blob) { announce('Не удалось подготовить изображение.', true); return; }
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = format === 'post' ? 'gorny-club-post.png' : format === 'portrait' ? 'gorny-club-portrait-4x5.png' : `gorny-club-story-${format === 'story-up' ? 'top' : 'bottom'}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
});

document.fonts.ready.then(paint);
restoreDraftFields();
resizeCanvas();
const restoreVersion = loadVersion;
readDraftPhoto().then(saved => {
  if (!saved?.file || restoreVersion !== loadVersion) return;
  return loadImage(saved.file).then(image => {
    if (restoreVersion !== loadVersion) { image.close?.(); return; }
    sourceImage?.close?.();
    sourceImage = image;
    elements.uploadTitle.textContent = saved.name || 'Фото сохранено';
    elements.uploadHint.textContent = 'Черновик восстановлен · нажми, чтобы выбрать другое фото';
    paint();
    elements.resetCrop.disabled = false;
    announce('Черновик восстановлен. Можно продолжить работу.');
  });
}).catch(() => announce('Текст восстановлен, но сохранённое фото открыть не удалось. Выбери его снова.', true));
