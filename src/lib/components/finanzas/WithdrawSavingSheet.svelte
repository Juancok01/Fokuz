<script lang="ts">
	import { X, ArrowDownLeft, Check } from '@lucide/svelte';
	import { supabase } from '$lib/supabaseClient';
	import {
		accountBalance,
		accountTypeMeta,
		digitsOnly,
		formatCOP,
		formatDigits,
		todayISO,
		type FinanceAccount,
		type FinanceTransaction
	} from '$lib/finance';

	export interface SavingBucketOption {
		key: string;
		label: string;
		categoryId: number | null;
		subcategoryId: number | null;
		available: number;
	}

	let {
		open = false,
		boardId,
		options = [],
		initialKey = '',
		accounts = [],
		transactions = [],
		onclose,
		onsaved,
		onmanageaccounts
	}: {
		open: boolean;
		boardId: number;
		options: SavingBucketOption[];
		initialKey?: string;
		accounts: FinanceAccount[];
		transactions: FinanceTransaction[];
		onclose: () => void;
		onsaved: (date: string) => void;
		onmanageaccounts?: () => void;
	} = $props();

	let selectedKey = $state('');
	let digits = $state('');
	let accountId = $state<number | ''>('');
	let date = $state(todayISO());
	let note = $state('');
	let saving = $state(false);
	let errorMsg = $state('');

	const selected = $derived(options.find((o) => o.key === selectedKey) ?? null);
	const amount = $derived(Number(digits || 0));
	const exceeds = $derived(!!selected && amount > selected.available);
	const needsAccount = $derived(accounts.length > 0 && accountId === '');

	$effect(() => {
		if (!open) return;
		selectedKey = options.some((o) => o.key === initialKey) ? initialKey : (options[0]?.key ?? '');
		digits = '';
		accountId = accounts.length === 1 ? accounts[0].id : '';
		date = todayISO();
		note = '';
		saving = false;
		errorMsg = '';
	});

	function onAmountInput(e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		digits = digitsOnly(el.value);
		el.value = digits ? formatDigits(digits) : '';
		errorMsg = '';
	}

	function fillAll() {
		if (!selected) return;
		digits = String(Math.round(selected.available));
		errorMsg = '';
	}

	async function submit(e: Event) {
		e.preventDefault();
		if (!supabase || saving) return;
		if (!selected) {
			errorMsg = 'Elige de qué ahorro quieres retirar.';
			return;
		}
		if (amount <= 0) {
			errorMsg = 'Escribe un monto mayor a 0.';
			return;
		}
		if (exceeds) {
			errorMsg = `En ${selected.label} solo tienes ${formatCOP(selected.available)} disponibles.`;
			return;
		}
		if (needsAccount) {
			errorMsg = 'Elige a qué cuenta entra el dinero.';
			return;
		}
		if (!date) {
			errorMsg = 'Elige una fecha.';
			return;
		}

		saving = true;
		errorMsg = '';
		const acc = accountId === '' ? null : (accounts.find((a) => a.id === accountId) ?? null);
		const { error } = await supabase.from('finance_transactions').insert({
			board_id: boardId,
			type: 'saving',
			amount: -amount,
			category_id: selected.categoryId,
			subcategory_id: selected.subcategoryId,
			account_id: acc ? acc.id : null,
			payment_method: acc ? accountTypeMeta(acc.type).paymentMethod : null,
			date,
			description: note.trim() || `Retiro de ${selected.label}`
		});
		saving = false;
		if (error) {
			errorMsg = error.message;
			return;
		}
		onsaved(date);
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onclick={onclose}>
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<form
			onsubmit={submit}
			onclick={(e) => e.stopPropagation()}
			class="w-full max-w-md bg-brand-surface rounded-t-3xl sm:rounded-2xl p-5 pt-3 shadow-2xl border-t sm:border border-brand-divider max-h-[92dvh] overflow-y-auto space-y-4"
			aria-label="Retirar de ahorro"
		>
			<div class="w-12 h-1.5 bg-brand-divider rounded-full mx-auto sm:hidden"></div>
			<div class="flex items-center justify-between">
				<h3 class="text-lg font-bold text-brand-text flex items-center gap-2">
					<ArrowDownLeft class="w-5 h-5 text-[#7fb2f0]" /> Retirar de ahorro
				</h3>
				<button type="button" class="p-2 bg-brand-surface-elevated rounded-full text-brand-text-muted hover:text-brand-text" onclick={onclose} aria-label="Cerrar">
					<X class="w-4 h-4" />
				</button>
			</div>

			<p class="text-xs text-brand-text-muted">
				Pasa dinero de un ahorro a una de tus cuentas disponibles para poder gastarlo, sin contarlo como un ingreso nuevo del mes.
			</p>

			<div>
				<label for="wd-source" class="block text-[11px] font-bold text-brand-text-muted tracking-wider uppercase mb-2">¿De qué ahorro retiras?</label>
				<select
					id="wd-source"
					bind:value={selectedKey}
					class="w-full bg-brand-bg border border-brand-divider rounded-xl px-3 py-3 text-sm text-brand-text focus:outline-none focus:border-brand-accent [color-scheme:dark]"
				>
					{#each options as opt (opt.key)}
						<option value={opt.key}>{opt.label} · {formatCOP(opt.available)}</option>
					{/each}
				</select>
			</div>

			<div>
				<div class="flex items-center justify-between mb-2">
					<label for="wd-amount" class="text-[11px] font-bold text-brand-text-muted tracking-wider uppercase">Monto a retirar</label>
					{#if selected}
						<button type="button" onclick={fillAll} class="text-[11px] font-bold text-[#7fb2f0] hover:underline">
							Retirar todo ({formatCOP(selected.available)})
						</button>
					{/if}
				</div>
				<div class="flex items-center bg-brand-bg border {exceeds ? 'border-red-400' : 'border-brand-divider'} rounded-xl px-4 focus-within:border-brand-accent">
					<span class="text-xl font-bold text-brand-text-muted mr-2">$</span>
					<input
						id="wd-amount"
						type="text"
						inputmode="numeric"
						value={digits ? formatDigits(digits) : ''}
						oninput={onAmountInput}
						placeholder="0"
						class="flex-1 min-w-0 bg-transparent py-3 text-2xl font-black text-[#7fb2f0] tabular-nums placeholder-brand-text-muted/40 focus:outline-none"
					/>
					<span class="text-[11px] font-bold px-2 py-1 rounded-md bg-brand-surface border border-brand-divider text-brand-text-muted">COP</span>
				</div>
				{#if exceeds && selected}
					<p class="text-xs text-red-400 mt-1.5">⚠ Solo tienes {formatCOP(selected.available)} disponibles en {selected.label}.</p>
				{/if}
			</div>

			<div>
				<label for="wd-account" class="block text-[11px] font-bold text-brand-text-muted tracking-wider uppercase mb-2">
					¿A qué cuenta entra? {#if accounts.length > 0}<span class="text-red-400">*</span>{/if}
				</label>
				{#if accounts.length === 0}
					<div class="rounded-xl bg-brand-bg border border-dashed border-brand-divider p-3 flex items-center justify-between gap-2">
						<span class="text-xs text-brand-text-muted">Crea tus cuentas (Nequi, Lulo, Efectivo) para elegir a dónde llega.</span>
						{#if onmanageaccounts}
							<button type="button" onclick={onmanageaccounts} class="shrink-0 px-3 py-1.5 rounded-lg bg-brand-accent text-brand-bg text-xs font-bold">
								+ Crear
							</button>
						{/if}
					</div>
				{:else}
					<select
						id="wd-account"
						value={accountId}
						required
						onchange={(e) => {
							accountId = e.currentTarget.value === '' ? '' : Number(e.currentTarget.value);
							errorMsg = '';
						}}
						class="w-full bg-brand-bg border {needsAccount ? 'border-amber-400/60' : 'border-brand-divider'} rounded-xl px-3 py-3 text-sm text-brand-text focus:outline-none focus:border-brand-accent [color-scheme:dark]"
					>
						<option value="">Elige una cuenta (obligatorio)…</option>
						{#each accounts as acc (acc.id)}
							{@const meta = accountTypeMeta(acc.type)}
							<option value={acc.id}>{meta.icon} {acc.name} · saldo actual {formatCOP(accountBalance(acc, transactions))}</option>
						{/each}
					</select>
				{/if}
			</div>

			<div class="grid grid-cols-2 gap-3">
				<div>
					<label for="wd-date" class="block text-[11px] font-bold text-brand-text-muted tracking-wider uppercase mb-2">Fecha</label>
					<input
						id="wd-date"
						type="date"
						bind:value={date}
						class="w-full bg-brand-bg border border-brand-divider rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:border-brand-accent [color-scheme:dark]"
					/>
				</div>
				<div>
					<label for="wd-note" class="block text-[11px] font-bold text-brand-text-muted tracking-wider uppercase mb-2">Nota (opcional)</label>
					<input
						id="wd-note"
						type="text"
						bind:value={note}
						maxlength={80}
						placeholder="Ej: Vencimiento CDT"
						class="w-full bg-brand-bg border border-brand-divider rounded-xl px-3 py-2.5 text-sm text-brand-text placeholder-brand-text-muted/50 focus:outline-none focus:border-brand-accent"
					/>
				</div>
			</div>

			{#if errorMsg}
				<p class="text-sm text-red-400">{errorMsg}</p>
			{/if}

			<div class="flex justify-end gap-2 pt-2 border-t border-brand-divider/60">
				<button type="button" onclick={onclose} class="px-4 py-2.5 rounded-xl text-sm font-bold bg-brand-bg border border-brand-divider text-brand-text">
					Cancelar
				</button>
				<button
					type="submit"
					disabled={saving || !selected || amount <= 0 || exceeds || needsAccount}
					class="px-5 py-2.5 rounded-xl text-sm font-bold bg-[#3987e5] text-white disabled:opacity-40 flex items-center gap-1.5"
				>
					<Check class="w-4 h-4" /> {saving ? 'Retirando…' : 'Confirmar retiro'}
				</button>
			</div>
		</form>
	</div>
{/if}
