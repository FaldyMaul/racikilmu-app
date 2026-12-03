/**
 * The worked-example scene kit ("Claude motion", Module 10/11 motion guide §6.1): a small isometric 3D world made
 * of flat-shaded props, brought to life by a few kinds of motion, with HTML labels pinned to the props.
 *
 * One catalogue for everyone: the AI director's prompt lists it, the server checks scenes against it, and the
 * browser runtime (server/vendor/casekit.js) draws exactly these kinds. Add a prop here AND in casekit.js.
 */

export type Tone = 'navy' | 'coral' | 'good' | 'bad' | 'amber' | 'slate' | 'violet' | 'sand';
export const TONES: Tone[] = ['navy', 'coral', 'good', 'bad', 'amber', 'slate', 'violet', 'sand'];

export type PropKind =
  | 'person' | 'crowd'
  | 'shop' | 'stall' | 'counter' | 'office' | 'factory' | 'warehouse' | 'house' | 'bank' | 'cafe'
  | 'truck' | 'motorbike' | 'cart'
  | 'boxes' | 'shelf' | 'conveyor' | 'machine' | 'oven' | 'jars' | 'cups'
  | 'coins' | 'cash' | 'safe'
  | 'phone' | 'laptop' | 'screen' | 'server' | 'documents' | 'calendar' | 'clock'
  | 'gate' | 'funnel' | 'tank' | 'scale' | 'target' | 'chart' | 'sign' | 'lock' | 'magnifier' | 'lightbulb' | 'trophy' | 'tree';

/** Every prop with what it can stand for (the director picks by meaning, not by looks). */
export const PROPS: { kind: PropKind; use: string; fill?: boolean }[] = [
  { kind: 'person', use: 'one customer, worker, owner or student' },
  { kind: 'crowd', use: 'a group of customers, users or staff ("count": 2-8 people)' },
  { kind: 'shop', use: 'a shop, store, outlet or branch' },
  { kind: 'stall', use: 'a market stall, booth, kiosk or warung' },
  { kind: 'counter', use: 'a checkout, cashier desk, service desk or reception' },
  { kind: 'office', use: 'a head office, company, bank branch building or agency' },
  { kind: 'factory', use: 'a factory, kitchen workshop or production site' },
  { kind: 'warehouse', use: 'a warehouse, depot, stockroom' },
  { kind: 'house', use: 'a home, household, small home business' },
  { kind: 'bank', use: 'a bank, investor, lender or financial institution' },
  { kind: 'cafe', use: 'a café or restaurant table' },
  { kind: 'truck', use: 'delivery, logistics, shipment, supplier' },
  { kind: 'motorbike', use: 'a courier or ride-hailing driver (ojek)' },
  { kind: 'cart', use: 'a shopping cart, an order, a basket' },
  { kind: 'boxes', use: 'stock, inventory, parcels, orders ("count": 1-12; can fill)', fill: true },
  { kind: 'shelf', use: 'shelves with products, a product range' },
  { kind: 'conveyor', use: 'a production or process line, a pipeline of work' },
  { kind: 'machine', use: 'a machine, equipment, a washer, a tool' },
  { kind: 'oven', use: 'an oven, cooking, baking, a production step' },
  { kind: 'jars', use: 'jars of product: cookies, sambal, packaged food ("count": 1-8; can fill)', fill: true },
  { kind: 'cups', use: 'cups of coffee or drinks sold ("count": 1-8; can fill)', fill: true },
  { kind: 'coins', use: 'money, revenue, cost, profit, cash in hand (a stack; can fill)', fill: true },
  { kind: 'cash', use: 'banknotes: payment, salary, budget, investment (a stack; can fill)', fill: true },
  { kind: 'safe', use: 'savings, reserves, a vault, cash kept back' },
  { kind: 'phone', use: 'a mobile app, a customer on a phone, WhatsApp, QRIS payment' },
  { kind: 'laptop', use: 'a computer, spreadsheet work, an analyst' },
  { kind: 'screen', use: 'a dashboard, report, monitor with a chart (can fill)', fill: true },
  { kind: 'server', use: 'servers, a data centre, IT system, cloud, an AI model ("count": 1-4 racks)' },
  { kind: 'documents', use: 'documents, contracts, invoices, policies, records' },
  { kind: 'calendar', use: 'a schedule, deadline, month, plan' },
  { kind: 'clock', use: 'time, waiting time, a deadline, speed' },
  { kind: 'gate', use: 'a check, approval, control point, a decision gate' },
  { kind: 'funnel', use: 'data or leads coming in and being filtered, a sales funnel' },
  { kind: 'tank', use: 'a reserve that fills or drains: cash balance, budget, capacity (can fill)', fill: true },
  { kind: 'scale', use: 'a balance: weighing two options, costs against benefits ("tip")' },
  { kind: 'target', use: 'a goal, a target, accuracy, a KPI' },
  { kind: 'chart', use: 'a 3D bar chart on a pad: growth, comparison (can fill)', fill: true },
  { kind: 'sign', use: 'a signpost, a rule, a price board, a notice' },
  { kind: 'lock', use: 'security, privacy, protection, compliance' },
  { kind: 'magnifier', use: 'an audit, an inspection, analysis, looking closer' },
  { kind: 'lightbulb', use: 'an idea, an insight, an innovation' },
  { kind: 'trophy', use: 'a win, the best option, success' },
  { kind: 'tree', use: 'a park, nature, decoration (use sparingly)' },
];
export const PROP_KINDS = PROPS.map((p) => p.kind);

export type ItemKind = 'dot' | 'coin' | 'cash' | 'box' | 'person' | 'doc' | 'data';
export const ITEMS: ItemKind[] = ['dot', 'coin', 'cash', 'box', 'person', 'doc', 'data'];

export type ActionKind = 'appear' | 'label' | 'flow' | 'queue' | 'fill' | 'move' | 'alert' | 'ok' | 'tip' | 'focus' | 'dim' | 'stamp' | 'shatter';
/** The motions, with the fields each one reads (for the director's prompt). */
export const ACTIONS: { kind: ActionKind; fields: string; use: string }[] = [
  { kind: 'appear', fields: '"targets": [ids]', use: 'props pop in one after another (props without "appear" are there from the start)' },
  { kind: 'label', fields: '"target", "text" (max 4 words), "tone"; optional "value" (+ "from", "unit") to count a number up', use: 'a label pinned above a prop' },
  { kind: 'flow', fields: '"from", "to", "item" (dot|coin|cash|box|person|doc|data), "rate" (items per second, 1-4), "until", "tone"', use: 'things moving from one prop to another: money, goods, customers, data' },
  { kind: 'queue', fields: '"target", "count" (0-10), optional "from"', use: 'a line of people forming (or shrinking) in front of a prop' },
  { kind: 'fill', fields: '"target" (a prop that can fill), "to" (0-1), optional "from"', use: 'a tank, stack, chart or screen rising or draining' },
  { kind: 'move', fields: '"target", "to" (a prop id)', use: 'a prop travels next to another prop (a truck delivers, a courier leaves)' },
  { kind: 'alert', fields: '"target", optional "until"', use: 'a problem: red pulsing ring, the prop shakes' },
  { kind: 'ok', fields: '"target"', use: 'fixed or healthy: green ring' },
  { kind: 'tip', fields: '"target" (a scale), "side" (left|right)', use: 'the balance tips to one side' },
  { kind: 'focus', fields: '"target", optional "until"', use: 'the camera moves in on one prop; the others fade back' },
  { kind: 'dim', fields: '"targets": [ids]', use: 'props fade back (no longer relevant)' },
  { kind: 'stamp', fields: '"target", "mark" (x|check)', use: 'a big ✗ or ✓ stamp over a prop' },
  { kind: 'shatter', fields: '"target"', use: 'a wrong idea breaks apart (use in the mistake beat)' },
];
export const ACTION_KINDS = ACTIONS.map((a) => a.kind);

export interface SceneProp { id: string; kind: PropKind; label?: string; row?: 'back' | 'mid' | 'front'; near?: string; tone?: Tone; count?: number }
export interface SceneAction {
  at: number;                 // when, as a share of the scene's length (0 = start, 1 = end)
  do: ActionKind;
  target?: string; targets?: string[]; from?: string; to?: string;
  item?: ItemKind; rate?: number; until?: number; tone?: Tone;
  text?: string; value?: number; fromValue?: number; unit?: string;
  count?: number; level?: number; fromLevel?: number; side?: 'left' | 'right'; mark?: 'x' | 'check';
}
export interface SceneChip { text: string; tone: Tone; at: number }
/** One living scene of a worked example. */
export interface Scene { props: SceneProp[]; actions: SceneAction[]; chips?: SceneChip[] }

const num = (x: unknown, lo: number, hi: number, d: number) => { const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
/** Shorten at a word boundary (with …) instead of cutting a word in half. */
const str = (x: unknown, max: number) => {
  const t = String(x ?? '').replace(/\s+/g, ' ').trim(); if (t.length <= max) return t;
  const cut = t.slice(0, max - 1); const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[,;:.\s-]+$/, '')}…`;
};
const tone = (x: unknown, d: Tone = 'navy'): Tone => (TONES.includes(x as Tone) ? (x as Tone) : d);
/** Synonyms the AI tends to use for props that exist under another name. */
const KIND_ALIAS: Record<string, PropKind> = {
  people: 'crowd', customer: 'person', customers: 'crowd', worker: 'person', staff: 'crowd', store: 'shop', outlet: 'shop', kiosk: 'stall', booth: 'stall', warung: 'stall',
  desk: 'counter', cashier: 'counter', checkout: 'counter', building: 'office', company: 'office', kitchen: 'factory', depot: 'warehouse', home: 'house',
  van: 'truck', courier: 'motorbike', scooter: 'motorbike', box: 'boxes', parcel: 'boxes', stock: 'boxes', inventory: 'boxes', product: 'boxes', jar: 'jars', cup: 'cups', coffee: 'cups',
  coin: 'coins', money: 'coins', banknotes: 'cash', wallet: 'cash', vault: 'safe', app: 'phone', mobile: 'phone', computer: 'laptop', dashboard: 'screen', monitor: 'screen',
  servers: 'server', cloud: 'server', database: 'server', document: 'documents', invoice: 'documents', contract: 'documents', report: 'documents', schedule: 'calendar', timer: 'clock',
  door: 'gate', check: 'gate', filter: 'funnel', balance: 'scale', goal: 'target', bars: 'chart', graph: 'chart', board: 'sign', shield: 'lock', idea: 'lightbulb', award: 'trophy',
};
export const propKindOf = (x: unknown): PropKind | null => {
  const k = String(x ?? '').toLowerCase().trim();
  if (PROP_KINDS.includes(k as PropKind)) return k as PropKind;
  return KIND_ALIAS[k] ?? null;
};

/**
 * Make a scene the AI wrote safe to draw: known props only (unknown kinds are mapped or dropped), at most 12 props,
 * actions that point at existing props, times between 0 and 0.95, short labels. Returns null when nothing is left.
 */
export function cleanScene(raw: any): Scene | null {
  if (!raw || !Array.isArray(raw.props)) return null;
  const props: SceneProp[] = []; const ids = new Set<string>();
  for (const p of raw.props.slice(0, 16)) {
    const kind = propKindOf(p?.kind); if (!kind) continue;
    let id = str(p?.id, 24).replace(/[^\w-]/g, '') || `${kind}${props.length + 1}`;
    while (ids.has(id)) id = `${id}_`;
    ids.add(id);
    props.push({ id, kind, label: p?.label ? str(p.label, 28) : undefined, row: ['back', 'mid', 'front'].includes(p?.row) ? p.row : undefined,
      near: p?.near ? str(p.near, 24) : undefined, tone: p?.tone ? tone(p.tone) : undefined, count: p?.count != null ? num(p.count, 1, 12, 3) : undefined });
    if (props.length >= 12) break;
  }
  for (const p of props) if (p.near && (!ids.has(p.near) || p.near === p.id)) p.near = undefined;
  if (!props.length) return null;
  const has = (id: unknown) => typeof id === 'string' && ids.has(id);
  const actions: SceneAction[] = [];
  for (const a of Array.isArray(raw.actions) ? raw.actions.slice(0, 24) : []) {
    const kind = String(a?.do ?? a?.kind ?? '') as ActionKind; if (!ACTION_KINDS.includes(kind)) continue;
    const at = num(a?.at, 0, 0.95, 0.1);
    // a camera move-in without an end would hold the close-up for the rest of the beat: it ends by itself
    const until = a?.until != null ? num(a.until, at + 0.05, 1, 1) : kind === 'focus' ? Math.min(1, at + 0.3) : undefined;
    const base: SceneAction = { at, do: kind, ...(until != null ? { until } : {}) };
    switch (kind) {
      case 'appear': case 'dim': {
        const targets = (Array.isArray(a.targets) ? a.targets : [a.target]).filter(has).slice(0, 12);
        if (targets.length) actions.push({ ...base, targets }); break;
      }
      case 'label': {
        if (!has(a.target)) break;
        // a label whose words already hold the number ("14 attack methods") is not counted up again ("… 14 methods")
        const text = str(a.text, 32); const value = a.value != null && Number.isFinite(Number(a.value)) && !/\d/.test(text) ? Number(a.value) : undefined;
        if (!text && value == null) break;
        actions.push({ ...base, target: a.target, text, tone: tone(a.tone, 'navy'), ...(value != null ? { value, fromValue: a.from != null && Number.isFinite(Number(a.from)) ? Number(a.from) : 0, unit: str(a.unit, 10) } : {}) }); break;
      }
      case 'flow': {
        if (!has(a.from) || !has(a.to) || a.from === a.to) break;
        actions.push({ ...base, from: a.from, to: a.to, item: ITEMS.includes(a.item) ? a.item : 'dot', rate: num(a.rate, 0.5, 4, 2), tone: tone(a.tone, 'coral'), until: until ?? Math.min(1, at + 0.5) }); break;
      }
      case 'queue': if (has(a.target)) actions.push({ ...base, target: a.target, count: num(a.count, 0, 10, 4), fromValue: a.from != null ? num(a.from, 0, 10, 0) : 0 }); break;
      case 'fill': {
        if (!has(a.target)) break;
        const fillable = PROPS.find((x) => x.kind === props.find((p) => p.id === a.target)?.kind)?.fill;
        if (fillable) actions.push({ ...base, target: a.target, level: num(a.to ?? a.level, 0, 1, 1), fromLevel: a.from != null ? num(a.from, 0, 1, 0) : undefined }); break;
      }
      case 'move': if (has(a.target) && has(a.to) && a.target !== a.to) actions.push({ ...base, target: a.target, to: a.to }); break;
      case 'tip': if (has(a.target) && props.find((p) => p.id === a.target)?.kind === 'scale') actions.push({ ...base, target: a.target, side: a.side === 'left' ? 'left' : 'right' }); break;
      case 'stamp': if (has(a.target)) actions.push({ ...base, target: a.target, mark: a.mark === 'check' ? 'check' : 'x' }); break;
      default: if (has(a.target)) actions.push({ ...base, target: a.target });
    }
  }
  actions.sort((x, y) => x.at - y.at);
  for (const st of actions.filter((a) => a.do === 'stamp')) { const sh = actions.find((a) => a.do === 'shatter' && a.target === st.target); if (sh && sh.at <= st.at) st.at = Math.max(0, sh.at - 0.08); }
  actions.sort((x, y) => x.at - y.at);
  const focus = actions.filter((a) => a.do === 'focus');
  for (const extra of focus.slice(2)) actions.splice(actions.indexOf(extra), 1);
  const kept = focus.slice(0, 2); if (kept.length === 2 && (kept[0].until ?? 1) > kept[1].at - 0.05) kept[0].until = Math.max(kept[0].at + 0.08, kept[1].at - 0.05);
  const chips = Array.isArray(raw.chips) ? raw.chips.slice(0, 3).map((c: any) => ({ text: str(c?.text, 48), tone: tone(c?.tone, 'navy'), at: num(c?.at, 0, 0.95, 0.5) })).filter((c: SceneChip) => c.text) : undefined;
  return { props, actions, ...(chips?.length ? { chips } : {}) };
}

/** Every number written on a scene (labels, counted values, chips), for the "numbers come from the sources" check. */
export function sceneNumbers(sc?: Scene): string[] {
  if (!sc) return [];
  const out: string[] = [];
  for (const a of sc.actions) { if (a.text) out.push(a.text); if (a.value != null) out.push(String(Math.abs(a.value))); }
  for (const c of sc.chips ?? []) out.push(c.text);
  for (const p of sc.props) if (p.label) out.push(p.label);
  return out;
}

/** The kit as text for the AI director (kept short: names and meanings only). */
export function kitGuide() {
  return `PROPS (choose by meaning; "count" where noted): ${PROPS.map((p) => `${p.kind} = ${p.use}`).join('; ')}.
MOTIONS (each action: {"at": 0-0.95 share of the scene, "do": kind, ...fields}): ${ACTIONS.map((a) => `${a.kind} {${a.fields}}: ${a.use}`).join('; ')}.
Tones: ${TONES.join(', ')} (bad = problem, good = fixed/healthy, coral = focus, navy = neutral).`;
}
