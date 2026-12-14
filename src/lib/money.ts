// Pure finance maths. Everything is computed in integer cents so totals always match.
export type Currency = "TRY" | "EUR" | "USD" | "GBP";
export const CURRENCIES: Currency[] = ["TRY", "EUR", "USD", "GBP"];

export const toCents = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100);
export const fromCents = (c: number) => c / 100;
export const round2 = (n: number) => fromCents(toCents(n));

/** amount × rate rounded to cents exactly as PostgreSQL numeric does (rate has 8 decimals, halves round up). */
export function toBase(amount: number, rate: number) {
  const n = BigInt(toCents(amount)) * BigInt(Math.round(rate * 1e8)), d = BigInt(1e8);
  return Number((n + d / BigInt(2)) / d) / 100;
}

export interface Share { traveler_id: string; amount: number }
export interface TravelerLite { id: string; name: string; party_id: string | null }

/** Split an amount by integer/decimal weights; leftover cents go to the largest remainders. */
export function splitByWeight(amount: number, weights: { id: string; weight: number }[]): Share[] {
  const list = weights.filter((w) => w.weight > 0);
  const total = list.reduce((s, w) => s + w.weight, 0);
  if (!list.length || total <= 0) return [];
  const cents = toCents(amount);
  const raw = list.map((w, i) => ({ i, id: w.id, exact: (cents * w.weight) / total }));
  const floor = raw.map((r) => Math.floor(r.exact + 1e-9));
  let left = cents - floor.reduce((a, b) => a + b, 0);
  const order = [...raw].sort((a, b) => b.exact - Math.floor(b.exact + 1e-9) - (a.exact - Math.floor(a.exact + 1e-9)) || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) floor[order[k].i]++;
  return raw.map((r, i) => ({ traveler_id: r.id, amount: fromCents(floor[i]) }));
}

export const splitEqual = (amount: number, ids: string[]) => splitByWeight(amount, ids.map((id) => ({ id, weight: 1 })));

/** Each couple/family pays one equal part (singles count as their own unit); the part is divided inside the unit. */
export function splitByParty(amount: number, travelers: TravelerLite[]): Share[] {
  const units = new Map<string, string[]>();
  for (const t of travelers) {
    const key = t.party_id ?? `solo:${t.id}`;
    units.set(key, [...(units.get(key) ?? []), t.id]);
  }
  return splitByWeight(amount, [...units.keys()].map((id) => ({ id, weight: 1 }))).flatMap((u) => splitEqual(u.amount, units.get(u.traveler_id)!));
}

export interface ExpenseLite { id: string; paid_by: string | null; amount_base: number; is_personal: boolean }
export interface ShareLite { expense_id: string; traveler_id: string; amount_base: number }
export interface SettlementLite { from_traveler: string; to_traveler: string; amount: number; status: string }

/** Positive balance: others owe this person. Only confirmed settlements count. Returns cents. */
export function computeBalances(expenses: ExpenseLite[], shares: ShareLite[], settlements: SettlementLite[]): Map<string, number> {
  const bal = new Map<string, number>();
  const add = (id: string, c: number) => bal.set(id, (bal.get(id) ?? 0) + c);
  const common = new Set<string>();
  for (const e of expenses) {
    if (e.is_personal || !e.paid_by) continue;
    common.add(e.id);
    add(e.paid_by, toCents(e.amount_base));
  }
  for (const s of shares) if (common.has(s.expense_id)) add(s.traveler_id, -toCents(s.amount_base));
  for (const s of settlements) {
    if (s.status !== "confirmed") continue;
    add(s.from_traveler, toCents(s.amount));
    add(s.to_traveler, -toCents(s.amount));
  }
  return bal;
}

/** Merge person balances into couple/family balances. */
export function balancesByParty(bal: Map<string, number>, travelers: TravelerLite[]): Map<string, number> {
  const out = new Map<string, number>();
  const party = new Map(travelers.map((t) => [t.id, t.party_id ?? t.id]));
  for (const [id, c] of bal) {
    const key = party.get(id) ?? id;
    out.set(key, (out.get(key) ?? 0) + c);
  }
  return out;
}

export interface Transfer { from: string; to: string; amount: number }

function greedy(entries: [string, number][]): Transfer[] {
  const debt = entries.filter(([, c]) => c < 0).map(([id, c]) => ({ id, c: -c })).sort((a, b) => b.c - a.c);
  const cred = entries.filter(([, c]) => c > 0).map(([id, c]) => ({ id, c })).sort((a, b) => b.c - a.c);
  const out: Transfer[] = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const c = Math.min(debt[i].c, cred[j].c);
    out.push({ from: debt[i].id, to: cred[j].id, amount: fromCents(c) });
    debt[i].c -= c; cred[j].c -= c;
    if (debt[i].c === 0) i++;
    if (cred[j].c === 0) j++;
  }
  return out;
}

/**
 * Fewest possible transfers. n people split into k independent zero-sum groups need n-k transfers,
 * so we maximise k with a subset DP (exact up to 15 people with a balance, greedy beyond that).
 */
export function minimalTransfers(bal: Map<string, number>): Transfer[] {
  const e = [...bal.entries()].filter(([, c]) => c !== 0);
  const n = e.length;
  if (n === 0) return [];
  if (n > 15) return greedy(e);
  const size = 1 << n;
  const sum = new Float64Array(size);
  for (let m = 1; m < size; m++) {
    const low = m & -m;
    sum[m] = sum[m ^ low] + e[31 - Math.clz32(low)][1];
  }
  // best[m]: most zero-sum prefixes when people of m are added one by one
  const best = new Int8Array(size);
  const prev = new Int8Array(size).fill(-1);
  for (let m = 1; m < size; m++) {
    let b = -1;
    for (let i = 0; i < n; i++) if (m & (1 << i) && best[m ^ (1 << i)] > b) { b = best[m ^ (1 << i)]; prev[m] = i; }
    best[m] = b + (sum[m] === 0 ? 1 : 0);
  }
  const out: Transfer[] = [];
  let m = size - 1;
  let group: [string, number][] = [];
  while (m) {
    const i = prev[m];
    group.push(e[i]);
    m ^= 1 << i;
    if (sum[m] === 0) { out.push(...greedy(group)); group = []; }
  }
  return out;
}

export function fmtMoney(amount: number, currency: string, locale = "tr", digits?: number) {
  const n = Number(amount) || 0;
  const d = digits ?? (Number.isInteger(round2(n)) ? 0 : 2);
  return new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-GB", { style: "currency", currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
}
