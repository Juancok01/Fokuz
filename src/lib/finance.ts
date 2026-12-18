// Utilidades y tipos del módulo de Finanzas (tableros reales en Supabase)

export type TxType = 'income' | 'expense' | 'saving';
export type PaymentMethod = 'efectivo' | 'digital' | 'tarjeta';
export type AccountType = 'cash' | 'bank' | 'digital' | 'credit_card';

export interface FinanceAccount {
	id: number;
	board_id: number;
	name: string;
	type: AccountType;
	initial_balance: number;
}

export interface FinanceBoard {
	id: number;
	title: string;
	description: string | null;
	color: string;
	initial_balance: number;
	user_id: string;
	is_owner: boolean;
	created_at: string;
	balance: number;
	month_income: number;
	month_expense: number;
	tx_count: number;
	shared_count: number;
}

export interface FinanceCategory {
	id: number;
	board_id: number;
	name: string;
	type: TxType;
	color: string | null;
	icon: string | null;
	sort_order: number;
}

export interface FinanceSubcategory {
	id: number;
	category_id: number;
	name: string;
	/** presupuesto mensual opcional */
	monthly_budget?: number | null;
}

export interface FinanceTransaction {
	id: number;
	board_id: number;
	account_id?: number | null;
	category_id: number | null;
	subcategory_id: number | null;
	amount: number;
	type: TxType;
	description: string | null;
	date: string; // YYYY-MM-DD
	payment_method: PaymentMethod | null;
	created_by: string | null;
	created_at: string;
}

export interface BoardMember {
	user_id: string;
	email: string;
	display_name: string;
	is_owner: boolean;
}

export const BOARD_COLORS = ['#00DF81', '#0ea5e9', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#64748b'];

export const PAYMENT_METHODS: { id: PaymentMethod; label: string; icon: string }[] = [
	{ id: 'efectivo', label: 'Efectivo', icon: '💵' },
	{ id: 'digital', label: 'Digital', icon: '📱' },
	{ id: 'tarjeta', label: 'Tarjeta', icon: '💳' }
];

export const ACCOUNT_TYPES: { id: AccountType; label: string; icon: string; paymentMethod: PaymentMethod }[] = [
	{ id: 'digital', label: 'Billetera digital', icon: '📱', paymentMethod: 'digital' },
	{ id: 'bank', label: 'Cuenta bancaria', icon: '🏦', paymentMethod: 'digital' },
	{ id: 'cash', label: 'Efectivo', icon: '💵', paymentMethod: 'efectivo' },
	{ id: 'credit_card', label: 'Tarjeta de crédito', icon: '💳', paymentMethod: 'tarjeta' }
];

export const accountTypeMeta = (type: string) =>
	ACCOUNT_TYPES.find((t) => t.id === type) ?? ACCOUNT_TYPES[0];

export const DEFAULT_SAVING_CATEGORIES: { name: string; type: TxType; icon: string }[] = [
	{ name: 'Fondo de emergencia', type: 'saving', icon: '🛟' },
	{ name: 'Inversión', type: 'saving', icon: '📈' },
	{ name: 'Meta', type: 'saving', icon: '🎯' }
];

export const TX_TYPES: { id: TxType; label: string; short: string; sign: string }[] = [
	{ id: 'expense', label: 'Gasto', short: 'Gastos', sign: '−' },
	{ id: 'income', label: 'Ingreso', short: 'Ingresos', sign: '+' },
	{ id: 'saving', label: 'Ahorro', short: 'Ahorros', sign: '→' }
];

/** Colores de datos validados contra la superficie oscura (#032221) */
export const CHART = {
	income: '#00DF81',
	expense: '#e66767',
	saving: '#3987e5',
	categories: ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181'],
	other: '#5b6b68'
};

/** Signo del movimiento sobre el saldo: ingreso suma; gasto y ahorro restan */
export const txSign = (type: TxType) => (type === 'income' ? 1 : -1);

export const DEFAULT_CATEGORIES: { name: string; type: TxType; icon: string }[] = [
	{ name: 'Mercado', type: 'expense', icon: '🛒' },
	{ name: 'Comida', type: 'expense', icon: '🍔' },
	{ name: 'Transporte', type: 'expense', icon: '🚌' },
	{ name: 'Servicios', type: 'expense', icon: '💡' },
	{ name: 'Hogar', type: 'expense', icon: '🏠' },
	{ name: 'Salud', type: 'expense', icon: '💊' },
	{ name: 'Ocio', type: 'expense', icon: '🎬' },
	{ name: 'Compras', type: 'expense', icon: '🛍️' },
	{ name: 'Educación', type: 'expense', icon: '📚' },
	{ name: 'Deudas', type: 'expense', icon: '🏦' },
	{ name: 'Otros', type: 'expense', icon: '📦' },
	{ name: 'Salario', type: 'income', icon: '💼' },
	{ name: 'Extra', type: 'income', icon: '✨' },
	{ name: 'Ventas', type: 'income', icon: '🏷️' },
	{ name: 'Regalo', type: 'income', icon: '🎁' },
	{ name: 'Otros', type: 'income', icon: '📥' },
	...DEFAULT_SAVING_CATEGORIES
];

export const MONTHS = [
	'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
	'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const copFormatter = new Intl.NumberFormat('es-CO', {
	style: 'currency',
	currency: 'COP',
	maximumFractionDigits: 0
});

export function formatCOP(amount: number | string): string {
	return copFormatter.format(Number(amount) || 0);
}

/** "45000" → "45.000" (para mostrar mientras se escribe) */
export function formatDigits(digits: string): string {
	if (!digits) return '0';
	return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Number(digits));
}

/** Fecha local YYYY-MM-DD (no UTC, para que de noche no salte al día siguiente) */
export function todayISO(base = new Date()): string {
	const y = base.getFullYear();
	const m = String(base.getMonth() + 1).padStart(2, '0');
	const d = String(base.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
	const [y, m, d] = iso.split('-').map(Number);
	return todayISO(new Date(y, m - 1, d + days));
}

export function monthStartISO(year: number, month: number): string {
	return todayISO(new Date(year, month, 1));
}

/** "Hoy", "Ayer" o "lun 28 oct" */
export function dayLabel(iso: string): string {
	const today = todayISO();
	if (iso === today) return 'Hoy';
	if (iso === addDaysISO(today, -1)) return 'Ayer';
	const [y, m, d] = iso.split('-').map(Number);
	const date = new Date(y, m - 1, d);
	const label = date.toLocaleDateString('es-CO', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		...(y !== new Date().getFullYear() ? { year: 'numeric' } : {})
	});
	return label.charAt(0).toUpperCase() + label.slice(1);
}

export interface WeekBucket {
	label: string; // "Sem 1"
	range: string; // "1-7"
	income: number;
	expense: number;
	current: boolean;
	future: boolean;
}

export interface SpendSlice {
	key: string;
	name: string;
	icon: string;
	total: number;
	color: string;
	subs: { name: string; total: number }[];
}

/** Tono del avance de un presupuesto: bien < 85 % ≤ alerta < 100 % ≤ excedido */
export function budgetTone(pct: number): 'good' | 'warning' | 'critical' {
	return pct >= 100 ? 'critical' : pct >= 85 ? 'warning' : 'good';
}

export function digitsOnly(value: string, max = 12): string {
	return value.replace(/\D/g, '').replace(/^0+/, '').slice(0, max);
}

// ---------------------------------------------------------------------------
// Cálculos de saldo (puros, sin estado: probados en finance.test.ts)
// ---------------------------------------------------------------------------

type TxLike = Pick<FinanceTransaction, 'type' | 'amount' | 'date'>;

/** Monto con signo sobre el saldo: ingreso suma; gasto y ahorro restan. */
export const signedAmount = (t: Pick<FinanceTransaction, 'type' | 'amount'>) =>
	txSign(t.type) * Number(t.amount);

/** Suma de los montos de un tipo de movimiento. */
export const sumByType = (list: Pick<FinanceTransaction, 'type' | 'amount'>[], type: TxType) =>
	list.reduce((s, t) => (t.type === type ? s + Number(t.amount) : s), 0);

/** Suma del presupuesto mensual de una lista de subcategorías (ignora vacíos o cero). */
export const sumSubcategoryBudgets = (subs: Pick<FinanceSubcategory, 'monthly_budget'>[]) =>
	subs.reduce((s, sub) => {
		const n = Number(sub.monthly_budget);
		return s + (Number.isFinite(n) && n > 0 ? n : 0);
	}, 0);

export interface CategoryBudgetSummary {
	category: FinanceCategory;
	limit: number;
	used: number;
	/** % del presupuesto si `limit > 0`, o % del gasto total del mes si no tiene presupuesto. */
	pct: number;
	hasBudget: boolean;
	tone: 'good' | 'warning' | 'critical';
}

/**
 * Resume el gasto del mes por categoría de gasto:
 * - Si tiene presupuesto (suma de presupuestos de sus subcategorías), mide `used / limit`.
 * - Si no tiene presupuesto pero sí tiene gastos en el mes, igual la incluye con su % del gasto total.
 */
export function summarizeCategoryBudgets(
	categories: FinanceCategory[],
	subcategories: FinanceSubcategory[],
	monthTx: Pick<FinanceTransaction, 'type' | 'amount' | 'category_id'>[]
): CategoryBudgetSummary[] {
	const limitByCat = new Map<number, number>();
	for (const s of subcategories) {
		const lim = Number(s.monthly_budget);
		if (Number.isFinite(lim) && lim > 0) {
			limitByCat.set(s.category_id, (limitByCat.get(s.category_id) ?? 0) + lim);
		}
	}

	const spentByCat = new Map<number, number>();
	let totalExpense = 0;
	for (const t of monthTx) {
		if (t.type === 'expense') {
			const amt = Number(t.amount) || 0;
			totalExpense += amt;
			if (t.category_id) {
				spentByCat.set(t.category_id, (spentByCat.get(t.category_id) ?? 0) + amt);
			}
		}
	}

	const result: CategoryBudgetSummary[] = [];
	for (const category of categories) {
		if (category.type !== 'expense') continue;
		const limit = limitByCat.get(category.id) ?? 0;
		const used = spentByCat.get(category.id) ?? 0;
		if (limit <= 0 && used <= 0) continue;
		const hasBudget = limit > 0;
		const pct = hasBudget ? (used / limit) * 100 : totalExpense > 0 ? (used / totalExpense) * 100 : 0;
		result.push({
			category,
			limit,
			used,
			pct,
			hasBudget,
			tone: hasBudget ? budgetTone(pct) : 'good'
		});
	}
	return result.sort((a, b) => {
		if (a.hasBudget !== b.hasBudget) return a.hasBudget ? -1 : 1;
		return a.hasBudget ? b.pct - a.pct || b.used - a.used : b.used - a.used;
	});
}

export interface SavingsGroup {
	key: string;
	name: string;
	icon: string;
	total: number;
	monthTotal: number;
	sharePct: number;
	subs: { name: string; total: number; monthTotal: number }[];
}

/**
 * Resume el ahorro acumulado del tablero agrupado por categoría (y subcategoría),
 * junto con lo apartado en el mes [monthStart, nextMonthStart).
 */
export function summarizeSavings(
	allTx: Pick<FinanceTransaction, 'type' | 'amount' | 'date' | 'category_id' | 'subcategory_id'>[],
	categories: Pick<FinanceCategory, 'id' | 'name' | 'icon'>[],
	subcategories: Pick<FinanceSubcategory, 'id' | 'name'>[],
	monthStart: string,
	nextMonthStart: string
): { total: number; monthTotal: number; groups: SavingsGroup[] } {
	const catMap = new Map(categories.map((c) => [c.id, c]));
	const subMap = new Map(subcategories.map((s) => [s.id, s]));
	const byCat = new Map<
		string,
		{ total: number; monthTotal: number; subs: Map<string, { total: number; monthTotal: number }> }
	>();

	let total = 0;
	let monthTotal = 0;

	for (const t of allTx) {
		if (t.type !== 'saving') continue;
		const amt = Number(t.amount) || 0;
		if (amt === 0) continue;
		const inMonth = t.date >= monthStart && t.date < nextMonthStart;
		total += amt;
		if (inMonth) monthTotal += amt;

		const key = t.category_id ? String(t.category_id) : 'none';
		const entry = byCat.get(key) ?? { total: 0, monthTotal: 0, subs: new Map() };
		entry.total += amt;
		if (inMonth) entry.monthTotal += amt;

		if (t.subcategory_id) {
			const subName = subMap.get(t.subcategory_id)?.name ?? 'Otra';
			const subEntry = entry.subs.get(subName) ?? { total: 0, monthTotal: 0 };
			subEntry.total += amt;
			if (inMonth) subEntry.monthTotal += amt;
			entry.subs.set(subName, subEntry);
		}
		byCat.set(key, entry);
	}

	const positiveTotal = [...byCat.values()].reduce((s, v) => s + (v.total > 0 ? v.total : 0), 0);

	const groups: SavingsGroup[] = [...byCat.entries()]
		.filter(([, v]) => v.total > 0)
		.map(([key, v]) => {
			const cat = key === 'none' ? undefined : catMap.get(Number(key));
			const subs = [...v.subs.entries()]
				.filter(([, s]) => s.total > 0)
				.map(([name, s]) => ({ name, total: s.total, monthTotal: s.monthTotal }))
				.sort((a, b) => b.total - a.total);
			return {
				key,
				name: cat?.name ?? 'Sin categoría',
				icon: cat?.icon ?? '🐷',
				total: v.total,
				monthTotal: v.monthTotal,
				sharePct: positiveTotal > 0 ? (v.total / positiveTotal) * 100 : 0,
				subs
			};
		})
		.sort((a, b) => b.total - a.total);

	return { total: Math.max(0, total), monthTotal, groups };
}

export interface SavingSubSummary {
	sub: FinanceSubcategory;
	cat: FinanceCategory;
	total: number;
	monthTotal: number;
	sharePct: number;
	monthlyGoal: number;
	goalPct: number;
	/** Notas/descripciones registradas en esa subcategoría (ej. vencimientos de CDTs). */
	notes: string[];
}

/**
 * Lista todas las subcategorías de ahorro del tablero con su acumulado total,
 * lo aportado en el mes seleccionado y el avance frente a su meta mensual (si tiene).
 */
export function summarizeSavingSubcategories(
	allTx: Pick<FinanceTransaction, 'type' | 'amount' | 'date' | 'subcategory_id' | 'description'>[],
	categories: FinanceCategory[],
	subcategories: FinanceSubcategory[],
	monthStart: string,
	nextMonthStart: string
): SavingSubSummary[] {
	const savingCatMap = new Map(categories.filter((c) => c.type === 'saving').map((c) => [c.id, c]));
	const totals = new Map<number, { total: number; monthTotal: number; notes: string[] }>();
	let grandTotal = 0;

	for (const t of allTx) {
		if (t.type !== 'saving' || !t.subcategory_id) continue;
		const amt = Number(t.amount) || 0;
		if (amt === 0) continue;
		const inMonth = t.date >= monthStart && t.date < nextMonthStart;
		const entry = totals.get(t.subcategory_id) ?? { total: 0, monthTotal: 0, notes: [] };
		entry.total += amt;
		if (inMonth) entry.monthTotal += amt;
		const note = t.description?.trim();
		if (amt > 0 && note && !/^saldo inicial\b/i.test(note) && !entry.notes.includes(note)) {
			entry.notes.push(note);
		}
		totals.set(t.subcategory_id, entry);
	}

	grandTotal = [...totals.values()].reduce((s, e) => s + (e.total > 0 ? e.total : 0), 0);

	const rows: SavingSubSummary[] = [];
	for (const sub of subcategories) {
		const cat = savingCatMap.get(sub.category_id);
		if (!cat) continue;
		const entry = totals.get(sub.id) ?? { total: 0, monthTotal: 0, notes: [] };
		const netTotal = Math.max(0, entry.total);
		const monthlyGoal = Number(sub.monthly_budget ?? 0) > 0 ? Number(sub.monthly_budget) : 0;
		rows.push({
			sub,
			cat,
			total: netTotal,
			monthTotal: entry.monthTotal,
			sharePct: grandTotal > 0 ? (netTotal / grandTotal) * 100 : 0,
			monthlyGoal,
			goalPct: monthlyGoal > 0 ? Math.max(0, (entry.monthTotal / monthlyGoal) * 100) : 0,
			notes: entry.notes
		});
	}

	return rows.sort((a, b) => b.total - a.total || a.sub.name.localeCompare(b.sub.name, 'es'));
}

// ---------------------------------------------------------------------------
// Cuentas y validación de saldo / pago mixto
// ---------------------------------------------------------------------------

type AccountTxLike = Pick<FinanceTransaction, 'type' | 'amount' | 'account_id'> & { id?: number };

/** Saldo actual de una cuenta = saldo inicial + ingresos − gastos − ahorros asignados a ella. */
export function accountBalance(
	account: Pick<FinanceAccount, 'id' | 'initial_balance'>,
	transactions: AccountTxLike[],
	excludeTxId?: number
): number {
	let total = Number(account.initial_balance ?? 0) || 0;
	for (const t of transactions) {
		if (t.account_id !== account.id) continue;
		if (excludeTxId !== undefined && t.id === excludeTxId) continue;
		total += signedAmount(t);
	}
	return total;
}

/** Verifica si una cuenta cubre un egreso (gasto o ahorro). Las tarjetas de crédito no se bloquean. */
export function checkAccountFunds(
	account: Pick<FinanceAccount, 'type'> | null | undefined,
	available: number,
	amount: number
): { ok: true } | { ok: false; shortfall: number } {
	if (!account || account.type === 'credit_card' || amount <= 0) return { ok: true };
	if (amount <= available) return { ok: true };
	return { ok: false, shortfall: amount - available };
}

export interface PaymentSplit {
	accountId: number | '';
	amount: number;
}

/** Valida un pago mixto: al menos 2 cuentas distintas, suma exacta y saldo suficiente en cada una. */
export function validateMixedPayment(
	splits: PaymentSplit[],
	totalAmount: number,
	accounts: Pick<FinanceAccount, 'id' | 'name' | 'type' | 'initial_balance'>[],
	transactions: AccountTxLike[],
	excludeTxId?: number
): { ok: true } | { ok: false; error: string } {
	if (totalAmount <= 0) return { ok: false, error: 'Escribe un monto mayor a 0.' };
	if (splits.length < 2) return { ok: false, error: 'Un pago mixto requiere al menos 2 cuentas.' };

	const seen = new Set<number>();
	let sum = 0;

	for (const s of splits) {
		if (s.accountId === '') return { ok: false, error: 'Elige una cuenta en cada parte del pago.' };
		if (seen.has(s.accountId)) return { ok: false, error: 'No repitas la misma cuenta en el pago mixto.' };
		seen.add(s.accountId);
		if (s.amount <= 0) return { ok: false, error: 'Cada parte del pago debe ser mayor a 0.' };

		const acc = accounts.find((a) => a.id === s.accountId);
		if (!acc) return { ok: false, error: 'Una de las cuentas seleccionadas ya no existe.' };
		const avail = accountBalance(acc, transactions, excludeTxId);
		const check = checkAccountFunds(acc, avail, s.amount);
		if (!check.ok) {
			return {
				ok: false,
				error: `En ${acc.name} solo tienes ${formatCOP(avail)} disponibles (te faltan ${formatCOP(check.shortfall)}).`
			};
		}
		sum += s.amount;
	}

	if (sum !== totalAmount) {
		const diff = totalAmount - sum;
		return {
			ok: false,
			error:
				diff > 0
					? `Faltan ${formatCOP(diff)} por asignar entre las cuentas.`
					: `La suma supera el total del gasto por ${formatCOP(-diff)}.`
		};
	}

	return { ok: true };
}

/**
 * Saldo = saldo inicial + movimientos con signo.
 * Con `beforeISO` solo cuenta los movimientos anteriores a esa fecha (saldo al inicio de ese día).
 */
export function balanceAt(initialBalance: number | string | null | undefined, list: TxLike[], beforeISO?: string) {
	const base = Number(initialBalance ?? 0) || 0;
	return list.reduce((s, t) => (beforeISO === undefined || t.date < beforeISO ? s + signedAmount(t) : s), base);
}

/** Movimientos con fecha en [startISO, endISO). */
export const txInRange = <T extends Pick<FinanceTransaction, 'date'>>(list: T[], startISO: string, endISO: string) =>
	list.filter((t) => t.date >= startISO && t.date < endISO);

/** Variación porcentual frente al período anterior; null si no hay base para comparar. */
export const pctChange = (current: number, previous: number) =>
	previous > 0 ? ((current - previous) / previous) * 100 : null;

/** Variación del saldo entre dos momentos; null si el saldo inicial es 0. */
export const balanceDeltaPct = (start: number, end: number) =>
	start !== 0 ? ((end - start) / Math.abs(start)) * 100 : null;

/** Capacidad de ahorro: lo que queda de los ingresos tras los gastos, en %. */
export const savingsRatePct = (income: number, expense: number) =>
	income > 0 ? ((income - expense) / income) * 100 : 0;

/**
 * Cierre estimado del mes en curso: proyecta el gasto diario promedio a todo el mes.
 * Los ahorros ya apartados se descuentan tal cual (no se proyectan).
 */
export function projectedMonthClose(opts: {
	startBalance: number;
	income: number;
	expense: number;
	saved: number;
	dayOfMonth: number;
	daysInMonth: number;
}) {
	const elapsed = Math.max(1, opts.dayOfMonth);
	return opts.startBalance + opts.income - opts.saved - (opts.expense / elapsed) * opts.daysInMonth;
}
