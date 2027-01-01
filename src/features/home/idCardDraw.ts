/* Drawing the ID card on a canvas - see MyIdCard.tsx for why it is drawn,
   not screenshotted. Front and back are 54 x 86 mm at about 300 dpi. */

export interface Card {
  name: string; employeeCode: string; department: string; designation: string;
  dateOfJoining: string | null; bloodGroup: string; bloodGroupSource: string;
  mobile: string; mobileSource: string; officeMobile: string; emergencyMobile: string;
  photo: string | null; photoUpdatedAt: string | null; bloodGroups: string[];
}

export const COMPANY = 'APIS INDIA LIMITED';
/* The company website, the last line of every card's QR code. */
export const COMPANY_URL = 'https://apisindia.com/en';
const OFFICE = ['18/32, EAST PATEL NAGAR, NEW DELHI-110008', 'CONTACT NO.: 011-43206650/66'];
const INSTRUCTIONS = [
  'This Card Is The Property Of Apis India Ltd. & Must Be Carried At All Times While On Duty.',
  'The Card Is Non-transferable & Must Not Be Used By Any Person Other Than The Cardholder.',
  'Loss, Theft Or Damage Of This Card Must Be Reported Immediately To The People & Culture Department.',
  'Please Return This Card Upon Separation From The Company.',
  'If Found, Please Return This Card To The People & Culture Department, Apis India Ltd.',
  'In Case Of Loss/damage, Cost Of Fresh Card 200/- Will Be Recovered From The Employee.',
];

// One card: 54 x 86 mm portrait, about 300 dpi.
export const W = 640;
export const H = 1020;
const ORANGE = '#f59e0b';
const RED = '#dc2626';
const INK = '#0f172a';
const FONT = 'Arial, Helvetica, sans-serif';

const dmy = (iso: string | null) => (iso ? iso.split('-').reverse().join('-') : '—');

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

/* The issuing authority's signature (public/signature.png - the real one,
   supplied by the company, ink only on transparency). Loaded once and put on
   EVERY card's back by drawBack(); never draw or imitate one in code. */
let signatureP: Promise<HTMLImageElement | null> | null = null;
export function loadSignature() {
  if (!signatureP) signatureP = loadImage('/signature.png');
  return signatureP;
}

/* Text wrapped to `width`, centred or left; returns the y after the last line. */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lh: number, align: CanvasTextAlign = 'left') {
  const words = text.split(' ');
  let line = '';
  ctx.textAlign = align;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width && line) {
      ctx.fillText(line, x, y);
      line = w;
      y += lh;
    } else {
      line = test;
    }
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}

/* Fit one line of text to `width` by shrinking the font, never below `min`. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, size: number, min: number, width: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > min && ctx.measureText(text).width > width) {
    s -= 1;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawFront(c: Card, photo: HTMLImageElement | null, logo: HTMLImageElement | null) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3; rounded(ctx, 2, 2, W - 4, H - 4, 22); ctx.stroke();

  // Company name, underlined.
  ctx.fillStyle = INK; ctx.font = `bold 46px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(COMPANY, W / 2, 82);
  const tw = ctx.measureText(COMPANY).width;
  ctx.fillRect(W / 2 - tw / 2, 92, tw, 4);

  // Brand row: APIS logo | MISK | Nutrasip (the last two as wordmarks).
  const rowY = 160;
  if (logo) {
    const lh = 66; const lw = (logo.width / logo.height) * lh;
    ctx.drawImage(logo, 120 - lw / 2, rowY - lh / 2, lw, lh);
  } else {
    ctx.fillStyle = ORANGE; ctx.font = `bold 40px ${FONT}`; ctx.fillText('apis', 120, rowY + 14);
  }
  ctx.fillStyle = '#94a3b8'; ctx.fillRect(220, rowY - 34, 3, 68); ctx.fillRect(420, rowY - 34, 3, 68);
  ctx.fillStyle = RED; ctx.font = `900 50px ${FONT}`; ctx.fillText('MISK', 320, rowY + 18);
  ctx.fillStyle = '#ea580c'; ctx.font = `italic 900 36px ${FONT}`; ctx.fillText('Nutrasip', 522, rowY + 13);

  // Photo, passport ratio, framed.
  const pw = 290; const ph = 373; const px = (W - pw) / 2; const py = 225;
  ctx.fillStyle = '#0f172a'; ctx.fillRect(px - 8, py - 8, pw + 16, ph + 16);
  if (photo) {
    ctx.drawImage(photo, px, py, pw, ph);
  } else {
    ctx.fillStyle = '#f1f5f9'; ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = '#94a3b8'; ctx.font = `bold 26px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('Add your', W / 2, py + ph / 2 - 8); ctx.fillText('ID card photo', W / 2, py + ph / 2 + 26);
  }

  // Name and role.
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  const s = fitFont(ctx, c.name, 'bold', 46, 28, W - 60);
  ctx.fillText(c.name, W / 2, 668);
  const role = [c.department, c.designation].filter(Boolean).join('-').toUpperCase() || ' ';
  fitFont(ctx, role, 'bold', 32, 20, W - 60);
  ctx.fillText(role, W / 2, 668 + s * 0.2 + 42);

  // Details with small icons.
  const rows: [string, string, 'person' | 'drop' | 'cal'][] = [
    ['Emp.Code', c.employeeCode, 'person'], ['Blood Group', c.bloodGroup || '—', 'drop'], ['DOJ', dmy(c.dateOfJoining), 'cal'],
  ];
  let y = 800;
  for (const [label, value, icon] of rows) {
    drawIcon(ctx, icon, 92, y - 10);
    ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(label, 122, y);
    ctx.font = `bold 30px ${FONT}`; ctx.fillText(`: ${value}`, 330, y);
    y += 62;
  }
  return cv;
}

function drawIcon(ctx: CanvasRenderingContext2D, kind: 'person' | 'drop' | 'cal', x: number, y: number) {
  ctx.save();
  if (kind === 'person') {
    ctx.fillStyle = ORANGE; ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - 4, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + 9, 8, Math.PI, 0); ctx.fill();
  } else if (kind === 'drop') {
    ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(x, y - 17);
    ctx.bezierCurveTo(x + 14, y - 1, x + 13, y + 14, x, y + 14);
    ctx.bezierCurveTo(x - 13, y + 14, x - 14, y - 1, x, y - 17); ctx.fill();
  } else {
    ctx.fillStyle = ORANGE; rounded(ctx, x - 14, y - 13, 28, 27, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 10, y - 4, 20, 14);
    ctx.fillStyle = ORANGE; ctx.fillRect(x - 6, y, 4, 4); ctx.fillRect(x + 2, y, 4, 4);
  }
  ctx.restore();
}

export function drawBack(c: Card, qr: HTMLImageElement | null, sig: HTMLImageElement | null = null) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);

  // Header band.
  ctx.fillStyle = ORANGE; ctx.fillRect(0, 0, W, 104);
  ctx.fillStyle = RED; ctx.font = `900 50px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('IDENTITY CARD', W / 2, 70);

  // Instructions.
  ctx.fillStyle = INK; ctx.font = `bold 30px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('INSTRUCTIONS', 34, 158);
  ctx.fillRect(34, 164, ctx.measureText('INSTRUCTIONS').width, 3);
  ctx.font = `21px ${FONT}`;
  let y = 202;
  INSTRUCTIONS.forEach((t, i) => {
    ctx.fillText(`${i + 1}.`, 34, y);
    y = wrap(ctx, t, 62, y, W - 96, 27) + 6;
  });

  // Head office box.
  const by = Math.max(y + 6, 560);
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(24, by, W - 48, 150);
  ctx.fillStyle = INK; ctx.font = `italic bold 24px ${FONT}`; ctx.fillText('Head Office', 36, by + 30);
  ctx.fillRect(36, by + 36, ctx.measureText('Head Office').width, 2);
  ctx.fillStyle = ORANGE; ctx.font = `900 42px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(COMPANY, W / 2, by + 84);
  ctx.fillStyle = INK; ctx.font = `bold 19px ${FONT}`;
  ctx.fillText(OFFICE[0], W / 2, by + 113); ctx.fillText(OFFICE[1], W / 2, by + 138);

  // QR and issuing authority, with the signature sitting on the line.
  const qy = by + 172;
  if (qr) ctx.drawImage(qr, 34, qy, 150, 150);
  if (sig) {
    const sw = 236; const sh = Math.min(96, (sig.height / sig.width) * sw);
    ctx.drawImage(sig, 380 + (W - 40 - 380 - sw) / 2, qy + 116 - sh, sw, sh);
  }
  ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(380, qy + 110); ctx.lineTo(W - 40, qy + 110); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = `22px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('Issuing Auth.', 206, qy + 118);

  // Phone band.
  ctx.fillStyle = ORANGE; ctx.fillRect(0, H - 112, W, 112);
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(64, H - 56, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = `bold 30px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('✆', 64, H - 46);
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = `bold 27px ${FONT}`;
  ctx.fillText(`Mobile : ${c.mobile || '—'}`, 116, H - 66);
  ctx.fillText(`Emerg.No.: ${c.emergencyMobile || '—'}`, 116, H - 28);
  return cv;
}

export function qrText(c: Card) {
  return [COMPANY, `Name: ${c.name}`, `Emp.Code: ${c.employeeCode}`,
    c.department ? `Dept: ${c.department}` : '',
    'If found, please return to People & Culture, Apis India Ltd., 18/32 East Patel Nagar, New Delhi-110008. Tel 011-43206650',
    COMPANY_URL]
    .filter(Boolean).join('\n');
}

