/**
 * Renders the CV PDF (cv.documentUrl in config/site.json) page by page with the
 * self-hosted PDF.js. Phone browsers do not reliably show every page of an embedded PDF.
 */
import * as pdfjs from '../vendor/pdfjs/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

// Draw above screen resolution so the text stays sharp when a phone user zooms in.
const MIN_CANVAS_WIDTH = 1600;

const container = document.querySelector('[data-cv-viewer]');
const link = document.querySelector('[data-site-href="cv.documentUrl"]');

async function renderPage(pdf, number) {
  const page = await pdf.getPage(number);
  const base = page.getViewport({ scale: 1 });

  const wrap = document.createElement('div');
  wrap.className = 'cv-page';
  wrap.style.aspectRatio = `${base.width} / ${base.height}`;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const cssWidth = container.clientWidth;
  const width = Math.max(MIN_CANVAS_WIDTH, cssWidth * (window.devicePixelRatio || 1));
  const viewport = page.getViewport({ scale: width / base.width });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  wrap.appendChild(canvas);

  // Invisible text over the picture: selection, find-in-page and screen readers.
  const text = document.createElement('div');
  text.className = 'cv-page__text';
  wrap.appendChild(text);
  container.appendChild(wrap);

  const fit = () => wrap.style.setProperty('--total-scale-factor', wrap.clientWidth / base.width);
  fit();
  new ResizeObserver(fit).observe(wrap);

  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  await new pdfjs.TextLayer({
    textContentSource: page.streamTextContent(),
    container: text,
    viewport: base,
  }).render();

  for (const note of await page.getAnnotations()) {
    if (note.subtype !== 'Link' || !note.url) continue;
    const [x1, y1, x2, y2] = pdfjs.Util.normalizeRect(base.convertToViewportRectangle(note.rect));
    const a = document.createElement('a');
    a.className = 'cv-page__link';
    a.href = note.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', note.url.replace(/^(mailto:|tel:|https?:\/\/)/, ''));
    a.style.left = `${(x1 / base.width) * 100}%`;
    a.style.top = `${(y1 / base.height) * 100}%`;
    a.style.width = `${((x2 - x1) / base.width) * 100}%`;
    a.style.height = `${((y2 - y1) / base.height) * 100}%`;
    wrap.appendChild(a);
  }
}

async function start() {
  try {
    const pdf = await pdfjs.getDocument(link.href).promise;
    container.textContent = '';
    for (let n = 1; n <= pdf.numPages; n++) await renderPage(pdf, n);
  } catch (e) {
    console.warn('[cv-viewer] Could not display the CV', e);
    container.innerHTML = '<p class="cv-document__status">The CV could not be displayed here. Please use the Open PDF button.</p>';
  }
}

start();
