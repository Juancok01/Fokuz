import { describe, expect, it } from 'vitest';
import {
	accountBalance,
	addDaysISO,
	balanceAt,
	balanceDeltaPct,
	budgetTone,
	checkAccountFunds,
	digitsOnly,
	formatCOP,
	formatDigits,
	monthStartISO,
	pctChange,
	projectedMonthClose,
	savingsRatePct,
	signedAmount,
	sumByType,
	sumSubcategoryBudgets,
	summarizeCategoryBudgets,
	summarizeSavings,
	summarizeSavingSubcategories,
	txInRange,
	validateMixedPayment,
	type TxType
} from './finance';

const tx = (type: TxType, amount: number | string, date = '2026-11-12') => ({ type, amount: amount as number, date });

// Caso real probado en producción durante la auditoría:
// saldo inicial 1.000.000, ingreso 2.000.000, gasto 300.000, ahorro 200.000
const MOVIMIENTOS = [tx('income', 2_000_000), tx('expense', 300_000), tx('saving', 200_000)];

describe('saldo', () => {
	it('ingreso suma; gasto y ahorro restan', () => {
		expect(signedAmount(tx('income', 100))).toBe(100);
		expect(signedAmount(tx('expense', 100))).toBe(-100);
		expect(signedAmount(tx('saving', 100))).toBe(-100);
	});

	it('1.000.000 + 2.000.000 − 300.000 − 200.000 = 2.500.000', () => {
		expect(balanceAt(1_000_000, MOVIMIENTOS)).toBe(2_500_000);
	});

	it('acepta saldo inicial negativo (deuda)', () => {
		expect(balanceAt(-500_000, [tx('income', 100_000), tx('expense', 60_000)])).toBe(-460_000);
	});

	it('Supabase devuelve montos numéricos como texto: igual suma bien', () => {
		expect(balanceAt('1000000', [tx('income', '2000000'), tx('expense', '300000.50')])).toBeCloseTo(2_699_999.5);
	});

	it('saldo inicial vacío cuenta como 0', () => {
		expect(balanceAt(null, [tx('income', 50)])).toBe(50);
		expect(balanceAt(undefined, [])).toBe(0);
	});

	it('balanceAt con fecha solo cuenta movimientos anteriores a ese día', () => {
		const list = [tx('income', 100, '2026-10-31'), tx('income', 50, '2026-11-01'), tx('expense', 30, '2026-11-15')];
		expect(balanceAt(0, list, '2026-11-01')).toBe(100); // saldo al inicio de noviembre
		expect(balanceAt(0, list, '2026-12-01')).toBe(120); // saldo al cierre de noviembre
	});

	it('maneja más de 1000 movimientos (ya no se cortan en la carga)', () => {
		const many = Array.from({ length: 1500 }, () => tx('income', 1000));
		expect(balanceAt(0, many)).toBe(1_500_000);
	});
});

describe('totales del mes', () => {
	it('suma por tipo', () => {
		expect(sumByType(MOVIMIENTOS, 'income')).toBe(2_000_000);
		expect(sumByType(MOVIMIENTOS, 'expense')).toBe(300_000);
		expect(sumByType(MOVIMIENTOS, 'saving')).toBe(200_000);
	});

	it('suma presupuestos mensuales de subcategorías ignorando vacíos y ceros', () => {
		expect(
			sumSubcategoryBudgets([
				{ monthly_budget: 200_000 },
				{ monthly_budget: null },
				{ monthly_budget: undefined },
				{ monthly_budget: 0 },
				{ monthly_budget: '150000' as unknown as number }
			])
		).toBe(350_000);
		expect(sumSubcategoryBudgets([])).toBe(0);
	});

	it('resume gastado vs presupuesto total por categoría y ordena por porcentaje', () => {
		const cats = [
			{ id: 1, board_id: 1, name: 'Hogar', type: 'expense' as TxType, color: null, icon: '🏠', sort_order: 1 },
			{ id: 2, board_id: 1, name: 'Mercado', type: 'expense' as TxType, color: null, icon: '🛒', sort_order: 2 },
			{ id: 3, board_id: 1, name: 'Ocio', type: 'expense' as TxType, color: null, icon: '🎬', sort_order: 3 },
			{ id: 4, board_id: 1, name: 'Enero', type: 'saving' as TxType, color: null, icon: '⛽', sort_order: 4 }
		];
		const subs = [
			{ id: 10, category_id: 1, name: 'Gas', monthly_budget: 10_000 },
			{ id: 11, category_id: 1, name: 'Luz', monthly_budget: 45_000 },
			{ id: 12, category_id: 2, name: 'D1', monthly_budget: 200_000 },
			{ id: 13, category_id: 3, name: 'Cine', monthly_budget: null },
			{ id: 14, category_id: 4, name: 'Enero', monthly_budget: 4_000_000 }
		];
		const txs = [
			{ type: 'expense' as TxType, amount: 60_000, category_id: 1 },
			{ type: 'expense' as TxType, amount: 100_000, category_id: 2 },
			{ type: 'expense' as TxType, amount: 40_000, category_id: 3 }, // sin presupuesto, pero con gasto
			{ type: 'income' as TxType, amount: 500_000, category_id: 1 } // ingresos no cuentan como gasto
		];

		const res = summarizeCategoryBudgets(cats, subs, txs);
		expect(res).toHaveLength(3); // incluye Hogar, Mercado y Ocio (con gasto); excluye Enero (ahorro)
		expect(res[0].category.name).toBe('Hogar');
		expect(res[0].hasBudget).toBe(true);
		expect(res[0].limit).toBe(55_000);
		expect(res[0].used).toBe(60_000);
		expect(res[0].tone).toBe('critical');
		expect(res[1].category.name).toBe('Mercado');
		expect(res[1].hasBudget).toBe(true);
		expect(res[1].limit).toBe(200_000);
		expect(res[1].used).toBe(100_000);
		expect(res[1].pct).toBe(50);
		expect(res[1].tone).toBe('good');
		expect(res[2].category.name).toBe('Ocio');
		expect(res[2].hasBudget).toBe(false);
		expect(res[2].used).toBe(40_000);
		expect(res[2].pct).toBe(20); // 40.000 de 200.000 de gasto total del mes
	});

	it('resume ahorro acumulado por categoría y subcategoría separando el mes actual', () => {
		const cats = [
			{ id: 1, name: 'CDT', icon: '🏦' },
			{ id: 2, name: 'Bolsillo', icon: '🎯' }
		];
		const subs = [
			{ id: 10, name: 'CDT Nu' },
			{ id: 11, name: 'Viajes' }
		];
		const txs = [
			{ type: 'saving' as TxType, amount: 1_000_000, date: '2026-11-15', category_id: 1, subcategory_id: 10 },
			{ type: 'saving' as TxType, amount: 500_000, date: '2026-12-05', category_id: 1, subcategory_id: 10 },
			{ type: 'saving' as TxType, amount: 500_000, date: '2026-12-10', category_id: 2, subcategory_id: 11 },
			{ type: 'expense' as TxType, amount: 200_000, date: '2026-12-10', category_id: 1, subcategory_id: null }
		];

		const res = summarizeSavings(txs, cats, subs, '2026-12-01', '2027-01-01');
		expect(res.total).toBe(2_000_000);
		expect(res.monthTotal).toBe(1_000_000);
		expect(res.groups).toHaveLength(2);
		expect(res.groups[0].name).toBe('CDT');
		expect(res.groups[0].total).toBe(1_500_000);
		expect(res.groups[0].monthTotal).toBe(500_000);
		expect(res.groups[0].sharePct).toBe(75);
		expect(res.groups[0].subs).toEqual([{ name: 'CDT Nu', total: 1_500_000, monthTotal: 500_000 }]);
		expect(res.groups[1].name).toBe('Bolsillo');
		expect(res.groups[1].total).toBe(500_000);
	});

	it('lista subcategorías de ahorro con acumulado, mes actual y meta mensual', () => {
		const cats = [
			{ id: 1, board_id: 1, name: 'Skandia', type: 'saving' as TxType, color: null, icon: '📈', sort_order: 1 },
			{ id: 2, board_id: 1, name: 'Mercado', type: 'expense' as TxType, color: null, icon: '🛒', sort_order: 2 }
		];
		const subs = [
			{ id: 10, category_id: 1, name: 'Fondo emergencia', monthly_budget: 1_000_000 },
			{ id: 11, category_id: 1, name: 'Viaje', monthly_budget: null },
			{ id: 12, category_id: 2, name: 'D1', monthly_budget: 200_000 }
		];
		const txs = [
			{ type: 'saving' as TxType, amount: 1_500_000, date: '2026-11-10', subcategory_id: 10, description: 'Saldo inicial' },
			{ type: 'saving' as TxType, amount: 500_000, date: '2026-12-05', subcategory_id: 10, description: 'CDT vence 29 de marzo' }
		];

		const res = summarizeSavingSubcategories(txs, cats, subs, '2026-12-01', '2027-01-01');
		expect(res).toHaveLength(2); // solo subcategorías de categorías tipo saving
		expect(res[0].sub.name).toBe('Fondo emergencia');
		expect(res[0].total).toBe(2_000_000);
		expect(res[0].monthTotal).toBe(500_000);
		expect(res[0].goalPct).toBe(50);
		expect(res[0].notes).toEqual(['CDT vence 29 de marzo']);
		expect(res[1].sub.name).toBe('Viaje');
		expect(res[1].total).toBe(0);
		expect(res[1].notes).toEqual([]);
	});

	it('retiro de ahorro (saving negativo) resta del ahorro y suma a la cuenta y saldo sin inflar ingresos', () => {
		const cats = [{ id: 1, board_id: 1, name: 'Lulo', type: 'saving' as TxType, color: null, icon: '✨', sort_order: 1 }];
		const subs = [{ id: 10, category_id: 1, name: 'Juan', monthly_budget: null }];
		const luloAcc = { id: 5, name: 'Lulo', type: 'digital' as const, initial_balance: 100_000 };
		const txs = [
			{ id: 1, type: 'saving' as TxType, amount: 5_000_000, date: '2026-11-30', category_id: 1, subcategory_id: 10, account_id: null, description: 'CDT vence 29 de marzo' },
			{ id: 2, type: 'saving' as TxType, amount: -2_000_000, date: '2026-12-18', category_id: 1, subcategory_id: 10, account_id: 5, description: 'Retiro parcial CDT' }
		];

		const sav = summarizeSavings(txs, cats, subs, '2026-12-01', '2027-01-01');
		expect(sav.total).toBe(3_000_000);
		expect(sav.groups[0].total).toBe(3_000_000);

		const subSav = summarizeSavingSubcategories(txs, cats, subs, '2026-12-01', '2027-01-01');
		expect(subSav[0].total).toBe(3_000_000);

		// El saldo disponible del tablero y de la cuenta Lulo suben +2.000.000
		expect(balanceAt(5_000_000, txs)).toBe(2_000_000);
		expect(accountBalance(luloAcc, txs)).toBe(2_100_000);
		// No altera ingresos ni gastos
		expect(sumByType(txs, 'income')).toBe(0);
		expect(sumByType(txs, 'expense')).toBe(0);
	});

	it('filtra por rango [inicio, fin) del mes', () => {
		const list = [tx('income', 1, '2026-10-31'), tx('income', 2, '2026-11-01'), tx('income', 3, '2026-11-30'), tx('income', 4, '2026-12-01')];
		const nov = txInRange(list, monthStartISO(2026, 10), monthStartISO(2026, 11));
		expect(nov.map((t) => t.amount)).toEqual([2, 3]);
	});

	it('capacidad de ahorro: (ingresos − gastos) / ingresos', () => {
		expect(savingsRatePct(2_000_000, 300_000)).toBe(85);
		expect(savingsRatePct(0, 300_000)).toBe(0); // sin ingresos no se divide por 0
		expect(savingsRatePct(100, 150)).toBe(-50);
	});

	it('cierre estimado proyecta el gasto diario promedio y descuenta lo ahorrado', () => {
		// día 12 de un mes de 30: 300.000 de gasto → 25.000/día → 750.000 en el mes
		expect(
			projectedMonthClose({ startBalance: 1_000_000, income: 2_000_000, expense: 300_000, saved: 200_000, dayOfMonth: 12, daysInMonth: 30 })
		).toBe(2_050_000);
	});

	it('cierre estimado el día 0 no divide por cero', () => {
		expect(Number.isFinite(projectedMonthClose({ startBalance: 0, income: 0, expense: 100, saved: 0, dayOfMonth: 0, daysInMonth: 30 }))).toBe(true);
	});
});

describe('comparaciones', () => {
	it('variación vs. mes anterior; sin base no se compara', () => {
		expect(pctChange(150, 100)).toBe(50);
		expect(pctChange(0, 100)).toBe(-100);
		expect(pctChange(100, 0)).toBeNull();
	});

	it('variación del saldo usa el valor absoluto del saldo inicial (sirve con deudas)', () => {
		expect(balanceDeltaPct(1_000_000, 2_500_000)).toBe(150);
		expect(balanceDeltaPct(-500_000, -460_000)).toBe(8); // la deuda bajó: mejora
		expect(balanceDeltaPct(0, 100)).toBeNull();
	});

	it('tono del presupuesto: <85 bien, 85–99 alerta, ≥100 excedido', () => {
		expect(budgetTone(84)).toBe('good');
		expect(budgetTone(85)).toBe('warning');
		expect(budgetTone(100)).toBe('critical');
		expect(budgetTone(133)).toBe('critical');
	});
});

describe('formato y entrada de montos', () => {
	it('formatea pesos colombianos sin decimales', () => {
		expect(formatCOP(2_500_000).replace(/\s/g, ' ')).toBe('$ 2.500.000');
		expect(formatCOP('abc').replace(/\s/g, ' ')).toBe('$ 0');
	});

	it('digitsOnly deja solo dígitos, sin ceros a la izquierda y con límite', () => {
		expect(digitsOnly('$ 1.200.000')).toBe('1200000');
		expect(digitsOnly('000450')).toBe('450');
		expect(digitsOnly('9'.repeat(20))).toHaveLength(12);
	});

	it('formatDigits muestra separadores de miles', () => {
		expect(formatDigits('1200000')).toBe('1.200.000');
		expect(formatDigits('')).toBe('0');
	});

	it('fechas locales: suma de días y primer día del mes (incluso con mes 12 o -1)', () => {
		expect(addDaysISO('2026-11-30', 1)).toBe('2026-12-01');
		expect(monthStartISO(2026, 12)).toBe('2027-01-01');
		expect(monthStartISO(2026, -1)).toBe('2025-12-01');
	});
});

describe('cuentas y pago mixto', () => {
	const nequi = { id: 1, name: 'Nequi', type: 'digital' as const, initial_balance: 50_000 };
	const efectivo = { id: 2, name: 'Efectivo', type: 'cash' as const, initial_balance: 20_000 };
	const tc = { id: 3, name: 'Visa', type: 'credit_card' as const, initial_balance: 0 };
	const txs = [
		{ id: 10, type: 'expense' as TxType, amount: 3_100, account_id: 1 },
		{ id: 11, type: 'income' as TxType, amount: 10_000, account_id: 2 }
	];

	it('calcula saldo disponible de cada cuenta y excluye el movimiento en edición', () => {
		expect(accountBalance(nequi, txs)).toBe(46_900);
		expect(accountBalance(nequi, txs, 10)).toBe(50_000);
		expect(accountBalance(efectivo, txs)).toBe(30_000);
	});

	it('bloquea gasto si excede saldo disponible, salvo tarjeta de crédito', () => {
		expect(checkAccountFunds(nequi, 46_900, 50_000)).toEqual({ ok: false, shortfall: 3_100 });
		expect(checkAccountFunds(nequi, 46_900, 46_900)).toEqual({ ok: true });
		expect(checkAccountFunds(tc, 0, 500_000)).toEqual({ ok: true });
	});

	it('valida pago mixto exacto con saldo suficiente en cada cuenta', () => {
		expect(
			validateMixedPayment(
				[
					{ accountId: 1, amount: 46_900 },
					{ accountId: 2, amount: 3_100 }
				],
				50_000,
				[nequi, efectivo, tc],
				txs
			)
		).toEqual({ ok: true });
	});

	it('rechaza pago mixto si una cuenta no alcanza, falta monto o se repite cuenta', () => {
		const over = validateMixedPayment(
			[
				{ accountId: 1, amount: 48_000 },
				{ accountId: 2, amount: 2_000 }
			],
			50_000,
			[nequi, efectivo],
			txs
		);
		expect(over.ok).toBe(false);

		const mismatch = validateMixedPayment(
			[
				{ accountId: 1, amount: 40_000 },
				{ accountId: 2, amount: 5_000 }
			],
			50_000,
			[nequi, efectivo],
			txs
		);
		expect(mismatch.ok).toBe(false);

		const dup = validateMixedPayment(
			[
				{ accountId: 1, amount: 25_000 },
				{ accountId: 1, amount: 25_000 }
			],
			50_000,
			[nequi, efectivo],
			txs
		);
		expect(dup.ok).toBe(false);
	});
});
