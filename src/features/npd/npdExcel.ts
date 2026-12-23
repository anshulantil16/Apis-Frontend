/* The whole NPD tracker as one Excel file: every product, and every product's
   history combined in date order. Built in the browser from what the list
   endpoint already returned -- nothing new is fetched, so it holds exactly
   what this person can already see on the page.

   Sheet names: never 'History' -- Excel reserves it and exceljs refuses it,
   which fails the whole download. */
import type { Cell, Worksheet } from 'exceljs';
import { PHASES, daysSince, stageDates, type NpdProject, type NpdUpdate } from './npdData';

const KIND: Record<string, string> = { update: 'Update', stage: 'Stage details', brief: 'Brief details', progress: 'Update' };

/** dd-mm-yyyy: Excel reads ISO as text in some locales, this as a date in none. */
const d = (iso: string | null | undefined) => {
  if (!iso) return '';
  const [y, m, dd] = iso.split('-');
  return `${dd}-${m}-${y}`;
};

/** "dd-mm-yyyy (who): text" -- one line per entry, for a cell that lists several. */
const lines = (us: NpdUpdate[], text: (u: NpdUpdate) => string) =>
  us.map(u => `${d(u.onDate)}${u.by ? ` (${u.by})` : ''}: ${text(u)}`).join('\n');

const levelled = (status: string, level?: string) =>
  level && status.startsWith('Packaging - ') ? `${level} packaging - ${status.slice('Packaging - '.length)}` : status;

/* ── look ─────────────────────────────────────────────────────────────── */
const C = {
  title: 'FFB45309', amber: 'FFF59E0B', amberSoft: 'FFFEF3C7', zebra: 'FFFFFBEB',
  green: 'FF059669', greenSoft: 'FFD1FAE5', red: 'FFE11D48', redSoft: 'FFFFE4E6',
  slate: 'FF334155', grey: 'FF94A3B8', line: 'FFE2E8F0', white: 'FFFFFFFF',
};
const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
const thin = { style: 'thin' as const, color: { argb: C.line } };
const box = { top: thin, left: thin, bottom: thin, right: thin };

/** One line with the date at the top, then the header at row 2. */
function frame(ws: Worksheet, date: string, headers: { h: string; w: number }[]) {
  const n = headers.length;
  ws.columns = headers.map(x => ({ width: x.w }));
  const t = ws.getCell(1, 1);
  t.value = `Date: ${date}`;
  t.font = { bold: true, size: 11, color: { argb: C.slate } };
  t.alignment = { vertical: 'middle' };
  ws.getRow(1).height = 22;
  const hr = ws.getRow(2);
  headers.forEach((x, i) => {
    const c = hr.getCell(i + 1);
    c.value = x.h;
    c.font = { bold: true, size: 11, color: { argb: C.white } };
    c.fill = fill(C.amber);
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = { ...box, bottom: { style: 'medium', color: { argb: C.title } } };
  });
  hr.height = 34;
  ws.views = [{ state: 'frozen', ySplit: 2, xSplit: 2, showGridLines: false }];
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: n } };
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

/** Body row: borders, zebra stripe, top-aligned wrapped text. */
function body(ws: Worksheet, values: (string | number)[], i: number, height?: number) {
  const r = ws.addRow(values);
  r.eachCell({ includeEmpty: true }, c => {
    c.border = box;
    c.font = { size: 10.5, color: { argb: C.slate } };
    c.alignment = { vertical: 'middle', wrapText: true };
    if (i % 2) c.fill = fill(C.zebra);
  });
  if (height) r.height = height;
  return r;
}

const pill = (c: Cell, bg: string, fg: string) => {
  c.fill = fill(bg);
  c.font = { bold: true, size: 10.5, color: { argb: fg } };
  c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
};
const center = (c: Cell) => { c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; };

export async function downloadNpdExcel(products: NpdProject[]) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'APIS India Intranet';
  const rows = [...products].sort((a, b) => a.sr - b.sr);
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;

  /* 1. Products -- one row each, with an 11-stage tick grid. */
  const ps = wb.addWorksheet('Products', { properties: { tabColor: { argb: C.amber } } });
  const fixed = [
    { h: 'Sr', w: 5 }, { h: 'Product', w: 38 }, { h: 'Packaging type', w: 16 }, { h: 'SKU', w: 20 },
    { h: 'Product type', w: 11 }, { h: 'Start date', w: 12 }, { h: 'Days', w: 7 }, { h: 'Status', w: 14 },
    { h: 'Current stage', w: 24 },
  ];
  const stageCols = PHASES.map((ph, i) => ({ h: `${i + 1}\n${ph.short}`, w: 9 }));
  const tail = [{ h: 'Brand', w: 11 }, { h: 'Category', w: 18 }, { h: 'Version', w: 10 }, { h: 'Designated', w: 18 }, { h: 'Removed on', w: 12 }, { h: 'Removed by', w: 14 }, { h: 'Details', w: 60 }, { h: 'Brief details (newest first)', w: 70 }, { h: 'Updates (newest first)', w: 70 }];
  frame(ps, today, [...fixed, ...stageCols, ...tail]);
  rows.forEach((p, i) => {
    const doneSet = new Set(p.completedStages);
    const briefs = p.updates.filter(u => u.kind === 'brief').reverse();
    const progress = p.updates.filter(u => u.kind === 'progress').reverse();
    const status = p.removed ? 'Done (removed)' : p.done ? 'Done'
      : p.halt === 'dropped' ? 'Dropped' : p.halt === 'hold' ? 'On hold' : 'In progress';
    const r = body(ps, [
      p.sr, p.product, p.pmCategory, p.sku,
      p.productType === 'new' ? 'New' : p.productType === 'existing' ? 'Existing' : '',
      d(p.startDate), daysSince(p.startDate), status,
      p.done ? 'All complete' : `${p.phase + 1}. ${PHASES[p.phase]?.label ?? ''}`,
      ...PHASES.map((_, s) => (doneSet.has(s) ? '✓' : !p.done && s === p.phase ? '●' : '')),
      p.brand ?? '', p.category ?? '', p.version ?? '',
      p.owner?.name ?? '', d(p.removedOn), p.removedBy ?? '', p.details,
      lines(briefs, u => u.note),
      lines(progress, u => `[${u.phase == null ? '' : PHASES[u.phase]?.label ?? ''}${u.completedStage ? ' - completed' : ''}] ${u.note}`),
    ], i, Math.min(160, Math.max(42, Math.max(briefs.length, progress.length) * 30)));
    [1, 5, 6, 7].forEach(c => center(r.getCell(c)));
    r.getCell(2).font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
    pill(r.getCell(8), p.done ? C.greenSoft : C.amberSoft, p.done ? C.green : C.title);
    PHASES.forEach((_, s) => {
      const c = r.getCell(fixed.length + 1 + s);
      if (doneSet.has(s)) pill(c, C.greenSoft, C.green);
      else if (!p.done && s === p.phase) pill(c, C.amberSoft, C.amber);
      else center(c);
    });
  });

  /* 2. All products' history, combined, oldest first. */
  const hs = wb.addWorksheet('All products history', { properties: { tabColor: { argb: C.green } } });
  const all = rows.flatMap(p => p.updates.map(u => ({ p, u })))
    .sort((a, b) => a.u.onDate.localeCompare(b.u.onDate) || a.p.sr - b.p.sr || a.u.id - b.u.id);
  frame(hs, today, [
      { h: 'Date', w: 12 }, { h: 'Sr', w: 5 }, { h: 'Product', w: 34 }, { h: 'Stage', w: 28 },
      { h: 'Type', w: 13 }, { h: 'Packaging level', w: 11 }, { h: 'Activity', w: 40 },
      { h: 'Accept / Reject', w: 11 }, { h: 'Details', w: 64 }, { h: 'By', w: 16 }, { h: 'Completed the stage', w: 11 },
    ]);
  all.forEach(({ p, u }, i) => {
    const r = body(hs, [
      d(u.onDate), p.sr, p.product,
      u.phase == null ? (u.kind === 'brief' ? '—' : 'Excel tracker') : `${u.phase + 1}. ${PHASES[u.phase]?.label ?? ''}`,
      KIND[u.kind] ?? u.kind, u.packLevel ?? '', levelled(u.status, u.packLevel),
      u.decision === 'accept' ? 'Accepted' : u.decision === 'reject' ? 'Rejected' : '',
      u.note, u.by, u.completedStage ? '✓ Yes' : '',
    ], i);
    // tall enough for the note to be read without opening the cell
    r.height = Math.min(120, Math.max(22, Math.ceil((u.note || '').length / 80) * 15 + 8));
    [1, 2, 5, 6].forEach(c => center(r.getCell(c)));
    r.getCell(3).font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
    if (u.decision === 'accept') pill(r.getCell(8), C.greenSoft, C.green);
    if (u.decision === 'reject') pill(r.getCell(8), C.redSoft, C.red);
    if (u.packLevel) pill(r.getCell(6), C.amberSoft, C.title);
    if (u.completedStage) pill(r.getCell(11), C.greenSoft, C.green);
  });

  /* 3. Start and end date of every stage that has begun. */
  const ss = wb.addWorksheet('Stage dates', { properties: { tabColor: { argb: C.title } } });
  frame(ss, today, [
    { h: 'Sr', w: 5 }, { h: 'Product', w: 36 }, { h: 'Stage', w: 34 }, { h: 'Start date', w: 12 },
    { h: 'End date', w: 12 }, { h: 'Days', w: 8 }, { h: 'Status', w: 13 },
  ]);
  let k = 0;
  for (const p of rows) {
    PHASES.forEach((ph, s) => {
      const sd = stageDates(p, s);
      if (!sd.start && !sd.complete) return;
      const r = body(ss, [
        p.sr, p.product, `${s + 1}. ${ph.label}`,
        sd.start ? d(sd.start) : 'Not recorded',
        sd.end ? d(sd.end) : sd.complete ? 'Not recorded' : '',
        sd.days ?? '', sd.complete ? 'Complete' : 'In progress',
      ], k++, 22);
      [1, 4, 5, 6].forEach(c => center(r.getCell(c)));
      r.getCell(2).font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
      pill(r.getCell(7), sd.complete ? C.greenSoft : C.amberSoft, sd.complete ? C.green : C.title);
    });
  }

  /* 4. The accept/reject proofs at Artwork Development, with day counts. */
  const proofRows = rows.flatMap(p => (p.proofs ?? []).filter(x => x.state !== 'pending').map(x => ({ p, x })));
  if (proofRows.length) {
    const xs = wb.addWorksheet('Artwork proofs', { properties: { tabColor: { argb: C.red } } });
    frame(xs, today, [
        { h: 'Sr', w: 5 }, { h: 'Product', w: 34 }, { h: 'Proof', w: 44 }, { h: 'Now', w: 12 },
        { h: 'First rejected', w: 13 }, { h: 'Accepted on', w: 13 }, { h: 'Days', w: 8 }, { h: 'Rejections', w: 11 },
        { h: 'Remarks (accept / reject details)', w: 70 },
      ]);
    proofRows.forEach(({ p, x }, i) => {
      // Every accept / reject entered against this proof, oldest first, with its details.
      const calls = p.updates
        .filter(u => u.kind === 'stage' && u.status === x.status && (u.decision === 'accept' || u.decision === 'reject'))
        .sort((a, b) => a.onDate.localeCompare(b.onDate) || a.id - b.id);
      const r = body(xs, [
        p.sr, p.product, x.status, x.state === 'accepted' ? 'Accepted' : 'Rejected',
        d(x.rejectedOn), d(x.acceptedOn), x.days, x.rejections,
        lines(calls, u => `${u.decision === 'accept' ? 'Accepted' : 'Rejected'} - ${u.note}`),
      ], i, Math.min(160, Math.max(24, calls.length * 30)));
      [1, 5, 6, 7, 8].forEach(c => center(r.getCell(c)));
      r.getCell(2).font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
      if (x.state === 'accepted') pill(r.getCell(4), C.greenSoft, C.green);
      else { pill(r.getCell(4), C.redSoft, C.red); pill(r.getCell(7), C.redSoft, C.red); }
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `NPD Master Tracker ${today}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
