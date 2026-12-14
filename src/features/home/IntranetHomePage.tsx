import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useHideScrollRail } from './scrollRailStore';
import { MarketWatch } from './MarketWatch';
import {
  ArrowRight, LayoutGrid, Sparkles, Building2, History, Lightbulb,
  ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, ChevronDown,
  X, Trophy, Eye, Flag, CheckCircle2, Heart, TrendingUp, TrendingDown, Package, Rocket, UserPlus, Briefcase, Megaphone, Send,
  Info, Scale, CalendarClock as ShelfLifeIcon, MapPin, Warehouse, Tag, Plus, XCircle, RotateCcw, Clock,
  Newspaper, Users, Database, Headphones, Network, BookOpen, Star, MessageSquareText, Lock,
} from 'lucide-react';
import type { StateHolidayGroup } from './IntranetHomeShared';
import {
  QUICK_ACCESS, TOOL_CATEGORIES, UPLIFT_VALUES, useVacancies, summarizeVacancies,
  OUR_PRODUCTS, PACK_SIZES, APIS_GLANCE, QUICK_PORTALS, COMPANY_MILESTONES, APIS_QUOTES, APIS_FACTS, APIS_VISION, APIS_MISSION_POINTS,
  useCelebrations, useTicker, useAnnouncements, useHolidayZones,
  useNews, newsAge, newsTagStyle, newsTile, type NewsArticle,
  getRecentToolsWithTime, formatRelativeTime,
  type VacancyListing,
  type QuickAccessId, type ToolCategoryFilter, type OurProduct,
} from './IntranetHomeShared';
import { MyCelebrationBanner, MyWishesPopup, WishButton, useMyWishes } from './wishes';
import amitAnandPhoto from '../../assets/hierarchy/amit-anand.jpeg';
import { ReferralForm } from './ReferralFormPopup';
import { ReferralsTab } from '../portal/ReferralsAdmin';
import { useAssistantIntent } from '../assistant/intent';
import { DocumentReader } from '../policies/DocumentReader';
import { HealthInsurancePopup } from './HealthInsurancePopup';
import type { ReaderDoc } from '../policies/policyHref';

/* Leadership hero slides — real APIS India leadership. Amit Anand's photo
   reuses the same asset imported on the APIS Tree page; Vimal Anand's is
   the real photo uploaded into public/hierarchy/. LeaderPhoto below still
   falls back to initials on a broken/missing image, same pattern as
   ProductPhoto/PersonAvatar elsewhere in this app. */
interface LeadershipSlide { name: string; role: string; photo: string; bio: string; }
const LEADERSHIP_SLIDES: LeadershipSlide[] = [
  {
    name: 'Mr Amit Anand', role: 'Managing Director', photo: amitAnandPhoto,
    bio: 'A Delhi University graduate from Kirori Mal College in Commerce, he spearheads key functions of overall plant management, human resources, and finance. The Managing Director of the company and the younger of the two siblings, he has played the perfect foil to the elder in initiating the Green Field initiative of the factory in Roorkee — leading from the front in all factory operations with hands-on expertise in executing every detail at the plant level.',
  },
  {
    name: 'Mr Vimal Anand', role: 'Director – Global Business', photo: '/hierarchy/VImal_Anand1.png',
    bio: 'Driven by his passion and conviction, Mr. Vimal Anand received formal training in beekeeping and honey processing from the University of Warmia, Poland. He gradually built a global presence and a robust structure supported by a state-of-the-art production factory to cater to global markets — his undeterred leadership and vision have led the company to reach its heights today, becoming a leading player in the world\'s organized honey trade.',
  },
];

/* "APIS at AmbitionBox" hero slide — APIS India's standing on AmbitionBox,
   the employee-review site the header's AmbitionBox icon links to. The
   figures are typed in from that page, not fetched: AmbitionBox has no
   public API. Update them here when the page changes. */
const AMBITIONBOX_URL = 'https://www.ambitionbox.com/reviews/apis-india-limited-reviews';
const AMBITIONBOX_STATS: { icon: typeof Users; label: string; value: string }[] = [
  { icon: Star, label: 'Rating', value: '4.4' },
  { icon: MessageSquareText, label: 'Reviews', value: '300+' },
  { icon: TrendingUp, label: 'Above Industry Average', value: '16%' },
];
/* The staircase on that slide, bottom step first. */
const GROWTH_STEPS = ['Learn', 'Grow', 'Achieve'];

/* Floating tool badges on the "Everything You Need, One Place" hero slide
   — a handful of real, distinct tools (not all of them; the point is a
   representative spread) each keeping the same accent colour it already
   carries elsewhere in this app where one exists (Pocket HRMS/ERP match
   QUICK_PORTALS; Help Desk matches its cyan-family badge in QUICK_ACCESS
   is close enough visually but rose reads better against amber/violet/
   green/blue neighbours, so it's given its own here). Position is a
   percentage of the slide's device stage, anchored to the badge's own
   centre (see HeroToolBadge below). */
interface HeroTool {
  label: string; sub: string; icon: typeof Users;
  ring: string; soft: string; accent: string;
  left: number; top: number;
}
const HERO_TOOLS: HeroTool[] = [
  { label: 'Pocket HRMS', sub: 'Leave · Attendance · HR', icon: Users,
    ring: 'ring-amber-200', soft: 'bg-amber-50', accent: 'text-amber-600', left: 16, top: 12 },
  { label: 'ERP', sub: 'Finance · Purchase · Inventory', icon: Database,
    ring: 'ring-violet-200', soft: 'bg-violet-50', accent: 'text-violet-600', left: 62, top: 6 },
  { label: 'Help Desk', sub: 'IT Support · Tickets', icon: Headphones,
    ring: 'ring-rose-200', soft: 'bg-rose-50', accent: 'text-rose-600', left: 90, top: 46 },
  { label: 'APIS Tree', sub: 'Our People · Our Structure', icon: Network,
    ring: 'ring-emerald-200', soft: 'bg-emerald-50', accent: 'text-emerald-600', left: 12, top: 80 },
  { label: 'Policies & Guidelines', sub: 'Know · Follow · Grow', icon: BookOpen,
    ring: 'ring-sky-200', soft: 'bg-sky-50', accent: 'text-sky-600', left: 64, top: 90 },
];

// One badge icon per COMPANY_MILESTONES entry, in order: founding, revenue
// milestone, product launch, facility/award, and "coming soon". Cycles via
// `% MILESTONE_ICONS.length` if the data list ever grows past five.
const MILESTONE_ICONS = [Building2, TrendingUp, Package, Trophy, Rocket];

/* One mark per news category, so a story with no picture still gets a tile
   that says something about it rather than the same newspaper four times. */
const NEWS_ICON: Record<string, typeof Building2> = {
  company: Building2, apis: Sparkles, food_apis: Package,
  nutraceuticals: Heart, industry: TrendingUp, products: Tag,
};

/* Deterministic PRNG (mulberry32) seeded from today's date — same "random"
   order for everyone all day, a different order tomorrow. Not real
   cryptographic randomness, just enough to reshuffle daily without a
   backend or stored state. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seededShuffle<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const todaySeed = () => {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
};

/* Rotates through real content — quotes sourced from apisindia.com, company
   facts, and verified milestones/stats — pure motion/discovery filler for
   the rail, no invented content. The full pool is bigger than what's
   comfortable to cycle through in one sitting, so each day picks a random
   10 of it (reseeded once a day, see todaySeed) rather than all of it —
   still real content, just a different sample every day instead of a live
   fetch (see the sourcing note on APIS_QUOTES for why not). */
const DID_YOU_KNOW_POOL = [
  ...APIS_QUOTES.map(q => `“${q.text}”`),
  ...APIS_FACTS,
  ...COMPANY_MILESTONES.map(m => `${m.label} — ${m.body}`),
  ...APIS_GLANCE.map(s => `${s.label}: ${s.value} (${s.sub})`),
];
const DID_YOU_KNOW = seededShuffle(DID_YOU_KNOW_POOL, todaySeed()).slice(0, 10);

interface IntranetHomePageProps {
  onNavigate: (id: QuickAccessId) => void;
  /** Which tools this person may actually open. Gates every card on this
   *  page: the whole point of granting access from the admin console is
   *  that it becomes visible here, not just enforced silently after a click. */
  allowedApps?: string[];
  isSuperadmin?: boolean;
  /** Granted from the admin console; shows the Confidential Vacancies tab.
   *  The server enforces it either way. */
  canViewConfidentialVacancies?: boolean;
  /** Granted from the admin console; shows the Referrals Received tab. */
  canReviewReferrals?: boolean;
  /** Only used to greet somebody by name on their own birthday banner. */
  userName?: string;
}

/* Pointer handlers come from the shared kit: it measures once per
   hover and batches its writes, where this file's old private copy
   measured inside every mousemove and forced a synchronous layout. */
import { onSpotlightMove, onTilt3dMove, onTilt3dLeave } from '../../ui';

/* Counts up to `target` once the element is on screen. Static numbers read as
   dead; a number that ticks up reads as live data. */
/* Small pine-tree silhouette, scattered along the foreground ridge. */
function PineTree({ x, scale = 1, fill }: { x: number; scale?: number; fill: string }) {
  return (
    <g transform={`translate(${x},0) scale(${scale})`} fill={fill} opacity="0.8">
      <polygon points="0,-34 -11,-14 -5,-14 -15,2 -7,2 -18,20 18,20 7,2 15,2 5,-14 11,-14" />
      <rect x="-2.5" y="20" width="5" height="7" />
    </g>
  );
}

/* Illustrated mountain scene behind the Vision/Mission cards — layered
   ridges, a soft sun/moon glow, foreground pine trees, and one
   variant-specific flourish: a target ring for Vision (the "aim"), a
   winding summit path for Mission (the "journey"). Pure inline SVG, no
   external image asset needed. No sky fill of its own — it sits directly
   on the card's own bright mustard gradient, which shows through behind
   it, so the whole card reads as one continuous colour wash rather than a
   white block with an illustration bolted underneath. Sits in its own
   flexible band at the bottom of the card (not layered over the text
   above), so it never risks obscuring the copy regardless of how long
   that copy runs. */
function MountainScape() {
  const ridges = ['#f7c876', '#e2933f', '#9a4e13'];
  return (
    <div className="relative w-full flex-1 min-h-[190px] overflow-hidden">
      <svg aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
        {/* sun glow, top-right */}
        <circle cx="305" cy="46" r="34" fill="#fff" opacity="0.16" />
        <circle cx="305" cy="46" r="18" fill="#fff" opacity="0.3" />

        {/* soft clouds drifting in the upper sky */}
        <g fill="#fff" opacity="0.3">
          <ellipse cx="70" cy="38" rx="26" ry="8" />
          <ellipse cx="92" cy="34" rx="16" ry="7" />
          <ellipse cx="185" cy="58" rx="20" ry="6" />
        </g>

        {/* three layered ridges, lightest (farthest) to darkest (nearest) */}
        <polygon points="0,200 0,128 65,72 145,122 215,52 290,116 345,80 400,132 400,200" fill={ridges[0]} opacity="0.65" />
        <polygon points="0,200 0,152 60,102 150,142 205,88 275,138 335,96 400,146 400,200" fill={ridges[1]} opacity="0.82" />
        <polygon points="0,200 0,174 78,128 168,164 238,120 308,164 368,126 400,158 400,200" fill={ridges[2]} opacity="0.95" />

        <PineTree x={34} scale={0.85} fill={ridges[2]} />
        <PineTree x={64} scale={1.15} fill={ridges[2]} />
        <PineTree x={340} scale={0.9} fill={ridges[2]} />
        <PineTree x={368} scale={1.05} fill={ridges[2]} />

        {/* winding path climbing from the foreground to a small flag
            planted on the nearest peak — the "journey toward the goal" */}
        <path d="M175,200 C160,168 200,150 185,120 C173,96 205,84 200,58 C197,44 210,34 218,22"
          stroke="#fde68a" opacity="0.85" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M175,200 C160,168 200,150 185,120 C173,96 205,84 200,58 C197,44 210,34 218,22"
          stroke="#b45309" opacity="0.35" strokeWidth="5" strokeDasharray="1 11" strokeLinecap="round" fill="none" />
        <line x1="218" y1="22" x2="218" y2="4" stroke="#78350f" strokeWidth="2" strokeLinecap="round" />
        <path d="M218,4 L234,9 L218,14 Z" fill="#dc2626" />
      </svg>
    </div>
  );
}


/* Left-to-right display order for the hero's product cluster (see the
   heroSlide === 0 branch below) — Honey is the hero item (`big`), everyone
   else the same size, evenly spaced across the stage and bottom-aligned so
   the whole row reads as one line of packs sitting together.

   The card this renders inside is often only ~400px wide once the sidebar
   and the right-rail panels take their share — not enough room for ten
   products to sit fully apart. Rather than hand-place x/y/z per item (a
   first pass did, and it buried two or three products completely behind
   bigger ones with no way to know without measuring the live page), the
   coordinates below are computed: items are spaced evenly and z-index
   climbs strictly left-to-right, so each item only ever overlaps its
   immediate right-hand neighbour's edge, the way a fanned hand of cards
   does. Nothing is ever sandwiched between two higher items on both
   sides — every product keeps at least its own face visible, however
   narrow the row gets. */
const HERO_ORDER: { idx: number; big?: boolean }[] = [
  { idx: 3 },             // Corn Flakes
  { idx: 1 },              // Royal Zahidi Dates
  { idx: 8 },              // Misk Masala Dates
  { idx: 7 },              // Saffron
  { idx: 0, big: true },   // Honey — the hero item
  { idx: 2 },              // Mixed Fruit Jam
  { idx: 5 },              // Ginger Garlic Paste
  { idx: 6 },              // Lemon Honey Green Tea
  { idx: 9 },              // Misk Shahi Khazoor
  { idx: 4 },              // Vermicelli
];
// Edge margin sized to the widest item's own half-width (26% / 2 = 13),
// plus a couple of points of breathing room — the first and last items in
// the row are the ones whose OWN edge can run past the stage boundary
// and get clipped by the hero card's overflow-hidden, since `x` places
// their centre, not their edge. A flat 5%-in margin (a first pass used)
// isn't enough once an item is wider than 2×5% of the stage.
const HERO_EDGE_MARGIN = 15;
const HERO_CLUSTER: { idx: number; x: number; y: number; z: number; w: string; rot: number }[] =
  HERO_ORDER.map((item, i) => ({
    idx: item.idx,
    x: HERO_EDGE_MARGIN + i * ((100 - 2 * HERO_EDGE_MARGIN) / (HERO_ORDER.length - 1)),
    y: 0,
    z: 10 + i,
    w: item.big ? '24%' : '14%',
    rot: i % 2 === 0 ? -3 : 3,
  }));

/* Not every OUR_PRODUCTS entry has a real photo checked into
   public/products/ yet (see the comment on OUR_PRODUCTS). Rather than a
   broken-image icon, missing files fall back to a neutral tile — and the
   moment the real file lands at that path, this just renders it, no code
   change needed. */
function ProductPhoto({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <div className={`${className} flex items-center justify-center bg-amber-50 rounded-xl`}>
        <Building2 className="w-1/3 h-1/3 text-amber-300" />
      </div>
    );
  }
  return <img src={src} alt={alt} className={className} onError={() => setBroken(true)} />;
}

/* Leadership hero photo — same broken-image fallback pattern as
   ProductPhoto above, but an initials tile (matches PersonAvatar on the
   APIS Tree page) since this is a person, not a product. */
function LeaderPhoto({ src, name, className }: { src: string; name: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <div className={`${className} flex items-center justify-center bg-amber-500/20 text-amber-200 font-black text-2xl`}>
        {name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return <img src={src} alt={name} className={className} onError={() => setBroken(true)} />;
}

/* One floating badge on the "Everything You Need, One Place" hero slide —
   a small white card (real tool name + what it's for), absolutely
   positioned around the device mockup at its own hand-picked spot. Same
   ih-pop-in/ih-float vocabulary as the product cluster's cards, so this
   slide still reads as part of the same hero, not a different component
   bolted on. */
function HeroToolBadge({ tool, delayMs }: { tool: HeroTool; delayMs: number }) {
  const Icon = tool.icon;
  return (
    <div
      className="ih-pop-in ih-float absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5
                 rounded-lg bg-white shadow-xl ring-1 ring-black/5 px-2 py-1 w-[124px] sm:w-[140px]"
      style={{ left: `${tool.left}%`, top: `${tool.top}%`, animationDelay: `${delayMs}ms`, animationDuration: '5s' }}>
      <div className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 rounded-md ${tool.soft} ring-1 ${tool.ring} flex items-center justify-center`}>
        <Icon className={`w-2.5 h-2.5 sm:w-3 sm:h-3 ${tool.accent}`} />
      </div>
      <div className="min-w-0">
        <p className="text-[10.5px] sm:text-[11.5px] font-black text-slate-900 leading-tight truncate">{tool.label}</p>
        <p className="text-[8.5px] sm:text-[9.5px] font-semibold text-slate-400 leading-tight truncate">{tool.sub}</p>
      </div>
    </div>
  );
}

/* Packaging-types popup — opened by clicking a product card in Our Products.
   `packagingImages` holds real pack photography uploaded into
   public/packaging/ (see the comment on OurProduct); this renders those
   photos in a grid, falling back to an honest empty state for any product
   that doesn't have one yet. */
/* Slide 2 of the product popup — a spec-sheet card built from what
   OUR_PRODUCTS already carries (label, desc, weight) plus generic
   packaged-food fields no one has supplied real values for yet. Flagged as
   sample data, same convention as every other placeholder feed in this app
   (Announcements, Celebrations, …), so nothing here reads as a real claim
   about shelf life or storage until it's replaced with the real thing. */
function ProductDetailsSlide({ product }: { product: OurProduct }) {
  // Net Weight is read from the same PACK_SIZES data the Packaging Types
  // slide shows — the real sizes on the actual charts — rather than
  // product.weight, a separate field that only ever held one guessed
  // number and drifted out of sync the moment a chart added more sizes
  // (Organic Honey's charted seven, its old weight field still said just
  // "500g"). Falls back to product.weight for products with no chart yet
  // (Corn Flakes), or to '—' when neither is known (Vermicelli's chart
  // names packs by price and case count, no gram weight at all).
  const packWeights = Array.from(new Set(
    (PACK_SIZES[product.label] ?? []).map(p => p.weight).filter((w): w is string => !!w),
  ));
  const netWeight = packWeights.length > 0 ? packWeights.join(', ') : (product.weight ?? '—');

  const rows: { icon: typeof Tag; label: string; value: string }[] = [
    { icon: Tag, label: 'Category', value: product.category ?? 'Packaged Food' },
    { icon: Scale, label: 'Net Weight', value: netWeight },
    { icon: ShelfLifeIcon, label: 'Shelf Life', value: product.shelfLife ?? '12 months from packaging' },
    { icon: Warehouse, label: 'Storage', value: product.storage ?? 'Cool, dry place, away from direct sunlight' },
    ...(product.hideMadeIn ? [] : [{ icon: MapPin, label: 'Made In', value: 'India' }]),
  ];
  return (
    <div>
      <p className="text-sm text-slate-600 leading-relaxed mb-4">{product.desc}</p>

      {product.highlight && (
        <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-100 px-3.5 py-2.5 mb-5">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-[12.5px] text-emerald-800 leading-relaxed">{product.highlight}</p>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {rows.map(r => (
          <div key={r.label} className="flex items-center gap-3 px-4 py-3">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <r.icon className="w-4 h-4" />
            </div>
            <span className="text-[12.5px] font-bold text-slate-500 w-28 shrink-0">{r.label}</span>
            <span className="text-[12.5px] font-black text-slate-800">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PackagingPopup({ product, onClose }: { product: OurProduct; onClose: () => void }) {
  const images = (product.packagingImages ?? []).map(p =>
    typeof p === 'string' ? { src: p, label: undefined as string | undefined } : p);
  const packSizes = PACK_SIZES[product.label] ?? [];
  const hasVariant = packSizes.some(p => p.variant);
  const hasWeight = packSizes.some(p => p.weight);
  const hasPrice = packSizes.some(p => p.price);
  const hasUnits = packSizes.some(p => p.unitsPerCase);
  // Every column shows up only when at least one row of THIS product
  // actually carries it — Royal Zahidi Dates names pack designs but has no
  // price; the green tea chart has a price but no case count; the
  // Vermicelli chart names packs by price and case count with no gram
  // weight at all. Literal class strings, not interpolated — Tailwind's
  // static scan can't see a computed `grid-cols-${n}` and would drop the
  // rule entirely.
  const packColCount = [hasVariant, hasWeight, hasPrice, hasUnits].filter(Boolean).length;
  const packGridCols = packColCount === 4 ? 'grid-cols-4' : packColCount === 3 ? 'grid-cols-3'
    : packColCount === 2 ? 'grid-cols-2' : 'grid-cols-1';
  const [slide, setSlide] = useState<'packaging' | 'details'>('packaging');
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="ih-palette-in w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <p className="text-base font-black text-slate-900">{product.label}</p>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Two slides, tab-switched — Packaging Types (real photography) and
            Product Details (sample spec sheet, see ProductDetailsSlide).
            Same active/inactive tab language as CelebrationsPopup's
            Birthdays/Anniversaries switcher elsewhere on this page. */}
        <div className="px-6 pt-4">
          <div className="inline-flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
            <button onClick={() => setSlide('packaging')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-black transition-all ${
                slide === 'packaging' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
              <Package className="w-3.5 h-3.5" />Packaging Types
            </button>
            <button onClick={() => setSlide('details')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-black transition-all ${
                slide === 'details' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
              <Info className="w-3.5 h-3.5" />Product Details
            </button>
          </div>
        </div>

        <div className="p-6">
          {slide === 'packaging' ? (
            images.length === 0 ? (
              <p className="text-center text-[13px] text-slate-400 py-6">Packaging details coming soon.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {images.map((img, i) => (
                    <div key={i} className={images.length === 1 ? 'sm:col-span-2' : ''}>
                      <ProductPhoto src={img.src} alt={img.label ?? `${product.label} packaging ${i + 1}`}
                        className="w-full h-80 object-contain rounded-xl bg-amber-50 ring-1 ring-black/5 p-3" />
                      {img.label && (
                        <p className="text-center text-[12px] font-black text-slate-600 mt-2">{img.label}</p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Variant / weight / price / units-per-case for every SKU,
                    when supplied (see PACK_SIZES) — the photo shows what
                    each pack looks like, this says what to actually order.
                    Columns adapt to what this product's rows actually
                    carry: Royal Zahidi Dates names six pack designs but no
                    price; Organic Honey has one design across seven priced
                    sizes. */}
                {packSizes.length > 0 && (
                  <div className="mt-5 rounded-xl border border-slate-200 overflow-hidden">
                    <div className={`grid ${packGridCols} bg-slate-50 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400`}>
                      {hasVariant && <span>Pack Design</span>}
                      {hasWeight && <span>Weight</span>}
                      {hasPrice && <span>MRP</span>}
                      {hasUnits && <span>Units / Case</span>}
                    </div>
                    <div className="divide-y divide-slate-100">
                      {packSizes.map((p, i) => (
                        <div key={i} className={`grid ${packGridCols} items-center px-4 py-2.5 text-[12.5px]`}>
                          {hasVariant && <span className="font-bold text-slate-600 pr-2">{p.variant ?? '—'}</span>}
                          {hasWeight && <span className="font-black text-slate-800">{p.weight ?? '—'}</span>}
                          {hasPrice && <span className="font-bold text-amber-600">{p.price ?? '—'}</span>}
                          {hasUnits && <span className="text-slate-500">{p.unitsPerCase ?? '—'}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          ) : (
            <ProductDetailsSlide product={product} />
          )}
        </div>
      </div>
    </div>
  );
}

/* "View all" popup for the New Joiners card — same fixed-overlay/backdrop
   pattern as PackagingPopup above, sized up (max-w-lg, bigger avatars) so
   the same sample rows read clearly at a glance rather than in the card's
   cramped two-column width. Still explicitly flagged as sample data, same
   caveat as the card itself. */
function NewJoinersPopup({ onClose }: { onClose: () => void }) {
  const { new_joiners: joiners, loading, has_data } = useCelebrations('all');
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="ih-palette-in w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <div>
            <p className="text-base font-black text-slate-900 flex items-center gap-2">
              <UserPlus className="w-4.5 h-4.5 text-amber-500" />New Joiners
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {loading ? 'Loading…'
                : `Joined in the last 30 days · ${joiners.length} ${joiners.length === 1 ? 'person' : 'people'}`}
            </p>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-2">
          {!loading && joiners.length === 0 && (
            <p className="text-sm text-slate-400 py-6 text-center">
              {has_data
                ? 'Nobody has joined in the last 30 days.'
                : 'No joining dates on record yet — run a Pocket HRMS sync from the admin console.'}
            </p>
          )}
          {/* Keyed by position, not name. At ~660 employees two people share a
              name sooner or later, and React silently drops the second row of
              a duplicated key - so the colleague whose name collided would
              just never appear on their own birthday. */}
          {joiners.map((j, i) => (
            <div key={`${j.name}-${i}`} className="flex items-center gap-4 rounded-xl hover:bg-slate-50 p-3 transition-colors">
              <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center flex-shrink-0 text-base font-black">
                {j.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800 truncate">{j.name}</p>
                <p className="text-[12px] text-slate-400">Joined on {j.date}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* "View all" popup for the Vacancies card — same pattern as
   NewJoinersPopup, with the opening-count badge scaled up to match, plus a
   second tab holding the full referral form (ReferralFormPopup.tsx) that
   the "Employee Referral Form" button switches into. */
const VACANCY_FUNCTIONS = ['Sales', 'Factory', 'HO'];
const vacFieldCls = 'w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-800 ' +
  'placeholder:text-slate-400 focus:outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10 transition-all';
const vacFieldLabelCls = 'block text-[11.5px] font-bold text-slate-600 mb-1.5';

/* "Confidential Vacancies" is a third tab, shown only to superadmins and to
   people granted it in the admin console. Its rows come from their own
   server read (useVacancies({ confidential: true })) and never appear in the
   ordinary list, the dashboard card, or the referral form's dropdown — so it
   has no referral banner, and anything added from it is filed confidential. */
function VacanciesPopup({ onClose, isSuperadmin = false, canViewConfidential = false, canReviewReferrals = false, initialTab = 'vacancies' }:
  { onClose: () => void; isSuperadmin?: boolean; canViewConfidential?: boolean; canReviewReferrals?: boolean; initialTab?: 'vacancies' | 'referral' }) {
  const [tab, setTab] = useState<'vacancies' | 'confidential' | 'referral' | 'received'>(initialTab);
  const [reviewToast, setReviewToast] = useState<{ t: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!reviewToast) return;
    const t = window.setTimeout(() => setReviewToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [reviewToast]);
  const open = useVacancies();
  const secret = useVacancies({ confidential: true, enabled: canViewConfidential });
  const isConfidential = tab === 'confidential';
  // Whichever list the tab is showing; the referral tab keeps the ordinary one.
  const { vacancies, loading, addVacancy, setVacancyStatus } = isConfidential ? secret : open;
  const [addVacancyOpen, setAddVacancyOpen] = useState(false);
  const [newType, setNewType] = useState<'New' | 'Replacement'>('New');
  const [error, setError] = useState('');
  // What the server said about the last submission — whether it went live or
  // went into the approval queue depends on who is adding it, so the message
  // comes back from the server rather than being decided here.
  const [notice, setNotice] = useState('');

  async function handleAddVacancy(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? '').trim();
    const title = get('title'), location = get('location');
    if (!title || !location) return;

    setError('');
    try {
      const created = await addVacancy({
        title, function: get('function'), department: get('department'),
        grade: get('grade'), location, state: get('state'),
        reportingManager: get('reportingManager'), type: newType,
        experience: get('experience'), education: get('education'),
      });
      setNotice(created.message || '');
      setAddVacancyOpen(false);
      setNewType('New');
      e.currentTarget.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the vacancy.');
    }
  }

  // Closing a seat once it's filled — flips status rather than deleting the
  // row, so a closed position stays visible (greyed out) as a record instead
  // of just vanishing. Administrators only: closing one takes it off the
  // dashboard for the whole company, and the server enforces the same rule.
  async function toggleVacancyStatus(v: VacancyListing) {
    setError('');
    try {
      await setVacancyStatus(v.id, v.status === 'Active' ? 'Closed' : 'Active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the vacancy.');
    }
  }

  // Counts describe what the company can see. A pending row is visible to
  // its own submitter, so counting it here would tell them there is one more
  // open position than anyone else can find.
  const live = vacancies.filter(v => v.moderationStatus === 'approved');
  const awaiting = vacancies.filter(v => v.moderationStatus === 'pending');
  const openCount = live.filter(v => v.status === 'Active').length;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className={`ih-palette-in w-full max-h-[88vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-black/5
          transition-[max-width] ${tab === 'received' ? 'max-w-6xl' : tab === 'referral' ? 'max-w-4xl' : 'max-w-3xl'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <div>
            <p className="text-base font-black text-slate-900 flex items-center gap-2">
              <Briefcase className="w-4.5 h-4.5 text-amber-500" />Vacancies
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tab === 'received' ? 'Every referral submitted — visible only to people HR access was given to.'
                : tab === 'referral' ? 'Refer a candidate and help us build a stronger team.'
                : isConfidential ? `${openCount} open confidential position${openCount === 1 ? '' : 's'}`
                : `${openCount} open positions across the current hiring plan`}
            </p>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 border-b border-slate-100">
          <div className="flex items-center gap-5">
            {([
              { id: 'vacancies' as const, label: 'Available Vacancies', show: true },
              { id: 'confidential' as const, label: 'Confidential Vacancies', show: canViewConfidential },
              { id: 'referral' as const, label: 'Referral Form', show: true },
              { id: 'received' as const, label: 'Referrals Received', show: canReviewReferrals },
            ]).filter(t => t.show).map(t => (
              <button key={t.id} onClick={() => { setTab(t.id); setError(''); setNotice(''); }}
                className={`py-3 text-[12.5px] font-black border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                  tab === t.id
                    ? (t.id === 'confidential' ? 'text-rose-600 border-rose-500' : 'text-amber-600 border-amber-500')
                    : 'text-slate-400 border-transparent hover:text-slate-600'}`}>
                {(t.id === 'confidential' || t.id === 'received') && <Lock className="w-3.5 h-3.5" />}
                {t.label}
              </button>
            ))}
          </div>
          {tab !== 'referral' && tab !== 'received' && (
            <button onClick={() => setAddVacancyOpen(true)}
              className="ih-sheen flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600
                text-white text-[11.5px] font-black shadow-sm transition-colors shrink-0">
              <Plus className="w-3.5 h-3.5" />Add Vacancy
            </button>
          )}
        </div>

        {tab === 'received' ? (
          <div className="p-6">
            {reviewToast && (
              <p className={`mb-4 rounded-xl border px-4 py-2.5 text-[12.5px] font-bold ${reviewToast.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>{reviewToast.t}</p>
            )}
            <ReferralsTab onToast={setReviewToast} />
          </div>
        ) : tab !== 'referral' ? (
          <div className="p-6">
            {isConfidential && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-100 px-4 py-3 text-[12px] text-rose-800 font-semibold mb-4">
                <Lock className="w-4 h-4 shrink-0 mt-px" />
                <span>
                  Confidential — visible only to administrators and people they have given access to.
                  These positions are not on the dashboard and not in the referral form.
                </span>
              </div>
            )}
            {isConfidential && !loading && vacancies.length === 0 && (
              <p className="text-center text-sm text-slate-400 py-10">
                No confidential vacancies yet. Use <span className="font-bold text-slate-500">Add Vacancy</span> to file one.
              </p>
            )}
            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-100 px-4 py-3 text-[12.5px] text-rose-700 font-semibold mb-4">
                <XCircle className="w-4 h-4 shrink-0" />{error}
              </div>
            )}
            {notice && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 text-[12.5px] text-amber-800 font-semibold mb-4">
                <Clock className="w-4 h-4 shrink-0 mt-px" />
                <span className="flex-1">{notice}</span>
                <button type="button" onClick={() => setNotice('')} title="Dismiss"
                  className="shrink-0 text-amber-500 hover:text-amber-700"><X className="w-3.5 h-3.5" /></button>
              </div>
            )}
            {isSuperadmin && awaiting.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl bg-sky-50 border border-sky-100 px-4 py-3 text-[12.5px] text-sky-800 font-semibold mb-4">
                <Clock className="w-4 h-4 shrink-0" />
                {awaiting.length} vacanc{awaiting.length === 1 ? 'y is' : 'ies are'} waiting for your approval — review {awaiting.length === 1 ? 'it' : 'them'} in Admin Console › Dashboard Content.
              </div>
            )}
            {loading && (
              <p className="text-center text-sm text-slate-400 py-16">Loading vacancies…</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {!loading && [...vacancies]
                .sort((a, b) => Number(a.status !== 'Active') - Number(b.status !== 'Active'))
                // Closed positions are not shown - only what is open (and, to
                // its submitter and admins, what is still awaiting approval).
                .filter(v => v.status === 'Active' || v.moderationStatus !== 'approved')
                .map(v => {
                const closed = v.status !== 'Active';
                const pending = v.moderationStatus === 'pending';
                const rejected = v.moderationStatus === 'rejected';
                return (
                  <div key={v.id}
                    className={`rounded-xl border transition-all p-3.5 ${
                      pending ? 'border-amber-200 bg-amber-50/40 border-dashed'
                        : rejected ? 'border-rose-100 bg-rose-50/40'
                        : closed ? 'border-slate-100 bg-slate-50/60 opacity-70'
                        : 'border-slate-200 hover:border-amber-300 hover:shadow-sm'}`}>
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className={`text-[13px] font-black leading-tight ${closed && !pending ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-800'}`}>
                        {v.title}
                      </p>
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ring-1 flex-shrink-0 ${
                        pending ? 'text-amber-700 bg-amber-100 ring-amber-200'
                          : rejected ? 'text-rose-600 bg-rose-50 ring-rose-200'
                          : closed ? 'text-slate-400 bg-slate-100 ring-slate-200'
                          : 'text-emerald-600 bg-emerald-50 ring-emerald-200'}`}>
                        {pending ? 'Awaiting approval' : rejected ? 'Not approved' : v.status}
                      </span>
                    </div>
                    {/* Only ever shown to the submitter and to administrators —
                        the server does not send these rows to anyone else. */}
                    {pending && (
                      <p className="text-[10px] text-amber-700 font-bold mb-1.5">
                        {v.isMine ? 'Your submission — visible only to you until an administrator approves it.'
                          : `Submitted by ${v.submittedBy} · not yet on the dashboard`}
                      </p>
                    )}
                    {rejected && v.reviewNote && (
                      <p className="text-[10px] text-rose-600 font-bold mb-1.5">Not approved: {v.reviewNote}</p>
                    )}
                    <p className="text-[10.5px] text-slate-400 font-semibold mb-2 truncate">{v.department} · {v.function}</p>
                    <div className="flex items-center gap-1.5 text-[11.5px] text-slate-600 font-bold mb-2">
                      <MapPin className="w-3 h-3 text-amber-500 flex-shrink-0" />{v.location}, {v.state}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-50 ring-1 ring-slate-100 text-[10px] font-bold text-slate-500">
                        Grade {v.grade}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded-md ring-1 text-[10px] font-bold
                        ${v.type === 'New' ? 'bg-sky-50 ring-sky-100 text-sky-600' : 'bg-amber-50 ring-amber-100 text-amber-600'}`}>
                        {v.type}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-50 ring-1 ring-slate-100 text-[10px] font-bold text-slate-500">
                        {v.experience}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-400 truncate" title={v.education}>{v.education}</p>
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      {/* Who a role reports to is not shown on the card. */}
                      <span />
                      {(isSuperadmin || isConfidential) && !pending && !rejected && (
                        <button type="button" onClick={() => toggleVacancyStatus(v)}
                          title={closed ? 'Reopen this vacancy' : 'Mark this vacancy as closed/filled'}
                          className={`flex items-center gap-1 text-[10px] font-black shrink-0 transition-colors ${
                            closed ? 'text-emerald-600 hover:text-emerald-700' : 'text-rose-500 hover:text-rose-600'}`}>
                          {closed ? <RotateCcw className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          {closed ? 'Reopen Vacancy' : 'Close Vacancy'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Referral CTA — every open role is a reminder that referrals are
                how most of these seats get filled. Not on the confidential
                tab: those positions are not open to referrals. */}
            {!isConfidential && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-100 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                  <Heart className="w-4 h-4 text-amber-600" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-black text-slate-800 leading-tight">Help us grow our team!</p>
                  <p className="text-[11.5px] text-slate-500 leading-tight mt-0.5">
                    Refer a talented friend or colleague and be a part of our success story.
                  </p>
                </div>
              </div>
              <button onClick={() => setTab('referral')}
                className="ih-sheen flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600
                text-white text-[12.5px] font-black shrink-0 shadow-sm transition-colors">
                <Send className="w-3.5 h-3.5" />Employee Referral Form
              </button>
            </div>
            )}
          </div>
        ) : (
          <ReferralForm onCancel={() => setTab('vacancies')} vacancies={vacancies} />
        )}
      </div>

      {/* Add Vacancy — POSTs to the real `vacancies` Django app via
          useVacancies(); the new row comes back with a real id and is
          merged into local state immediately, so it survives a reload. */}
      {addVacancyOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center px-4"
          onClick={() => setAddVacancyOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" />
          <form onClick={e => e.stopPropagation()} onSubmit={handleAddVacancy}
            className="ih-pop-in relative w-full max-w-md max-h-[85vh] overflow-y-auto ih-scroll-clean flex flex-col
                       rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
              <p className="text-[14px] font-black text-slate-900 flex items-center gap-2">
                {isConfidential
                  ? <><Lock className="w-4 h-4 text-rose-500" />Add Confidential Vacancy</>
                  : <><Briefcase className="w-4 h-4 text-amber-500" />Add Vacancy</>}
              </p>
              <button type="button" onClick={() => setAddVacancyOpen(false)} title="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className={vacFieldLabelCls}>Position Title <span className="text-rose-500">*</span></label>
                <input name="title" required placeholder="e.g. Territory Sales Executive" className={vacFieldCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={vacFieldLabelCls}>Function <span className="text-rose-500">*</span></label>
                  <select name="function" required defaultValue="" className={vacFieldCls}>
                    <option value="" disabled>Select function</option>
                    {VACANCY_FUNCTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
                <div>
                  <label className={vacFieldLabelCls}>Department <span className="text-rose-500">*</span></label>
                  <input name="department" required placeholder="e.g. SALES (GT)" className={vacFieldCls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={vacFieldLabelCls}>HQ Location <span className="text-rose-500">*</span></label>
                  <input name="location" required placeholder="e.g. Jaipur" className={vacFieldCls} />
                </div>
                <div>
                  <label className={vacFieldLabelCls}>State <span className="text-rose-500">*</span></label>
                  <input name="state" required placeholder="e.g. Rajasthan" className={vacFieldCls} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={vacFieldLabelCls}>Grade</label>
                  <input name="grade" placeholder="e.g. O4" className={vacFieldCls} />
                </div>
                <div>
                  <label className={vacFieldLabelCls}>Experience</label>
                  <input name="experience" placeholder="e.g. 2-6 Yrs" className={vacFieldCls} />
                </div>
              </div>
              <div>
                <label className={vacFieldLabelCls}>Reporting Manager</label>
                <input name="reportingManager" placeholder="Enter reporting manager name" className={vacFieldCls} />
              </div>
              <div>
                <label className={vacFieldLabelCls}>Education Required</label>
                <input name="education" placeholder="e.g. Graduate" className={vacFieldCls} />
              </div>
              <div>
                <label className={vacFieldLabelCls}>Opening Type</label>
                <div className="flex gap-2">
                  {(['New', 'Replacement'] as const).map(t => (
                    <button key={t} type="button" onClick={() => setNewType(t)}
                      className={`flex-1 px-3 py-2 rounded-lg border text-[12px] font-bold transition-all ${
                        newType === t ? 'text-amber-700 border-amber-300 bg-amber-50' : 'text-slate-500 border-slate-200 bg-white hover:border-slate-300'}`}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-4 border-t border-slate-100 bg-slate-50">
              <button type="button" onClick={() => setAddVacancyOpen(false)}
                className="px-4 py-2.5 rounded-xl text-slate-500 hover:bg-slate-100 text-[13px] font-bold transition-all">
                Cancel
              </button>
              <button type="submit"
                className="ih-sheen inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600
                           hover:from-amber-600 hover:to-orange-700 text-white text-[13px] font-black shadow-md shadow-amber-200 transition-all">
                <Plus className="w-4 h-4" />Add Vacancy
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* "View all" popup for the Announcements card — same pattern as
   NewJoinersPopup/VacanciesPopup, with each row's icon tile carrying the
   announcement's own icon instead of initials. */
/* ── Daily News ─────────────────────────────────────────────
   Industry and company stories, curated in Admin Console › Dashboard Content.

   Two decisions worth keeping: a story with no picture gets a tinted panel
   with its category on it rather than a grey box or a stretched placeholder,
   because most stories will not have one; and every card shows its age, not
   its date, so a strip that has stopped moving says so in its own words
   instead of quietly sitting there under "latest updates". ──────────── */
/* One card, two placements: fixed width in the sliding strip, full width in
   the View all grid. Keeping a single design means the popup is recognisably
   the same feature rather than a second, plainer list of the same stories.

   The silhouette is the same whether or not a story has a picture, which most
   do not — Google News carries none. With one, the header is the photograph;
   without, it is a wash in the category's colour carrying its mark. Neither
   reads as the other's fallback. */
function NewsCard({ article, wide = false }: { article: NewsArticle; wide?: boolean }) {
  const [broken, setBroken] = useState(false);
  const look = newsTile(article.category);
  const Glyph = NEWS_ICON[article.category] ?? Newspaper;
  const hasImage = !!article.image && !broken;

  const body = (
    <>
      <div className="relative h-[68px] shrink-0 overflow-hidden">
        {hasImage ? (
          <>
            <img src={article.image} alt="" loading="lazy" onError={() => setBroken(true)}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <span className="absolute inset-0 bg-gradient-to-t from-white via-white/10 to-transparent" />
          </>
        ) : (
          <>
            <span className={`absolute inset-0 bg-gradient-to-br ${look.wash}`} />
            {/* An oversized, clipped mark reads as texture rather than as a
                picture that failed to load. */}
            <Glyph className={`absolute -right-3 -top-2 w-20 h-20 ${look.mark} opacity-[0.13]`} />
            <Glyph className={`absolute left-3.5 top-3.5 w-5 h-5 ${look.mark} opacity-80`} />
          </>
        )}
        <span className={`absolute left-3.5 bottom-2 px-2 py-0.5 rounded-full bg-white/90 backdrop-blur-sm
                          text-[9.5px] font-black ring-1 ${newsTagStyle(article.category)}`}>
          {article.categoryLabel}
        </span>
      </div>

      <div className="flex flex-col flex-1 px-3.5 pt-2.5 pb-3">
        <p className={`font-black text-slate-900 leading-snug group-hover:text-amber-700
                       transition-colors ${wide ? 'text-[14px] line-clamp-2' : 'text-[13px] line-clamp-3'}`}>
          {article.title}
        </p>

        {/* Only when it says something the headline did not — the fetcher
            drops the ones that merely repeat it. */}
        {article.summary && (
          <p className="text-[11.5px] text-slate-400 leading-relaxed mt-1.5 line-clamp-2">
            {article.summary}
          </p>
        )}

        <div className="flex items-center gap-1.5 mt-auto pt-2.5 text-[10.5px] font-bold text-slate-400">
          <Clock className="w-3 h-3 shrink-0" />
          <span className="shrink-0">{newsAge(article.publishedOn)}</span>
          {article.sourceName && (
            <>
              <span className="text-slate-300">&middot;</span>
              <span className="truncate min-w-0">{article.sourceName}</span>
            </>
          )}
        </div>
      </div>
    </>
  );

  /* ih-lift and ih-neon are the dashboard's own hover language, borrowed from
     the tool cards so this section behaves like the rest of the page. The glow
     is the category's, so the colour means something. */
  const shell = 'ih-lift ih-neon ih-sheen group relative flex flex-col text-left rounded-2xl bg-white ' +
                'border border-slate-200/80 shadow-sm overflow-hidden ' +
                (wide ? 'w-full' : 'w-[252px] sm:w-[268px] shrink-0');
  const style = { ['--ih-neon' as string]: look.glow, ['--ih-lift' as string]: look.glow } as any;

  if (!article.sourceUrl) return <div className={shell} style={style}>{body}</div>;
  return (
    <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer"
      className={shell} style={style}>{body}</a>
  );
}

function DailyNewsSection({ onViewAll }: { onViewAll: () => void }) {
  const { news, loading } = useNews('strip');
  const live = news.filter(n => n.moderationStatus === 'approved');

  // Nothing published yet: the section stays out of the page entirely rather
  // than sitting there as an empty frame under a heading.
  if (!loading && live.length === 0) return null;

  /* Duplicated back-to-back so ihTicker's translateX(-50%) loops with no
     visible seam -- the same technique as the product strip in the hero. The
     track pauses on hover, which here is not a nicety: every card is a link,
     and a link you have to chase is a link nobody follows.

     Below four stories the doubled track is narrower than the container, so
     translateX(-50%) would drag a visible gap across the row. Too few to
     scroll is also too few to need scrolling, so those just sit in a grid. */
  const slides = live.length >= 4;
  const lane = slides ? [...live, ...live] : live;

  return (
    <section id="daily-news" className="scroll-mt-20">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500
                           flex items-center justify-center shadow-md shrink-0">
            <Newspaper className="w-4.5 h-4.5 text-white" />
          </span>
          <div>
            <h2 className="text-sm font-black text-slate-900 uppercase tracking-widest">Daily News</h2>
            <p className="text-[12px] text-slate-400 mt-0.5">Latest updates on APIS products &amp; the industry</p>
          </div>
        </div>
        <button onClick={onViewAll}
          className="inline-flex items-center gap-1 text-[11.5px] font-black text-amber-600
                     hover:text-amber-700 transition-colors">
          View all <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="rounded-xl bg-white border border-slate-200 p-3 shadow-sm">
              <div className="w-8 h-8 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-3 rounded bg-slate-100 animate-pulse mt-3" />
              <div className="h-3 rounded bg-slate-100 animate-pulse mt-1.5" />
              <div className="h-3 rounded bg-slate-100 animate-pulse mt-1.5 w-2/3" />
            </div>
          ))}
        </div>
      ) : (
        /* Faded at both edges so cards enter and leave rather than being cut
           off mid-word at the container border. */
        <div className={slides
          ? 'ih-ticker-track relative overflow-hidden ' +
            '[mask-image:linear-gradient(to_right,transparent,black_3%,black_97%,transparent)]'
          : ''}>
          <div className={slides
            /* py-3, not py-1: the track clips (overflow-hidden, for the
               loop) and the cards lift 4px on hover with a soft shadow under
               them. Too little room and the hover state is sheared off. */
            ? 'ih-ticker flex items-stretch gap-4 w-max py-3'
            : 'flex items-stretch gap-4 flex-wrap py-3'}
            style={slides ? { animationDuration: `${Math.max(28, live.length * 9)}s` } : undefined}>
            {lane.map((n, i) => <NewsCard key={`${n.id}-${i}`} article={n} />)}
          </div>
        </div>
      )}
    </section>
  );
}

function DailyNewsPopup({ onClose }: { onClose: () => void }) {
  const { news, loading } = useNews('all');
  const [cat, setCat] = useState('All');

  const live = news.filter(n => n.moderationStatus === 'approved');
  const categories = ['All', ...Array.from(new Set(live.map(n => n.categoryLabel)))];
  const shown = cat === 'All' ? live : live.filter(n => n.categoryLabel === cat);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="ih-palette-in w-full max-w-5xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="sticky top-0 z-10 px-6 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500
                               flex items-center justify-center shadow-md shrink-0">
                <Newspaper className="w-4 h-4 text-white" />
              </span>
              <div>
              <p className="text-base font-black text-slate-900 leading-none">Daily News</p>
              <p className="text-[11px] text-slate-400 mt-1">
                {loading ? 'Loading…'
                  : live.length ? `${live.length} ${live.length === 1 ? 'story' : 'stories'}`
                  : 'Nothing published yet'}
              </p>
              </div>
            </div>
            <button onClick={onClose} title="Close"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
              <X className="w-5 h-5" />
            </button>
          </div>
          {categories.length > 2 && (
            <div className="flex items-center gap-2 flex-wrap mt-3">
              {categories.map(c => (
                <button key={c} onClick={() => setCat(c)}
                  className={`px-3 py-1 rounded-full text-[10.5px] font-black transition-all ${
                    cat === c ? 'bg-amber-500 text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600'}`}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 sm:p-6">
          {!loading && shown.length === 0 && (
            <div className="text-center py-12">
              <Newspaper className="w-8 h-8 text-slate-200 mx-auto" />
              <p className="text-sm text-slate-400 font-semibold mt-3">
                Nothing here yet.
              </p>
              <p className="text-[12px] text-slate-400 mt-1">
                Stories arrive from the feeds set up in Admin Console &rsaquo; Dashboard Content.
              </p>
            </div>
          )}

          {/* The same card as the strip, at full width. One design in both
              places, so this reads as more of the same feature rather than a
              second, plainer list of the same stories. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shown.map(n => <NewsCard key={n.id} article={n} wide />)}
          </div>
        </div>
      </div>
    </div>
  );
}

function AnnouncementsPopup({ onClose }: { onClose: () => void }) {
  const { announcements, loading } = useAnnouncements();
  /* A new-release document opens in the read-only reader, over this popup,
     never as a file in a new tab. */
  const [reading, setReading] = useState<ReaderDoc | null>(null);
  return (
    <>
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="ih-palette-in w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <div>
            <p className="text-base font-black text-slate-900 flex items-center gap-2">
              <Megaphone className="w-4.5 h-4.5 text-amber-500" />Announcements
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {loading ? 'Loading…'
                : announcements.length ? `${announcements.length} ${announcements.length === 1 ? 'item' : 'items'} · notices from HR and new document releases`
                : 'Nothing posted yet'}
            </p>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-2">
          {!loading && announcements.length === 0 && (
            <p className="text-center text-sm text-slate-400 py-10">
              No announcements yet. HR posts these from Admin Console.
            </p>
          )}
          {announcements.map(a => {
            const Icon = a.icon;
            const Row = a.href ? 'button' : 'div';
            return (
              <Row key={a.key}
                {...(a.href ? { type: 'button' as const, onClick: () => setReading({ title: a.title, file: a.href! }) } : {})}
                className="w-full text-left flex items-start gap-4 rounded-xl hover:bg-slate-50 p-3 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-5 h-5 text-amber-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-800 leading-snug">
                    {a.title}
                    {a.newRelease && <span className="text-rose-600 font-black"> (New release)</span>}
                  </p>
                  <p className="text-[12px] text-slate-400 leading-snug mt-0.5">{a.body}</p>
                  <p className="text-[11px] font-bold text-slate-300 mt-1.5">{a.date}</p>
                </div>
              </Row>
            );
          })}
        </div>
      </div>
    </div>
    {reading && <DocumentReader key={reading.file} doc={reading} onClose={() => setReading(null)} />}
    </>
  );
}

/* "View all" popup for the Birthdays/Anniversaries card — same pattern as
   NewJoinersPopup, plus its own copy of the card's tab switcher (opens on
   whichever tab was active on the card, but can be flipped independently
   inside the popup). */
function CelebrationsPopup({ initialTab, onClose }: { initialTab: 'birthdays' | 'anniversaries'; onClose: () => void }) {
  const [tab, setTab] = useState(initialTab);
  const { birthdays, anniversaries, loading, has_data } = useCelebrations('all');
  const rows = tab === 'birthdays' ? birthdays : anniversaries;
  const label = tab === 'birthdays' ? 'birthdays' : 'anniversaries';
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        className="ih-palette-in w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 bg-white/95 backdrop-blur-sm">
          <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
            <button onClick={() => setTab('birthdays')}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-[12px] font-black transition-all ${
                tab === 'birthdays' ? 'bg-white text-amber-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
              <Heart className="w-3.5 h-3.5" />Birthdays
            </button>
            <button onClick={() => setTab('anniversaries')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-black transition-all ${
                tab === 'anniversaries' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
              Anniversaries
            </button>
          </div>
          <button onClick={onClose} title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="px-6 pt-3 text-[11px] text-slate-400">
          {loading ? 'Loading…' : !has_data ? 'Employee directory not synced yet'
            : `Rest of this month · ${rows.length} ${label}`}
        </p>
        <div className="p-6 pt-3 space-y-2">
          {/* "Nothing this month" and "the directory has never been synced"
              look identical and mean opposite things - the server sends
              has_data so the two can be told apart rather than a blank
              month being read as a broken page. */}
          {!loading && rows.length === 0 && (
            <p className="text-sm text-slate-400 py-6 text-center">
              {has_data
                ? `No more ${label} left this month.`
                : 'No dates of birth or joining on record yet — run a Pocket HRMS sync from the admin console.'}
            </p>
          )}
          {rows.map((p, i) => (
            <div key={`${p.name}-${i}`} className="flex items-center gap-4 rounded-xl hover:bg-slate-50 p-3 transition-colors">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 text-base font-black
                               ${tab === 'birthdays' ? 'bg-amber-50 text-amber-500' : 'bg-orange-50 text-orange-600'}`}>
                {p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800 truncate">{p.name}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {p.years != null && (
                    <span className="font-bold text-orange-600">
                      {p.years} {p.years === 1 ? 'year' : 'years'}
                      {p.department ? ' · ' : ''}
                    </span>
                  )}
                  {p.department}
                </p>
              </div>
              <span className="text-[12px] font-bold text-slate-400 flex-shrink-0">{p.date}</span>
              <WishButton person={p} size="md"
                occasion={tab === 'birthdays' ? 'birthday' : 'anniversary'} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── drifting particle field, same technique as the AdminPulse login ─────
   Lazy useState initialiser (not useRef(expr)) so the random positions are
   generated exactly once — useRef's argument is re-evaluated on every render
   even though only the first value is ever kept. */
function Particles() {
  const [pts] = useState(() =>
    Array.from({ length: 20 }, () => ({
      l: Math.random() * 100, s: 2 + Math.random() * 3,
      d: Math.random() * 14, dur: 14 + Math.random() * 16, o: 0.1 + Math.random() * 0.25,
    }))
  );
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
      {pts.map((p, i) => (
        <span key={i} className="ih-particle absolute rounded-full bg-white"
          style={{ left: `${p.l}%`, bottom: '-6%', width: p.s, height: p.s, opacity: p.o,
                   boxShadow: '0 0 8px rgba(255,255,255,.7)',
                   animationDuration: `${p.dur}s`, animationDelay: `${p.d}s` }} />
      ))}
    </div>
  );
}

/** Hides the shell's outer scrollbar while mounted: the home page's two
 *  columns carry their own on wide screens, so the outer one has nothing to do. */
function HideOuterScrollbar() {
  useHideScrollRail();
  return null;
}

export function IntranetHomePage({ onNavigate, allowedApps, isSuperadmin, canViewConfidentialVacancies, canReviewReferrals, userName }: IntranetHomePageProps) {
  /* Birthdays, anniversaries and new joiners, live from the employee master.
     Only currently-employed people; the server enforces that. */
  const cel = useCelebrations();
  /* Wishes that have arrived for ME today, and whether today is my own
     birthday or anniversary. Empty on all but one or two days a year, which
     is why the banner below renders nothing at all the rest of the time. */
  const myWishes = useMyWishes();
  const [myWishesOpen, setMyWishesOpen] = useState(false);
  const vac = useVacancies();
  const vacSummary = summarizeVacancies(vac.vacancies);
  const liveVacancyCount = vac.vacancies.filter(
    v => v.moderationStatus === 'approved' && v.status === 'Active').length;
  /* Live BSE price for the banner; server-cached, so this is cheap. */
  const ticker = useTicker();

  /* Every card on this page used to render for every signed-in person,
   * whatever the admin console said they could open — clicking a card was
   * the only place permission was ever checked, and even then only App.tsx's
   * route guard caught it. That made a grant invisible: the dashboard looked
   * identical before and after, so "I gave her access" and "nothing changed
   * on her screen" were both true at once.
   *
   * VISIBLE_TOOLS is what every list on this page reads from instead of the
   * raw QUICK_ACCESS export. */
  const VISIBLE_TOOLS = useMemo(
    () => (isSuperadmin || !allowedApps
      ? QUICK_ACCESS
      : QUICK_ACCESS.filter(t => allowedApps.includes(t.id))),
    [allowedApps, isSuperadmin],
  );
  // Top-level hero carousel: slide 0 is the "Our Products" showcase, with
  // its own continuously-sliding product strip; the next LEADERSHIP_SLIDES
  // are the leadership profiles; then the "Everything You Need, One Place"
  // tools showcase; the last slide is "APIS at AmbitionBox".
  const toolsSlide = 1 + LEADERSHIP_SLIDES.length;
  const heroSlideCount = toolsSlide + 2;
  const [heroSlide, setHeroSlide] = useState(0);

  const recentEntries = useMemo(() => getRecentToolsWithTime(), []);
  const recentTools = recentEntries
    // A tool opened before access was revoked must not linger in "Recent".
    .map(r => ({ tool: VISIBLE_TOOLS.find(t => t.id === r.id), ts: r.ts }))
    .filter((x): x is { tool: typeof QUICK_ACCESS[number]; ts: number } => !!x.tool);

  const [category, setCategory] = useState<ToolCategoryFilter>('All');
  const [dense, setDense] = useState(true);
  const [openProduct, setOpenProduct] = useState<OurProduct | null>(null);
  const [openListPopup, setOpenListPopup] = useState<'joiners' | 'vacancies' | 'announcements' | 'celebrations' | 'news' | null>(null);
  const [celebrationTab, setCelebrationTab] = useState<'birthdays' | 'anniversaries'>('birthdays');
  const [vacancyTab, setVacancyTab] = useState<'vacancies' | 'referral'>('vacancies');
  /* Ask APIS: "see all openings", "refer someone", "see all products". */
  useAssistantIntent('home', action => {
    if (action === 'vacancies' || action === 'refer') {
      setVacancyTab(action === 'refer' ? 'referral' : 'vacancies');
      setOpenListPopup('vacancies');
    } else if (action === 'products') {
      setTimeout(() => document.getElementById('our-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  });
  const filteredTools = category === 'All' ? VISIBLE_TOOLS : VISIBLE_TOOLS.filter(t => t.category === category);

  const { announcements, loading: announcementsLoading } = useAnnouncements();
  /* A new-release document opened from the Announcements card — shown in
     the read-only reader, never as a file in a new tab. */
  const [readingAnnouncement, setReadingAnnouncement] = useState<ReaderDoc | null>(null);
  const [healthInsuranceOpen, setHealthInsuranceOpen] = useState(false);

  // Statewise holiday widget — APIS's own zones, now served from the
  // `noticeboard` app rather than a hard-coded array, so next year's circular
  // is a change an administrator makes rather than a deploy.
  const { zones } = useHolidayZones();
  const [holidayStateId, setHolidayStateId] = useState('');
  const [holidayWindowStart, setHolidayWindowStart] = useState(0);
  const HOLIDAY_CARD_COUNT = 3;
  const upcomingStateHolidays = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    // Falls back to the first zone until one is picked, and to nothing at all
    // while the zones are still loading.
    const group = zones.find(g => g.id === holidayStateId) ?? zones[0];
    if (!group) return [];
    return group.holidays
      .map(h => ({ ...h, dateObj: new Date(`${h.date}T00:00:00`) }))
      .filter(h => h.dateObj >= today)
      .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
  }, [holidayStateId, zones]);
  const visibleHolidays = upcomingStateHolidays.slice(holidayWindowStart, holidayWindowStart + HOLIDAY_CARD_COUNT);
  const [zoneMenuOpen, setZoneMenuOpen] = useState(false);
  const zoneMenuRef = useRef<HTMLDivElement>(null);

  // Wide screens: the centre column and the right rail scroll on their own,
  // each with its own scrollbar, so the rail (holidays, joiners, birthdays)
  // can be read without losing your place in the middle and vice versa.
  // Both are sized to whatever is left of the content area below the ticker;
  // under xl the rail is hidden and the page scrolls as one, as before.
  const colsRef = useRef<HTMLDivElement>(null);
  const [colH, setColH] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = colsRef.current;
      if (!el || window.innerWidth < 1280) { setColH(null); return; }
      const scroller = el.parentElement?.closest('.overflow-y-auto') as HTMLElement | null;
      const box = scroller ? scroller.getBoundingClientRect() : { top: 0 };
      const height = scroller ? scroller.clientHeight : window.innerHeight;
      const top = el.getBoundingClientRect().top - box.top + (scroller?.scrollTop ?? 0);
      // 20px + 20px: the container's own top and bottom padding (py-5);
      // then the footer below it, a fixed 40px strip in this layout.
      setColH(Math.max(420, Math.floor(height - top - 40 - 40)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const siteFooter = (
    <footer className={`border-t border-slate-200 text-center ${colH != null ? 'h-10 flex items-center justify-center' : 'py-5'}`}>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
        APIS India Limited · Internal Tools Platform
      </p>
    </footer>
  );
  useEffect(() => {
    if (!zoneMenuOpen) return;
    const h = (e: MouseEvent) => { if (zoneMenuRef.current && !zoneMenuRef.current.contains(e.target as Node)) setZoneMenuOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [zoneMenuOpen]);
  /* Undefined until the zones arrive — the list is fetched, so the first
     render has none. Typed as possibly-missing because it genuinely is; the
     picker renders a placeholder rather than reading .label off nothing. */
  const selectedZone: StateHolidayGroup | undefined =
    zones.find(g => g.id === holidayStateId) ?? zones[0];


  const [factIndex, setFactIndex] = useState(0);
  const [milestoneIndex, setMilestoneIndex] = useState(0);

  useEffect(() => {
    if (heroSlideCount < 2) return;
    const iv = setInterval(() => setHeroSlide(s => (s + 1) % heroSlideCount), 7000);
    return () => clearInterval(iv);
  }, [heroSlideCount]);
  useEffect(() => {
    const iv = setInterval(() => setFactIndex(i => (i + 1) % DID_YOU_KNOW.length), 5000);
    return () => clearInterval(iv);
  }, []);
  // Switching state resets the card window rather than leaving it stranded
  // past the end of a shorter zone's list.
  useEffect(() => { setHolidayWindowStart(0); }, [holidayStateId]);
  useEffect(() => {
    if (COMPANY_MILESTONES.length < 2) return;
    const iv = setInterval(() => setMilestoneIndex(i => (i + 1) % COMPANY_MILESTONES.length), 5000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="contents">
        {/* Ambient aurora wash behind the whole dashboard — the page is never
            completely static, even when nothing is loading or hovered. */}
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="ih-aurora absolute -top-40 -left-40 w-[38rem] h-[38rem] rounded-full bg-cyan-300/25 blur-[130px]" />
          <div className="ih-aurora absolute top-1/3 -right-40 w-[34rem] h-[34rem] rounded-full bg-violet-300/25 blur-[130px]" style={{ animationDelay: '6s' }} />
          <div className="ih-aurora absolute -bottom-40 left-1/3 w-[30rem] h-[30rem] rounded-full bg-amber-300/20 blur-[130px]" style={{ animationDelay: '12s' }} />
        </div>

        {/* BSE quote + tagline ticker — continuously auto-scrolling strip
            above the hero, same marquee technique (.ih-ticker, pauses on
            hover) as the product strip further down. The one segment is
            repeated several times before being duplicated for the loop, so
            there's no gap even on very wide screens. */}
        {/* sticky: pinned under the header however far the page scrolls. z-20,
            under the header's z-30: its popovers (the daily quote) drop down
            over this strip and must be drawn on top of it. */}
        <div className="ih-ticker-track sticky top-0 z-20 overflow-hidden bg-white border-b border-amber-100 py-2 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
          <div className="ih-ticker flex items-center w-max whitespace-nowrap" style={{ animationDuration: '75s' }}>
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="flex items-center gap-2.5 px-6 shrink-0">
                {/* A down day is red with the arrow the other way up. Painting
                    every movement green was fine while the number never moved. */}
                {ticker.quote && (ticker.trend_up
                  ? <TrendingUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  : <TrendingDown className="w-3.5 h-3.5 text-rose-500 shrink-0" />)}
                {ticker.quote && (
                  <>
                    <span className="text-[12px] font-bold text-slate-700">{ticker.quote}</span>
                    <span className={`text-[12px] font-black ${ticker.trend_up ? 'text-emerald-600' : 'text-rose-600'}`}>
                      ({ticker.change_pct})
                    </span>
                    {/* Says so rather than passing an old price off as today's. */}
                    {ticker.stale && (
                      <span className="text-[10px] font-bold text-slate-400">last known</span>
                    )}
                    <span className="text-amber-300">|</span>
                  </>
                )}
                <span className="text-[12px] text-slate-500">{ticker.tagline}</span>
                <span className="text-amber-300">•</span>
              </div>
            ))}
          </div>
        </div>

        {colH != null && <HideOuterScrollbar />}
        <div ref={colsRef} className="relative max-w-[1600px] mx-auto px-6 py-5 flex gap-5 items-start">
          {/* ── Center column ──────────────────────────────────────────────── */}
          <div className={`flex-1 min-w-0 space-y-6 ${colH != null ? 'ih-scroll-thin overflow-x-hidden pr-3 pb-2' : ''}`}
            style={colH != null ? { height: colH } : undefined}>
            {/* Your own birthday or work anniversary, and the wishes your
                colleagues have sent for it. Renders nothing on all but one or
                two days a year — the server only reports an occasion that is
                TODAY, and the wishes it returns are only ever today's, which
                is also why they clear themselves overnight. */}
            <MyCelebrationBanner occasions={myWishes.myOccasions} wishes={myWishes.wishes}
              name={userName || ''} onOpen={() => { setMyWishesOpen(true); void myWishes.markSeen(); }} />

            {/* Hero product showcase — real APIS India product photography
                (sourced from apisindia.com); see OUR_PRODUCTS for which
                photos are still pending. */}
            <div className="relative rounded-[28px] overflow-hidden ih-reveal bg-slate-950" style={{ minHeight: 240 }}>
              <div className="ih-drift absolute -right-24 top-1/2 -translate-y-1/2 w-[42rem] h-[42rem] rounded-full bg-amber-500/25 blur-[110px]" />
              <div className="ih-aurora absolute -left-24 -bottom-24 w-[26rem] h-[26rem] rounded-full bg-orange-500/15 blur-[110px]" />
              <Particles />
              <div className="absolute inset-0 opacity-[0.06] z-[1]"
                style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.6) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.6) 1px,transparent 1px)',
                         backgroundSize: '44px 44px' }} />

              {heroSlide === 0 ? (
                <div className="relative z-10 p-6 md:p-8 flex flex-col xl:flex-row xl:items-end gap-6 h-[281px]">
                  {/* left: pitch + CTA */}
                  <div className="ih-fade xl:w-72 shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md
                                     ring-1 ring-white/20 text-[10px] font-black uppercase tracking-widest text-amber-300 mb-3">
                      <Building2 className="w-3 h-3" />Our Products
                    </span>
                    <h1 className="text-2xl md:text-[28px] font-black text-white leading-[1.15] mb-2.5">
                      Quality products,<br />trusted by millions.
                    </h1>
                    <p className="text-slate-300 text-[13px] leading-relaxed mb-5">Discover the goodness of the APIS range.</p>
                    <button onClick={() => document.getElementById('our-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="ih-sheen group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-900
                                 font-black text-sm shadow-xl transition-all hover:-translate-y-0.5">
                      View All Products
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </button>
                  </div>

                  {/* right: the whole range as one physically-arranged
                      cluster — packs leaning into and overlapping each
                      other the way they'd actually sit grouped on a table,
                      not a row of evenly-spaced icon tiles. Each product is
                      hand-placed (HERO_CLUSTER below) rather than laid out
                      by a grid, front items overlapping back ones for real
                      depth. No per-item card chrome — just the product cutout
                      itself with a grounded drop-shadow, same as a real
                      product photo. Reuses the hero's own animation
                      vocabulary (.ih-pop-in / .ih-float / .ih-tilt) and the
                      same amber the ambient blobs already use for the
                      grounding glow — nothing new brought in. */}
                  <div className="relative flex-1 min-w-0 h-32 sm:h-36 md:h-40">
                    {/* grounding "table" — a warmer, more solid band than a
                        plain glow, so the row reads as sitting on a surface
                        rather than floating in front of the background. */}
                    <div aria-hidden className="absolute inset-x-2 bottom-3 h-10 rounded-[100%] bg-amber-400/30 blur-xl" />
                    <div aria-hidden className="absolute inset-x-10 bottom-4 h-5 rounded-[100%] bg-amber-300/25 blur-md" />
                    <div className="relative w-full h-full">
                      {HERO_CLUSTER.map((spot, i) => {
                        const p = OUR_PRODUCTS[spot.idx];
                        if (!p) return null;
                        return (
                          <div key={p.label} title={p.label}
                            className="ih-pop-in ih-float ih-tilt absolute"
                            style={{
                              left: `${spot.x}%`, bottom: `${spot.y}%`, zIndex: spot.z,
                              width: spot.w,
                              transform: `translateX(-50%) rotate(${spot.rot}deg)`,
                              animationDelay: `${i * 90}ms`, animationDuration: `${4 + (i % 3)}s`,
                            }}>
                            <ProductPhoto src={p.image} alt={p.label}
                              className="w-full h-auto object-contain drop-shadow-[0_18px_14px_rgba(0,0,0,.45)]" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : heroSlide <= LEADERSHIP_SLIDES.length ? (
                /* Leadership profile slides — same dark hero shell/glow/particles
                   as the products slide above, just different content, so the
                   whole carousel reads as one consistent hero, not a bolt-on. */
                (() => {
                  const leader = LEADERSHIP_SLIDES[heroSlide - 1];
                  return (
                    <div key={leader.name} className="ih-fade relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6 md:gap-10 h-[281px]">
                      <LeaderPhoto src={leader.photo} name={leader.name}
                        className="w-32 h-32 md:w-40 md:h-40 shrink-0 rounded-full object-cover object-top
                                   ring-4 ring-white/10 shadow-2xl mx-auto md:mx-0" />
                      <div className="min-w-0 flex-1 text-center md:text-left">
                        <h1 className="text-2xl md:text-3xl font-black text-amber-300 uppercase tracking-wide mb-1">
                          {leader.name}
                        </h1>
                        <p className="text-base font-bold text-slate-300 mb-3">{leader.role}</p>
                        <div className="w-12 h-1 rounded-full bg-amber-500 mb-3 mx-auto md:mx-0" />
                        {/* Clamped rather than left to grow: the same fixed
                            height now applies to every hero slide, so a
                            longer bio must not be able to push this one
                            taller than the products/other leader slides. */}
                        <p className="text-slate-300 text-[15px] leading-relaxed line-clamp-5">{leader.bio}</p>
                      </div>
                    </div>
                  );
                })()
              ) : heroSlide > toolsSlide ? (
                /* "APIS at AmbitionBox" — same dark hero shell/glow/particles
                   and amber type as every other slide. The APIS logo sits in
                   a glowing gold ring (the oval logo is sized to the circle's
                   width so it fits inside with an even margin); the three
                   AMBITIONBOX_STATS cards and the button open the review
                   page; the LEARN / GROW / ACHIEVE staircase only shows on
                   wide screens, where there is room beside the text. */
                <div key="ambitionbox" className="ih-fade relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6 md:gap-8 h-[281px]">
                  <div className="ih-float relative shrink-0 mx-auto md:mx-0 md:ml-6 w-36 h-36 md:w-44 md:h-44"
                    style={{ animationDuration: '6s' }}>
                    <div aria-hidden className="ih-pulse-glow absolute -inset-3 rounded-full bg-amber-500/30 blur-2xl" />
                    <div className="relative w-full h-full rounded-full p-[3px]
                                    bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600
                                    shadow-[0_0_40px_rgba(245,158,11,.55)]">
                      <div className="w-full h-full rounded-full bg-gradient-to-b from-slate-900 to-black
                                      ring-1 ring-amber-300/30 flex flex-col items-center justify-center gap-2 px-5">
                        <img src="/logo.png" alt="APIS"
                          className="w-[78%] h-auto object-contain drop-shadow-[0_6px_14px_rgba(245,158,11,.35)]" />
                        <p className="text-[9.5px] md:text-[10.5px] font-bold text-slate-200 text-center leading-tight">
                          Together for a<br />Healthier Tomorrow
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 text-center md:text-left md:pr-10">
                    <h1 className="text-2xl md:text-[30px] font-black text-amber-400 uppercase tracking-wide leading-[1.1]">
                      APIS at AmbitionBox
                    </h1>
                    <p className="text-[15px] md:text-base font-bold text-white mt-1 mb-2.5">Build Your Future with APIS</p>
                    <p className="text-slate-300 text-[12px] leading-relaxed line-clamp-4 max-w-2xl">
                      Team members benefit from helpful senior guidance and clear opportunities to take on new
                      responsibilities for steady professional advancement. The workplace provides extensive
                      opportunities to gain expertise in distribution and consumer handling while developing new
                      professional skills.
                    </p>
                    <div className="mt-3.5 flex flex-wrap justify-center md:justify-start gap-2.5">
                      {AMBITIONBOX_STATS.map((s, i) => {
                        const Icon = s.icon;
                        /* Three layers, because each CSS animation needs its
                           own element: the outer one pops in (staggered), the
                           middle one floats — at a different pace and phase
                           per card so they never bob in step — and the link
                           itself keeps the hover state. */
                        return (
                          <span key={s.label} className="ih-pop-in inline-block" style={{ animationDelay: `${150 + i * 140}ms` }}>
                          <span className="ih-float inline-block"
                            style={{ animationDuration: `${3.8 + i * 0.7}s`, animationDelay: `${-i * 1.3}s` }}>
                          <a href={AMBITIONBOX_URL} target="_blank" rel="noopener noreferrer"
                            title="See APIS India on AmbitionBox"
                            className="group inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-slate-950/60 backdrop-blur-sm
                                       ring-1 ring-amber-400/50 hover:ring-amber-300 hover:bg-amber-400/10
                                       shadow-[0_10px_24px_-10px_rgba(0,0,0,.7),0_0_18px_-6px_rgba(245,158,11,.45)]
                                       hover:shadow-[0_14px_28px_-10px_rgba(0,0,0,.7),0_0_26px_-4px_rgba(245,158,11,.7)] transition-all">
                            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 flex items-center justify-center
                                             shadow-[0_0_12px_rgba(245,158,11,.5)] shrink-0">
                              <Icon className="w-4 h-4 text-slate-900" />
                            </span>
                            <span className="text-left leading-tight">
                              <span className="block text-[10px] font-bold text-slate-300">{s.label}</span>
                              <span className="block text-[15px] font-black text-amber-300">{s.value}</span>
                            </span>
                          </a>
                          </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* LEARN / GROW / ACHIEVE — three rising gold-edged steps
                      with an arrow climbing past the top one. */}
                  <div aria-hidden className="relative hidden min-[1800px]:block shrink-0 w-56 h-full">
                    <div className="absolute inset-x-0 bottom-2 h-10 rounded-[100%] bg-amber-500/25 blur-xl" />
                    {/* Outer box places and pops in each step; the inner
                        one floats, each at its own pace, so the staircase
                        drifts rather than moving as one block. */}
                    {GROWTH_STEPS.map((step, i) => (
                      <div key={step} className="ih-pop-in absolute"
                        style={{ left: `${i * 26}%`, bottom: `${8 + i * 26}%`, width: '46%', height: '22%', animationDelay: `${i * 120}ms` }}>
                        <div className="ih-float w-full h-full flex items-center justify-center rounded-md
                                        bg-gradient-to-b from-slate-800 to-slate-950 ring-1 ring-amber-400/70
                                        shadow-[0_0_18px_rgba(245,158,11,.25)] text-[11px] font-black tracking-[0.18em] text-amber-300 uppercase"
                          style={{ animationDuration: `${4.2 + i * 0.6}s`, animationDelay: `${-i * 1.1}s` }}>
                          {step}
                        </div>
                      </div>
                    ))}
                    <TrendingUp className="ih-float absolute right-0 top-1 w-10 h-10 text-amber-400 drop-shadow-[0_0_10px_rgba(245,158,11,.7)]"
                      style={{ animationDuration: '3.2s' }} />
                  </div>
                </div>
              ) : (
                /* "Everything You Need, One Place" — same dark hero shell/
                   glow/particles as every other slide, a small app-window
                   mockup standing in for the intranet itself, with real
                   tool badges (HERO_TOOLS) floating around it on dotted
                   orbit lines. Same fixed height, same ih-pop-in/ih-float
                   vocabulary as the rest of this carousel. */
                <div className="relative z-10 p-6 md:p-8 flex flex-col xl:flex-row xl:items-center gap-6 h-[281px]">
                  <div className="ih-fade xl:w-72 shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md
                                     ring-1 ring-white/20 text-[10px] font-black uppercase tracking-widest text-amber-300 mb-3">
                      <LayoutGrid className="w-3 h-3" />Your Workspace
                    </span>
                    <h1 className="text-2xl md:text-[28px] font-black text-white leading-[1.15] mb-2.5">
                      Everything You Need,<br /><span className="text-amber-300">One Place</span>
                    </h1>
                    <p className="text-slate-300 text-[13px] leading-relaxed mb-5">
                      Your <span className="font-bold text-white">essential</span> APIS products, tools and
                      resources — all in one intranet.
                    </p>
                    <button onClick={() => document.getElementById('all-tools')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="ih-sheen group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-900
                                 font-black text-sm shadow-xl transition-all hover:-translate-y-0.5">
                      Explore Your Tools
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </button>
                  </div>

                  {/* right: the device mockup + its orbit of tool badges —
                      hidden below sm, where there isn't remotely enough
                      width for five floating cards around anything. */}
                  <div className="relative flex-1 min-w-0 h-full hidden sm:block">
                    <div aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2
                                                 w-40 h-40 rounded-full bg-amber-500/25 blur-2xl" />
                    {/* dotted orbit lines from the device to each badge —
                        plain SVG with a 0-100 viewBox so the same left/top
                        percentages HeroToolBadge uses can be reused as line
                        endpoints, one source of truth for every position. */}
                    <svg aria-hidden className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                      {HERO_TOOLS.map(t => (
                        <line key={t.label} x1="50" y1="50" x2={t.left} y2={t.top}
                          stroke="rgba(251,191,36,.65)" strokeWidth="1" strokeDasharray="2.5 2.5" />
                      ))}
                    </svg>

                    {/* the device itself — a small app-window standing in
                        for the intranet: a title bar, a logo row, and a
                        few skeleton content blocks, not a real screenshot. */}
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 sm:w-32
                                    rounded-lg bg-white shadow-2xl ring-1 ring-black/5 overflow-hidden ih-pop-in">
                      <div className="flex items-center gap-1 px-1.5 py-1 bg-slate-100 border-b border-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-300" />
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                        <span className="ml-1 text-[6.5px] font-black text-slate-400 uppercase tracking-wider truncate">
                          APIS Intranet
                        </span>
                      </div>
                      <div className="p-1.5 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <div className="w-4 h-4 rounded-md bg-amber-400 flex items-center justify-center shrink-0">
                            <span className="text-white text-[6px] font-black">apis</span>
                          </div>
                          <div className="flex-1 h-1 rounded-full bg-slate-100" />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <div className="h-4 rounded-md bg-amber-50 ring-1 ring-amber-100" />
                          <div className="h-4 rounded-md bg-violet-50 ring-1 ring-violet-100" />
                          <div className="h-4 rounded-md bg-emerald-50 ring-1 ring-emerald-100" />
                        </div>
                        <div className="h-1 rounded-full bg-slate-100 w-4/5" />
                        <div className="h-1 rounded-full bg-slate-100 w-3/5" />
                      </div>
                    </div>

                    {HERO_TOOLS.map((tool, i) => (
                      <HeroToolBadge key={tool.label} tool={tool} delayMs={i * 110} />
                    ))}
                  </div>
                </div>
              )}

              {heroSlideCount > 1 && (
                <>
                  <button onClick={() => setHeroSlide(s => (s - 1 + heroSlideCount) % heroSlideCount)} title="Previous slide"
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/10 backdrop-blur-md
                               ring-1 ring-white/20 items-center justify-center text-white hover:bg-white/20 transition-all z-20">
                    <ChevronLeft className="w-4.5 h-4.5" />
                  </button>
                  <button onClick={() => setHeroSlide(s => (s + 1) % heroSlideCount)} title="Next slide"
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/10 backdrop-blur-md
                               ring-1 ring-white/20 items-center justify-center text-white hover:bg-white/20 transition-all z-20">
                    <ChevronRight className="w-4.5 h-4.5" />
                  </button>

                  <div className="relative z-10 flex items-center gap-2 px-6 md:px-8 pb-5">
                    {Array.from({ length: heroSlideCount }, (_, i) => (
                      <button key={i} onClick={() => setHeroSlide(i)} title={`Slide ${i + 1}`}
                        className={`h-1.5 rounded-full transition-all duration-300 ${i === heroSlide ? 'w-8 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/50'}`} />
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* APIS at a glance — quick jump-off points to the real external
                platforms employees actually use day to day, not company
                stats (those still live in APIS_GLANCE, feeding the "Did you
                know" ticker). ERP's href is null until that link is
                provided, so its card renders as a visible "Coming soon"
                rather than a dead link. */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">APIS at a Glance</h2>
                <span className="text-[10px] font-bold text-slate-300">Quick access</span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {QUICK_PORTALS.map((p, i) => {
                  const Icon = p.icon;
                  const inner = (
                    <>
                      <div className={`ih-float w-11 h-11 rounded-xl ${p.soft} ring-4 ${p.ring} flex items-center justify-center
                                       flex-shrink-0 transition-transform duration-300 group-hover:scale-110`}
                        style={{ animationDelay: `${i * 300}ms` }}>
                        <Icon className={`w-5 h-5 ${p.accent}`} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-black text-slate-900 leading-tight">{p.label}</p>
                        <p className="text-[10.5px] text-slate-400 leading-snug mt-1">{p.sub}</p>
                      </div>
                    </>
                  );
                  const cardCls = `ih-inview ih-tilt3d ih-spotlight ih-sweep group relative rounded-2xl bg-white border
                    border-slate-200 p-4 shadow-sm overflow-hidden flex items-start gap-3 text-left transition-all
                    ${p.href ? 'hover:border-amber-300 hover:shadow-lg hover:-translate-y-0.5' : 'opacity-70'}`;
                  if (p.opens === 'health-insurance') return (
                    <button key={p.label} type="button" onClick={() => setHealthInsuranceOpen(true)}
                      onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                      className={cardCls} style={{ transitionDelay: `${i * 60}ms` }}>
                      {inner}
                    </button>
                  );
                  return p.href ? (
                    <a key={p.label} href={p.href} {...(p.download ? { download: true } : { target: '_blank', rel: 'noopener noreferrer' })}
                      onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                      className={cardCls} style={{ transitionDelay: `${i * 60}ms` }}>
                      {inner}
                    </a>
                  ) : (
                    <div key={p.label} title="Link coming soon" onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                      className={cardCls} style={{ transitionDelay: `${i * 60}ms` }}>
                      {inner}
                      <span className="absolute top-2.5 right-2.5 text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-400">
                        Soon
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Uplift Values / Our Vision / Our Mission — APIS's UPLIFT core
                values as a scannable list (replacing the old 6-tile grid and
                the What's Happening feed in this slot) alongside APIS's own
                published vision and mission statements (see
                APIS_VISION/APIS_MISSION in IntranetHomeShared.tsx for
                sourcing). All three sit in one row so they read as a set. */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              <div onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                className="ih-reveal ih-tilt3d ih-spotlight relative overflow-hidden rounded-2xl bg-gradient-to-b from-white to-amber-50/40 border border-amber-100 shadow-lg p-5 flex flex-col">
                {/* honeycomb watermark + bee, bottom-left — same gold mark
                    the reference card carries there, bleeding past the
                    corner rather than a faint background texture. */}
                <svg aria-hidden viewBox="0 0 160 160" className="pointer-events-none absolute -bottom-8 -left-8 w-40 h-40 opacity-[0.16]">
                  <defs>
                    <pattern id="ih-hex" width="18" height="31.2" patternUnits="userSpaceOnUse">
                      <path d="M9 0 L18 5.2 L18 15.6 L9 20.8 L0 15.6 L0 5.2 Z" fill="none" stroke="#b45309" strokeWidth="1.5" />
                      <path d="M9 20.8 L18 26 L18 36.4 L9 41.6 L0 36.4 L0 26 Z" fill="none" stroke="#b45309" strokeWidth="1.5" />
                    </pattern>
                  </defs>
                  <rect width="160" height="160" fill="url(#ih-hex)" />
                </svg>
                <svg aria-hidden viewBox="0 0 40 40" className="pointer-events-none absolute bottom-3 left-9 w-7 h-7 opacity-70">
                  <ellipse cx="20" cy="22" rx="9" ry="7" fill="#78350f" />
                  <path d="M12 22a8 8 0 0 1 16 0" fill="none" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
                  <circle cx="20" cy="11" r="5" fill="#78350f" />
                  <ellipse cx="13" cy="15" rx="6" ry="4" fill="#fde68a" opacity="0.85" transform="rotate(-25 13 15)" />
                  <ellipse cx="27" cy="15" rx="6" ry="4" fill="#fde68a" opacity="0.85" transform="rotate(25 27 15)" />
                </svg>

                <div className="relative z-10 flex items-center gap-2.5 mb-4">
                  <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h2 className="text-[13px] font-black text-amber-900 uppercase tracking-wide">Uplift Values</h2>
                </div>

                <div className="relative z-10 divide-y divide-amber-100/80 overflow-y-auto pr-1">
                  {UPLIFT_VALUES.map(v => {
                    const Icon = v.icon;
                    return (
                      <div key={v.letter} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shrink-0 shadow-sm">
                          <Icon className="w-4 h-4 text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-black text-amber-900 uppercase tracking-wide">{v.label}</p>
                          <p className="text-[11.5px] text-slate-500 leading-snug mt-0.5">{v.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Our Vision — a full sunset wash (pale gold at the top,
                  deep amber-brown at the base) rather than a flat pastel
                  tint, so the card reads as one continuous scene behind the
                  mountains, the way the reference sits. Cursor-follow
                  spotlight + 3D tilt for the same "alive" interaction every
                  other card in this app has. */}
              <div onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                className="ih-reveal ih-tilt3d ih-spotlight relative overflow-hidden rounded-2xl shadow-lg flex flex-col"
                style={{ background: 'linear-gradient(180deg, #fef6da 0%, #fbdd8b 32%, #f3a94d 62%, #c9701c 100%)' }}>
                <div className="ih-drift pointer-events-none absolute -top-14 -right-14 w-48 h-48 rounded-full bg-white/30 blur-3xl" />
                <div className="relative z-10 p-5 pb-3">
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="ih-float w-9 h-9 rounded-full bg-white/80 backdrop-blur-md ring-2 ring-white/70 text-amber-600 flex items-center justify-center shrink-0">
                      <Eye className="w-4 h-4" />
                    </div>
                    <h2 className="text-[13px] font-black text-amber-950 uppercase tracking-wide">Our Vision</h2>
                  </div>
                  <p className="text-amber-950/90 text-[16px] leading-relaxed font-medium">{APIS_VISION}</p>
                </div>
                <MountainScape />
              </div>

              {/* Our Mission — deliberately breaks from Vision's warm honey
                  scene: a light cyan/violet-tinted surface with a neon edge,
                  an animated circuit-node backdrop, and a scanline sweep, so
                  it reads as "the forward-looking one" of the two without
                  going all the way to a dark panel. Reuses the app's own
                  ih-* ambient-motion kit (ih-mesh, ih-scan, ih-orbit,
                  ih-halo, ih-neon) rather than inventing new CSS. */}
              <div onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                style={{ animationDelay: '80ms', ['--ih-neon' as string]: '#22d3ee' }}
                className="ih-reveal ih-tilt3d ih-spotlight ih-neon ih-scan relative overflow-hidden rounded-2xl
                           bg-gradient-to-br from-white via-cyan-50/70 to-violet-50/70
                           border border-cyan-200 shadow-[0_20px_60px_-18px_rgba(34,211,238,.25)] flex flex-col">
                {/* ambient cyan/violet colour wash, same technique as the
                    dashboard's own ih-mesh background */}
                <div className="ih-mesh pointer-events-none absolute inset-0 opacity-40" />

                {/* faint circuit grid — thin lines + a few "nodes", one
                    pulsing, standing in for the honey/mountain motif the
                    other two cards carry */}
                <svg aria-hidden viewBox="0 0 300 260" className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.18]">
                  <g stroke="#0891b2" strokeWidth="1" fill="none">
                    <path d="M20 40 H120 V90 H220 V50 H280" />
                    <path d="M10 140 H90 V190 H180 V230 H270" />
                    <path d="M150 20 V80 H240 V160" />
                  </g>
                  <g fill="#0891b2">
                    <circle cx="120" cy="40" r="3" />
                    <circle cx="220" cy="90" r="3" />
                    <circle cx="90" cy="140" r="3" />
                    <circle cx="180" cy="190" r="3" />
                    <circle cx="240" cy="160" r="3" />
                  </g>
                  <circle className="ih-pulse-glow" cx="280" cy="50" r="4" fill="#8b5cf6" />
                </svg>

                <div className="relative z-10 p-5 pb-4 flex-1">
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="ih-orbit ih-halo w-9 h-9 rounded-full bg-white/90 backdrop-blur-md
                                    ring-1 ring-cyan-300 text-cyan-600 flex items-center justify-center shrink-0"
                      style={{ ['--ih-orbit' as string]: '#22d3ee', ['--ih-halo' as string]: 'rgba(139,92,246,.35)' }}>
                      <Flag className="w-4 h-4" />
                    </div>
                    <h2 className="ih-grad-text text-[15px] font-black uppercase tracking-wide
                                   bg-gradient-to-r from-cyan-600 via-sky-600 to-violet-600">
                      Our Mission
                    </h2>
                  </div>
                  <ul className="space-y-3">
                    {APIS_MISSION_POINTS.map((pt, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="w-4.5 h-4.5 rounded-full bg-gradient-to-br from-cyan-400 to-violet-500
                                         flex items-center justify-center shrink-0 mt-0.5 shadow-[0_0_10px_-1px_rgba(34,211,238,.5)]">
                          <CheckCircle2 className="w-3 h-3 text-white" />
                        </span>
                        <span className="text-slate-700 text-[13.5px] leading-relaxed font-medium">{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            {/* Our Products — real APIS India Limited product photography */}
            <section id="our-products" className="scroll-mt-20">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[13px] font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                    <Building2 className="w-3.5 h-3.5 text-amber-600" />
                  </span>
                  Our Products
                </h2>
                <a href="#our-products"
                  className="flex items-center gap-1 text-[12px] font-black text-amber-600 hover:text-amber-700 transition-colors">
                  View all products <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {OUR_PRODUCTS.map((p, i) => (
                  <button key={p.label} onClick={() => setOpenProduct(p)}
                    onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                    className="ih-inview ih-tilt3d ih-spotlight group relative rounded-2xl overflow-hidden
                      bg-white border border-slate-200 shadow-sm hover:shadow-lg hover:border-amber-200
                      transition-all text-left"
                    style={{ transitionDelay: `${i * 60}ms` }}>
                    <div className="relative aspect-square p-6 flex items-center justify-center overflow-hidden bg-white">
                      {/* A small warm glow behind the product itself — not a full
                          amber wash across the whole tile, just enough to lift the
                          photo off the white card the way the reference does. */}
                      <div aria-hidden className="absolute inset-x-8 inset-y-6 rounded-full bg-amber-300/60 blur-xl" />
                      <ProductPhoto src={p.image} alt={p.label}
                        className="relative w-full h-full object-contain transition-transform duration-300 group-hover:scale-105" />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-t border-slate-100">
                      <p className="font-bold text-slate-800 text-[13.5px] truncate">{p.label}</p>
                      <span className="w-7 h-7 rounded-full bg-amber-50 border border-amber-200 flex items-center
                        justify-center shrink-0 group-hover:bg-amber-500 transition-colors">
                        <ArrowUpRight className="w-3.5 h-3.5 text-amber-600 group-hover:text-white transition-colors" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {openProduct && <PackagingPopup product={openProduct} onClose={() => setOpenProduct(null)} />}
            {openListPopup === 'joiners' && <NewJoinersPopup onClose={() => setOpenListPopup(null)} />}
            {openListPopup === 'vacancies' && <VacanciesPopup onClose={() => { setOpenListPopup(null); setVacancyTab('vacancies'); }}
              isSuperadmin={isSuperadmin} initialTab={vacancyTab}
              canViewConfidential={!!isSuperadmin || !!canViewConfidentialVacancies}
              canReviewReferrals={!!isSuperadmin || !!canReviewReferrals} />}
            {openListPopup === 'announcements' && <AnnouncementsPopup onClose={() => setOpenListPopup(null)} />}
            {healthInsuranceOpen && <HealthInsurancePopup onClose={() => setHealthInsuranceOpen(false)} />}
            {readingAnnouncement && (
              <DocumentReader key={readingAnnouncement.file} doc={readingAnnouncement}
                onClose={() => setReadingAnnouncement(null)} />
            )}
            {openListPopup === 'news' && <DailyNewsPopup onClose={() => setOpenListPopup(null)} />}
            {openListPopup === 'celebrations' && <CelebrationsPopup initialTab={celebrationTab} onClose={() => setOpenListPopup(null)} />}
            {myWishesOpen && (
              <MyWishesPopup wishes={myWishes.wishes} onClose={() => setMyWishesOpen(false)} />
            )}

            {/* Your Tools — filterable launcher grid, the intranet's app hub */}
            <section id="all-tools" className="scroll-mt-20">
              <div className="flex items-center justify-between mb-1 flex-wrap gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-900 uppercase tracking-widest">Your Tools</h2>
                  <p className="text-[12px] text-slate-400 mt-0.5">Everything you need, one click away.</p>
                </div>
                <button onClick={() => setDense(d => !d)} title={dense ? 'Wider cards' : 'Denser grid'}
                  className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-amber-600 hover:border-amber-300 transition-all">
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-4 mb-4">
                {TOOL_CATEGORIES.map(c => (
                  <button key={c} onClick={() => setCategory(c)}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-black transition-all ${
                      category === c
                        ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/30'
                        : 'bg-white border border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600'}`}>
                    {c}
                  </button>
                ))}
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 ${dense ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
                {filteredTools.map((t, i) => {
                  const Icon = t.icon;
                  return (
                    <button key={t.id} onClick={() => onNavigate(t.id)} onMouseMove={onSpotlightMove}
                      className="ih-inview ih-tilt3d ih-spotlight ih-neon group relative text-left rounded-xl bg-white border
                                 border-slate-200 p-4 shadow-sm overflow-hidden"
                      style={{ transitionDelay: `${i * 40}ms`, '--ih-neon': t.glow } as any}>
                      <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full
                                      opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-2xl"
                        style={{ background: t.glow }} />
                      <div className="relative w-11 h-11 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500 flex items-center
                                       justify-center shadow-md mb-3 transition-transform duration-300
                                       group-hover:scale-110 group-hover:-rotate-6">
                        <Icon className="w-5 h-5 text-white" />
                      </div>
                      <p className="relative text-[14px] font-black text-slate-900">{t.label}</p>
                      <p className="relative text-[12px] text-slate-400 mt-1 leading-relaxed">{t.desc}</p>
                    </button>
                  );
                })}
              </div>
              {/* Two different nothings, and they must not read the same.
                  "No tools in this category" is a filter that happens to be
                  empty. Nothing granted AT ALL is the state every employee is
                  in the day the portal opens, and telling them a category is
                  empty reads as a broken page rather than as "your access is
                  on its way". */}
              {filteredTools.length === 0 && (
                VISIBLE_TOOLS.length === 0 ? (
                  <div className="text-center py-12 px-6 rounded-2xl border border-dashed border-slate-200 bg-white/60">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500
                                    flex items-center justify-center shadow-md mx-auto mb-3">
                      <LayoutGrid className="w-5 h-5 text-white" />
                    </div>
                    <p className="text-[14px] font-black text-slate-900">No tools yet</p>
                    <p className="text-[12px] text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
                      You're signed in — an administrator still needs to give you
                      access to the tools you need. Everything else on this page is
                      yours to read in the meantime.
                    </p>
                  </div>
                ) : (
                  <p className="text-center text-[12px] text-slate-400 py-8">No tools in this category yet.</p>
                )
              )}
            </section>

            {/* Daily News — sits under the tools because it is something to
                read, not something to do: the launcher is what people come
                here for, this is what keeps them a moment longer. */}
            <DailyNewsSection onViewAll={() => setOpenListPopup('news')} />

            {/* Our Journey / Milestones — same real COMPANY_MILESTONES data
                and auto-advance/manual-nav behaviour as before (milestoneIndex
                still ticks every 5s, see the effect above), redesigned around
                a floating icon badge + framed photo per card and a dashed
                "road" timeline underneath with a dot per milestone and a
                pointer triangle under whichever one is active — reads as a
                literal journey/roadmap rather than a plain filmstrip. */}
            <section>
              <div className="ih-reveal relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm p-5 md:p-6">
                <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
                  <h2 className="text-[11px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />Our Journey / Milestones
                  </h2>
                  <span title="Not available yet" className="text-[11px] font-bold text-slate-300 cursor-not-allowed">
                    View Full History
                  </span>
                </div>
                <p className="text-[12px] text-slate-400 mb-8">A century-long journey of purity, quality and innovation.</p>

                <div className="flex items-center gap-2">
                  <button onClick={() => setMilestoneIndex(i => (i - 1 + COMPANY_MILESTONES.length) % COMPANY_MILESTONES.length)}
                    title="Previous milestone"
                    className="hidden sm:flex w-8 h-8 rounded-full bg-white border border-slate-200 shadow-sm items-center justify-center
                               text-slate-400 hover:text-amber-600 hover:border-amber-300 transition-all flex-shrink-0">
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex-1 overflow-x-auto">
                    {/* Every column is the same fixed width/height whether
                        active or not — the "pop" for the active card comes
                        from scale/ring/shadow (transform, not box size), so
                        columns never reflow and the connector row below
                        always lines up under the right card. `overflow-x-auto`
                        makes the browser compute `overflow-y` as `auto` too
                        (per spec — setting overflow-y: visible explicitly
                        gets silently overridden back to auto whenever
                        overflow-x isn't visible, so that's not a usable
                        fix): without real clearance above the row, the
                        floating icon badge — which deliberately pokes above
                        the card via negative positioning — gets clipped by
                        that invisible vertical scrollbox before it's fully
                        painted. pt-9 gives it enough room to clear. */}
                    <div className="flex items-start justify-center gap-4 px-1 pt-9 pb-1 min-w-max mx-auto">
                      {COMPANY_MILESTONES.map((m, i) => {
                        const active = i === milestoneIndex;
                        const Icon = MILESTONE_ICONS[i % MILESTONE_ICONS.length];
                        return (
                          <button key={i} onClick={() => setMilestoneIndex(i)}
                            className={`ih-tilt relative flex-shrink-0 w-36 rounded-2xl bg-white text-left transition-all duration-300 p-3 pt-6
                                       ${active
                                         ? 'shadow-xl shadow-amber-500/25 ring-2 ring-amber-400 scale-105 z-10 -translate-y-1'
                                         : 'border border-slate-200 opacity-75 hover:opacity-100 hover:-translate-y-0.5'}`}>
                            {/* Floating icon badge, half in / half out of the card */}
                            <span className={`absolute -top-4 left-1/2 -translate-x-1/2 z-10 flex items-center justify-center rounded-full
                                             text-white ring-4 ring-white transition-all duration-300
                                             ${active
                                               ? 'w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-amber-500/40 ih-pulse-glow'
                                               : 'w-8 h-8 bg-amber-300'}`}>
                              <Icon className={active ? 'w-5 h-5' : 'w-4 h-4'} />
                            </span>

                            <div className={`relative h-20 rounded-xl overflow-hidden ${m.image ? 'ring-1 ring-amber-100' : 'bg-gradient-to-br from-amber-50 to-orange-50'}`}>
                              {m.image && <img src={m.image} alt="" className="w-full h-full object-cover" />}
                            </div>

                            <div className="text-center mt-2.5">
                              <p className={`font-black ${active ? 'text-lg text-slate-900' : 'text-sm text-slate-500'}`}>{m.year}</p>
                              <p className={`text-[10.5px] font-semibold text-amber-600 leading-snug mt-0.5 min-h-[26px] transition-opacity duration-300
                                            ${active ? 'opacity-100' : 'opacity-0'}`}>
                                {m.label}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Dashed "road" with one dot per milestone, and a
                        pointer triangle under whichever one is active — a
                        separate, fixed-height row, so it always sits at the
                        right spot regardless of how tall the cards above
                        are. */}
                    <div className="hidden sm:flex relative items-center justify-center gap-4 px-1 min-w-max mx-auto">
                      <div aria-hidden className="absolute left-4 right-4 top-1/2 -translate-y-1/2 h-px border-t-2 border-dashed border-amber-300" />
                      {COMPANY_MILESTONES.map((_, i) => {
                        const active = i === milestoneIndex;
                        return (
                          <div key={i} className="relative z-10 flex-shrink-0 w-36 flex flex-col items-center gap-1">
                            <div className={`w-0 h-0 border-x-[5px] border-x-transparent border-b-[6px] border-b-amber-400 transition-opacity duration-300 ${active ? 'opacity-100' : 'opacity-0'}`} />
                            <span className={`rounded-full ring-4 ring-white transition-all duration-300 ${active ? 'w-3 h-3 bg-amber-500' : 'w-2 h-2 bg-amber-200'}`} />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <button onClick={() => setMilestoneIndex(i => (i + 1) % COMPANY_MILESTONES.length)}
                    title="Next milestone"
                    className="hidden sm:flex w-8 h-8 rounded-full bg-white border border-slate-200 shadow-sm items-center justify-center
                               text-slate-400 hover:text-amber-600 hover:border-amber-300 transition-all flex-shrink-0">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div key={milestoneIndex} className="ih-fade mt-3 text-center">
                  <p className="text-[12px] text-slate-500 leading-relaxed max-w-md mx-auto">{COMPANY_MILESTONES[milestoneIndex].body}</p>
                </div>

                <div className="flex items-center justify-center gap-1 mt-3 sm:hidden">
                  {COMPANY_MILESTONES.map((_, i) => (
                    <span key={i} className={`h-1 rounded-full transition-all duration-300 ${i === milestoneIndex ? 'w-5 bg-amber-400' : 'w-1 bg-slate-200'}`} />
                  ))}
                </div>
              </div>
            </section>

            {/* Market Watch — today's honey prices against competitors and the
                market news, live from Flipkart and Google News. See MarketWatch.tsx. */}
            <MarketWatch />

            {/* Did You Know — same DID_YOU_KNOW data, daily shuffle and factIndex
                rotation as before, just moved out of the sidebar and restyled as
                a light amber bar under Milestones instead of a dark card. Sized
                up to be the page's closing note now that the platform-stats
                strip below it is gone. */}
            <div className="ih-reveal flex items-center gap-3.5 rounded-2xl bg-amber-50 border border-amber-100 shadow-sm px-6 py-3.5">
              <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                <Lightbulb className="w-4.5 h-4.5 text-amber-600" />
              </div>
              <p className="text-[12px] font-black uppercase tracking-widest text-amber-700 flex-shrink-0">Did You Know?</p>
              <div key={factIndex} className="ih-fade flex-1 min-w-0">
                <p className="text-[13.5px] text-amber-900/90 leading-snug font-medium">{DID_YOU_KNOW[factIndex]}</p>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button onClick={() => setFactIndex(i => (i - 1 + DID_YOU_KNOW.length) % DID_YOU_KNOW.length)}
                  title="Previous fact" className="w-7 h-7 rounded-lg hover:bg-amber-100 flex items-center justify-center text-amber-500 transition-all">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button onClick={() => setFactIndex(i => (i + 1) % DID_YOU_KNOW.length)}
                  title="Next fact" className="w-7 h-7 rounded-lg hover:bg-amber-100 flex items-center justify-center text-amber-500 transition-all">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* ── Right rail ──────────────────────────────────────────────────── */}
          <aside className={`hidden xl:block w-[330px] flex-shrink-0 space-y-4 ${colH != null ? 'ih-scroll-thin overflow-x-hidden pr-2 pb-2' : 'sticky top-[68px]'}`}
            style={colH != null ? { height: colH } : undefined}>
            {/* Holidays — APIS's own zone-wise 2026 circular (STATE_HOLIDAYS_2026),
                not a generic public list. A state picker because the circular
                itself is zone-specific: Delhi/HO sees a different calendar
                than, say, Kerala or Tamil Nadu. */}
            {/* No ih-reveal on this outer box: a CSS animation targeting
                opacity/transform makes an element a stacking-context root
                for as long as the class stays applied (even once the
                animation has finished playing) — which silently traps the
                dropdown menu's z-20 inside this card, so it painted BELOW
                the next widget down (New Joiners/Vacancies) wherever it
                overflowed this card's bounds. The one-time entrance fade
                moves to an inner wrapper that doesn't contain the menu. */}
            <div className="relative rounded-xl bg-white border border-slate-200 shadow-sm p-5">
              {/* Clipped to its own layer, not the card, so the dropdown menu
                  below can overflow the card's bounds without being cut off. */}
              <div className="absolute inset-0 rounded-xl overflow-hidden pointer-events-none">
                <div className="ih-drift absolute -top-8 -right-8 w-28 h-28 rounded-full bg-amber-400/10 blur-2xl" />
              </div>
              <div className="ih-reveal">
                <div className="relative flex items-center justify-between mb-1">
                  <h2 className="text-[13px] font-black text-slate-800 flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-amber-500" />Upcoming Holidays
                  </h2>
                </div>
                <p className="relative text-[10.5px] text-slate-400 font-medium mb-3">
                  Check the special (exceptional) holidays for your zone.
                </p>
              </div>

              <div ref={zoneMenuRef} className="relative mb-3">
                <button type="button" onClick={() => setZoneMenuOpen(o => !o)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg ring-1 transition-colors
                    ${zoneMenuOpen ? 'bg-amber-100/70 ring-amber-300' : 'bg-amber-50/60 ring-amber-100 hover:bg-amber-100/50'}`}>
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 flex-shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />Your Zone
                  </span>
                  <span className="flex items-center gap-1 min-w-0">
                    <span className="text-[11px] font-black text-slate-700 truncate">
                      {selectedZone?.label ?? 'Loading…'}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-amber-500 flex-shrink-0 transition-transform duration-200 ${zoneMenuOpen ? 'rotate-180' : ''}`} />
                  </span>
                </button>

                {zoneMenuOpen && (
                  <div className="ih-pop-in absolute right-0 top-[calc(100%+6px)] z-20 w-64 max-h-72 overflow-y-auto ih-scroll-clean
                                  rounded-xl bg-white border border-slate-200 shadow-[0_20px_45px_-15px_rgba(0,0,0,.25)] p-1.5">
                    {zones.map(g => {
                      const active = g.id === holidayStateId;
                      return (
                        <button key={g.id} type="button"
                          onClick={() => { setHolidayStateId(g.id); setZoneMenuOpen(false); }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] font-bold transition-colors
                            ${active ? 'bg-amber-50 text-amber-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                          <span className="truncate">{g.label}</span>
                          {active && <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {visibleHolidays.length > 0 ? (
                <div className="relative flex items-stretch gap-2">
                  <button onClick={() => setHolidayWindowStart(s => Math.max(0, s - 1))}
                    disabled={holidayWindowStart === 0}
                    className="w-5 flex-shrink-0 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-400 disabled:opacity-30 disabled:hover:bg-transparent transition-colors">
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div key={`${holidayStateId}-${holidayWindowStart}`} className="ih-fade flex-1 grid grid-cols-3 gap-1.5 min-w-0">
                    {visibleHolidays.map(h => (
                      <div key={h.date + h.name} className="flex flex-col items-center text-center rounded-lg bg-slate-50 ring-1 ring-slate-100 px-1.5 py-2.5">
                        <p className="text-[13px] font-black text-amber-600 leading-none">{h.dateObj.getDate()} {h.dateObj.toLocaleDateString(undefined, { month: 'short' })}</p>
                        <p className="text-[10.5px] font-bold text-slate-700 leading-tight mt-1.5 line-clamp-2">{h.name}</p>
                        <span className={`mt-1.5 px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wide ring-1
                          ${h.type === 'National' ? 'text-amber-600 bg-amber-50 ring-amber-200' : 'text-sky-600 bg-sky-50 ring-sky-200'}`}>
                          {h.type === 'National' ? 'National' : 'State Special'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button onClick={() => setHolidayWindowStart(s => Math.min(upcomingStateHolidays.length - HOLIDAY_CARD_COUNT, s + 1))}
                    disabled={holidayWindowStart + HOLIDAY_CARD_COUNT >= upcomingStateHolidays.length}
                    className="w-5 flex-shrink-0 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-400 disabled:opacity-30 disabled:hover:bg-transparent transition-colors">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <p className="relative text-[11px] text-slate-400 text-center py-3">No more holidays left in this zone for 2026.</p>
              )}

              <p className="relative flex items-start gap-1.5 text-[9.5px] text-slate-400 mt-3.5 leading-snug">
                <Info className="w-3 h-3 flex-shrink-0 mt-0.5" />
                Different zones may have different holidays — pick yours above to see its list.
              </p>
            </div>

            {/* New Joiners / Vacancies — two side-by-side cards. New Joiners
                is real, from the HRMS-synced employee master. Vacancies has
                no live ATS feed either, but is backed by the real
                `vacancies` Django app (useVacancies()) rather than a
                placeholder set. */}
            <div className="grid grid-cols-2 gap-3">
              {/* flex column with the list on flex-1: grid cells stretch to the
                  tallest card in the row, and without this the spare height
                  pooled into one dead block under the last name. */}
              <div className="ih-reveal rounded-xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col" style={{ animationDelay: '40ms' }}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 min-w-0 truncate">
                    <UserPlus className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />New Joiners
                  </h2>
                  <button onClick={() => setOpenListPopup('joiners')}
                    className="text-[9.5px] font-bold text-amber-500 hover:text-amber-600 whitespace-nowrap flex-shrink-0 transition-colors">
                    View all
                  </button>
                </div>
                <div className="flex-1 flex flex-col justify-evenly gap-1">
                  {!cel.loading && cel.new_joiners.length === 0 && (
                    <p className="text-[10px] text-slate-400 py-3">
                      {cel.has_data ? 'Nobody joined in the last 30 days.' : 'Directory not synced yet.'}
                    </p>
                  )}
                  {cel.new_joiners.slice(0, 4).map((j, i) => (
                    <div key={`${j.name}-${i}`} className="flex items-center gap-2.5 rounded-lg hover:bg-slate-50 p-1 transition-colors">
                      <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center flex-shrink-0 text-[10.5px] font-black">
                        {j.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-bold text-slate-800 truncate">{j.name}</p>
                        <p className="text-[9.5px] text-slate-400">Joined on {j.date}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ih-reveal rounded-xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col" style={{ animationDelay: '60ms' }}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 min-w-0 truncate">
                    <Briefcase className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />Vacancies
                  </h2>
                  <button onClick={() => setOpenListPopup('vacancies')}
                    className="text-[9.5px] font-bold text-amber-500 hover:text-amber-600 whitespace-nowrap flex-shrink-0 transition-colors">
                    View all
                  </button>
                </div>
                {/* Counted over what the whole company can see, not over the
                    raw list: a superadmin (and a submitter) is served their
                    own pending rows too, and counting those here promised
                    more open positions than anyone else could find. */}
                <p className="text-[9px] text-slate-300 mb-2.5">
                  Top roles by open seats — {liveVacancyCount} position{liveVacancyCount === 1 ? '' : 's'} in total
                </p>
                <div className="flex-1 flex flex-col justify-evenly gap-1">
                  {!vac.loading && vacSummary.length === 0 && (
                    <p className="text-[10px] text-slate-400 py-3">No open positions right now.</p>
                  )}
                  {vacSummary.map(v => (
                    <div key={v.title} className="flex items-center gap-2.5 rounded-lg hover:bg-slate-50 p-1 transition-colors">
                      <div className="min-w-0 flex-1">
                        <p className="text-[11.5px] font-bold text-slate-800 truncate">{v.title}</p>
                        <p className="text-[9.5px] text-slate-400 truncate">{v.location}</p>
                      </div>
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-[10.5px] font-black flex-shrink-0">
                        {v.openings}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Birthdays / Anniversaries — real, from the employee master that
                Pocket HRMS syncs into the portal, currently-employed people
                only (the server enforces that). The card shows the week
                ahead; "View all" opens the rest of the month. */}
            <div className="ih-reveal rounded-xl bg-white border border-slate-200 shadow-sm p-5" style={{ animationDelay: '80ms' }}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                  <button onClick={() => setCelebrationTab('birthdays')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-black transition-all ${
                      celebrationTab === 'birthdays' ? 'bg-white text-amber-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
                    <Heart className="w-3 h-3" />Birthdays
                  </button>
                  <button onClick={() => setCelebrationTab('anniversaries')}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-black transition-all ${
                      celebrationTab === 'anniversaries' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
                    Anniversaries
                  </button>
                </div>
                <button onClick={() => setOpenListPopup('celebrations')}
                  className="text-[10px] font-bold text-amber-500 hover:text-amber-600 transition-colors">
                  View all
                </button>
              </div>
              <div className="space-y-1">
                {(() => {
                  const list = celebrationTab === 'birthdays' ? cel.birthdays : cel.anniversaries;
                  return !cel.loading && list.length === 0
                    ? <p className="text-[10px] text-slate-400 py-3">
                        {cel.has_data ? 'Nothing in the next 7 days.' : 'Directory not synced yet.'}
                      </p>
                    : null;
                })()}
                {(celebrationTab === 'birthdays' ? cel.birthdays : cel.anniversaries).slice(0, 4).map((p, i) => (
                  <div key={`${p.name}-${i}`} className="flex items-center gap-3 rounded-xl hover:bg-slate-50 p-1.5 transition-colors">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-[11px] font-black
                                     ${celebrationTab === 'birthdays' ? 'bg-amber-50 text-amber-500' : 'bg-orange-50 text-orange-600'}`}>
                      {p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-bold text-slate-800 truncate">{p.name}</p>
                      {/* An anniversary without the number is just a date. */}
                      {p.years != null && (
                        <p className="text-[9.5px] font-bold text-orange-600">
                          {p.years} {p.years === 1 ? 'year' : 'years'}
                        </p>
                      )}
                    </div>
                    <span className="text-[10.5px] font-bold text-slate-400 flex-shrink-0">{p.date}</span>
                    {/* Sends them a wish, which lands on their own dashboard
                        on the day — see features/home/wishes.tsx. */}
                    <WishButton person={p}
                      occasion={celebrationTab === 'birthdays' ? 'birthday' : 'anniversary'} />
                  </div>
                ))}
              </div>
            </div>

            {/* Announcements — real notices from the `noticeboard` app,
                written by HR in Admin Console › Dashboard Content. Sits
                directly under the Birthdays/Anniversaries card. */}
            <div className="ih-reveal rounded-xl bg-white border border-slate-200 shadow-sm p-5" style={{ animationDelay: '90ms' }}>
              <div className="flex items-center justify-between mb-1">
                <h2 className="text-[10.5px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5 text-amber-500" />Announcements
                </h2>
                <button onClick={() => setOpenListPopup('announcements')}
                  className="text-[10px] font-bold text-amber-500 hover:text-amber-600 transition-colors">
                  View all
                </button>
              </div>
              <div className="space-y-3 mt-3">
                {!announcementsLoading && announcements.length === 0 && (
                  <p className="text-[11px] text-slate-400 py-3">
                    Nothing posted yet.
                  </p>
                )}
                {announcements.slice(0, 3).map(a => {
                  const Icon = a.icon;
                  const Row = a.href ? 'button' : 'div';
                  return (
                    <Row key={a.key}
                      {...(a.href ? { type: 'button' as const, onClick: () => setReadingAnnouncement({ title: a.title, file: a.href! }) } : {})}
                      className="w-full text-left flex items-start gap-3 rounded-xl hover:bg-slate-50 p-1.5 transition-colors">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
                        <Icon className="w-4 h-4 text-amber-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-bold text-slate-800 leading-snug">
                          {a.title}
                          {a.newRelease && <span className="text-rose-600 font-black"> (New release)</span>}
                        </p>
                        <p className="text-[10.5px] text-slate-400 leading-snug mt-0.5">{a.body}</p>
                        <p className="text-[9.5px] font-bold text-slate-300 mt-1">{a.date}</p>
                      </div>
                    </Row>
                  );
                })}
              </div>
            </div>

            {/* Recently Used — real, derived from this browser's own history,
                with a genuine "opened X ago" from a stored timestamp rather
                than an invented one. */}
            {recentTools.length > 0 && (
              <div className="ih-reveal rounded-xl bg-white border border-slate-200 shadow-sm p-5" style={{ animationDelay: '120ms' }}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[11px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <History className="w-3.5 h-3.5 text-amber-500" />Recently Used
                  </h2>
                  <span className="text-[10px] font-bold text-amber-500 cursor-default">View all</span>
                </div>
                <div className="space-y-1">
                  {recentTools.map(({ tool, ts }) => {
                    const Icon = tool.icon;
                    return (
                      <button key={tool.id} onClick={() => onNavigate(tool.id)}
                        className="w-full flex items-center gap-3 rounded-xl hover:bg-slate-50 p-1.5 transition-colors text-left">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-yellow-400 to-amber-500 flex items-center justify-center flex-shrink-0">
                          <Icon className="w-4 h-4 text-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-bold text-slate-800 truncate">{tool.label}</p>
                          <p className="text-[10.5px] text-slate-400">{formatRelativeTime(ts)}</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 flex-shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          </aside>
        </div>

        {/* Below both columns only when the page scrolls as one; in the
            two-column layout it ends the centre column instead, or the page
            itself would scroll by the footer's height and drag both columns. */}
        {/* After both columns. In the two-column layout the columns are
            sized to leave room for it, so the page never scrolls as a whole
            and the two columns end on the same line. */}
        {siteFooter}
    </div>
  );
}

export default IntranetHomePage;