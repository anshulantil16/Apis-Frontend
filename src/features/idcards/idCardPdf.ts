/* Identity cards as a print-ready PDF: A4 landscape, 8 cards a sheet (4 x 2)
   at the real card size (54 x 86 mm, CR80 upright), fronts on one page and
   the same 8 cards' backs on the next, in the same places - the layout the
   print shop was sent by hand.

   Every card is drawn by idCardDraw.ts, the same drawing the employee sees
   and the single-card PNG uses, so the PDF cannot drift from the screen.
   jspdf is imported on demand: it stays out of the page's own bundle. */
import QRCode from 'qrcode';

import { apiFetch } from '../portal/session';
import { drawBack, drawFront, loadImage, loadSignature, qrText, type Card } from '../home/idCardDraw';

export interface Sides { front: HTMLCanvasElement; back: HTMLCanvasElement }

/* One card, both sides, from a /people/<id>/ answer. */
export async function renderCard(card: Card, logo: HTMLImageElement | null): Promise<Sides> {
  const [photo, qrUrl, sig] = await Promise.all([
    card.photo ? loadImage(card.photo) : Promise.resolve(null),
    QRCode.toDataURL(qrText(card), { margin: 1, width: 300, errorCorrectionLevel: 'M' }).catch(() => ''),
    loadSignature(),
  ]);
  const qr = qrUrl ? await loadImage(qrUrl) : null;
  return { front: drawFront(card, photo, logo), back: drawBack(card, qr, sig) };
}

const PAGE_W = 297, PAGE_H = 210;          // A4 landscape, mm
const CARD_W = 54, CARD_H = 86;            // CR80, upright
const COLS = 4, ROWS = 2, GAP = 8;
const PER_SHEET = COLS * ROWS;
const LEFT = (PAGE_W - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
const TOP = (PAGE_H - (ROWS * CARD_H + (ROWS - 1) * GAP)) / 2 - 2;
const FETCH_AT_ONCE = 4;

/* Fetches each person's full card (4 at a time), draws it and lays it out.
   onProgress(done, total) after each card. Returns the PDF as a Blob. */
export async function buildCardsPdf(
  api: string, ids: number[], caption: string,
  onProgress: (done: number, total: number) => void,
): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const logo = await loadImage('/logo.png');
  const sides: (Sides | null)[] = new Array(ids.length).fill(null);
  let done = 0, next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const i = next++;
      const r = await apiFetch(`${api}/people/${ids[i]}/`);
      if (!r.ok) throw new Error(`Could not load a card (${r.status}). Try again.`);
      sides[i] = await renderCard(await r.json() as Card, logo);
      onProgress(++done, ids.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(FETCH_AT_ONCE, ids.length) }, worker));

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const sheets = Math.ceil(ids.length / PER_SHEET);
  const place = (canvas: HTMLCanvasElement, slot: number) => {
    const x = LEFT + (slot % COLS) * (CARD_W + GAP);
    const y = TOP + Math.floor(slot / COLS) * (CARD_H + GAP);
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', x, y, CARD_W, CARD_H, undefined, 'FAST');
    pdf.setDrawColor(150); pdf.setLineWidth(0.2);
    pdf.rect(x, y, CARD_W, CARD_H);          // cutting line
  };
  const footer = (label: string, page: number) => {
    pdf.setFontSize(8); pdf.setTextColor(120);
    pdf.text(`APIS India Limited - Identity Cards - ${caption} - ${label}`, LEFT, PAGE_H - 6);
    pdf.text(`Page ${page} of ${sheets * 2}`, PAGE_W - LEFT, PAGE_H - 6, { align: 'right' });
  };
  for (let s = 0; s < sheets; s++) {
    const batch = sides.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
    if (s > 0) pdf.addPage();
    batch.forEach((c, k) => c && place(c.front, k));
    footer(`front, cards ${s * PER_SHEET + 1}-${s * PER_SHEET + batch.length}`, s * 2 + 1);
    pdf.addPage();
    batch.forEach((c, k) => c && place(c.back, k));
    footer(`back, same cards in the same places`, s * 2 + 2);
  }
  return pdf.output('blob');
}
