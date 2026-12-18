<script lang="ts">
	import { X, Plus, Trash2, Check, Pencil, Wallet } from '@lucide/svelte';
	import { supabase } from '$lib/supabaseClient';
	import {
		ACCOUNT_TYPES,
		accountBalance,
		accountTypeMeta,
		digitsOnly,
		formatCOP,
		formatDigits,
		type AccountType,
		type FinanceAccount,
		type FinanceTransaction
	} from '$lib/finance';

	let {
		open = false,
		boardId,
		accounts = [],
		transactions = [],
		onclose,
		onchanged
	}: {
		open: boolean;
		boardId: number;
		accounts: FinanceAccount[];
		transactions: FinanceTransaction[];
		onclose: () => void;
		onchanged: () => void;
	} = $props();

	let newName = $state('');
	let newType = $state<AccountType>('digital');
	let newBalance = $state('');

	let editingId = $state<number | null>(null);
	let editName = $state('');
	let editType = $state<AccountType>('digital');
	let editBalance = $state('');

	let pendingDelete = $state<number | null>(null);
	let busy = $state(false);
	let errorMsg = $state('');

	const totalAvailable = $derived(
		accounts
			.filter((a) => a.type !== 'credit_card')
			.reduce((s, a) => s + accountBalance(a, transactions), 0)
	);

	$effect(() => {
		if (open) {
			errorMsg = '';
			editingId = null;
			pendingDelete = null;
		}
	});

	function amountInput(e: Event, set: (v: string) => void) {
		const el = e.currentTarget as HTMLInputElement;
		const d = digitsOnly(el.value);
		el.value = d ? formatDigits(d) : '';
		set(d);
	}

	async function run(action: () => PromiseLike<{ error: { message: string } | null }>) {
		if (!supabase) return false;
		busy = true;
		errorMsg = '';
		const { error } = await action();
		busy = false;
		if (error) {
			errorMsg = error.message;
			return false;
		}
		onchanged();
		return true;
	}

	async function addAccount() {
		const name = newName.trim();
		if (!name) return;
		const ok = await run(() =>
			supabase!.from('finance_accounts').insert({
				board_id: boardId,
				name,
				type: newType,
				initial_balance: newBalance ? Number(newBalance) : 0
			})
		);
		if (ok) {
			newName = '';
			newBalance = '';
		}
	}

	function startEdit(acc: FinanceAccount) {
		editingId = acc.id;
		editName = acc.name;
		editType = (ACCOUNT_TYPES.some((t) => t.id === acc.type) ? acc.type : 'digital') as AccountType;
		editBalance = Number(acc.initial_balance) > 0 ? String(Math.round(Number(acc.initial_balance))) : '';
		pendingDelete = null;
	}

	async function saveEdit() {
		if (editingId === null || !editName.trim()) return;
		const id = editingId;
		const ok = await run(() =>
			supabase!
				.from('finance_accounts')
				.update({
					name: editName.trim(),
					type: editType,
					initial_balance: editBalance ? Number(editBalance) : 0
				})
				.eq('id', id)
		);
		if (ok) editingId = null;
	}

	async function remove(id: number) {
		if (pendingDelete !== id) {
			pendingDelete = id;
			return;
		}
		await run(() => supabase!.from('finance_accounts').delete().eq('id', id));
		pendingDelete = null;
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onclick={onclose}>
		<div
			class="w-full max-w-md bg-brand-surface rounded-t-3xl sm:rounded-2xl p-5 pt-3 shadow-2xl border-t sm:border border-brand-divider max-h-[92dvh] overflow-y-auto"
			onclick={(e) => e.stopPropagation()}
		>
			<div class="w-12 h-1.5 bg-brand-divider rounded-full mx-auto mb-4 sm:hidden"></div>
			<div class="flex justify-between items-center mb-3">
				<h3 class="text-lg font-bold text-brand-text flex items-center gap-2">
					<Wallet class="w-5 h-5 text-brand-accent" /> Cuentas y billeteras
				</h3>
				<button class="p-2 bg-brand-surface-elevated rounded-full text-brand-text-muted hover:text-brand-text" onclick={onclose} aria-label="Cerrar">
					<X class="w-4 h-4" />
				</button>
			</div>

			<p class="text-xs text-brand-text-muted mb-3">
				Crea tus cuentas (ej. Nequi, Bancolombia, Efectivo) con su saldo inicial para elegir de dónde sale cada gasto y evitar gastar más de lo que hay en esa cuenta.
			</p>

			{#if accounts.length > 0}
				<div class="flex items-center justify-between rounded-xl bg-brand-bg/80 border border-brand-divider px-3.5 py-2.5 mb-3">
					<span class="text-xs text-brand-text-muted">Total en cuentas</span>
					<span class="text-sm font-bold text-brand-accent tabular-nums">{formatCOP(totalAvailable)}</span>
				</div>
			{/if}

			<ul class="space-y-2 mb-5">
				{#each accounts as acc (acc.id)}
					{@const meta = accountTypeMeta(acc.type)}
					{@const bal = accountBalance(acc, transactions)}
					<li class="rounded-xl bg-brand-bg px-3 py-2.5">
						{#if editingId === acc.id}
							<div class="space-y-2">
								<div class="flex gap-2">
									<input
										bind:value={editName}
										maxlength={24}
										placeholder="Nombre"
										onkeydown={(e) => e.key === 'Enter' && saveEdit()}
										class="flex-1 min-w-0 bg-brand-surface rounded-lg px-3 py-2 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
									/>
									<button onclick={saveEdit} disabled={busy} class="px-3 rounded-lg bg-brand-accent text-brand-bg" aria-label="Guardar">
										<Check class="w-4 h-4" />
									</button>
									<button onclick={() => (editingId = null)} class="px-3 rounded-lg bg-brand-surface text-brand-text-muted" aria-label="Cancelar">
										<X class="w-4 h-4" />
									</button>
								</div>
								<div class="grid grid-cols-2 gap-2">
									<select
										bind:value={editType}
										aria-label="Tipo de cuenta"
										class="bg-brand-surface rounded-lg px-2.5 py-2 text-xs text-brand-text focus:outline-none [color-scheme:dark]"
									>
										{#each ACCOUNT_TYPES as t}
											<option value={t.id}>{t.icon} {t.label}</option>
										{/each}
									</select>
									<label class="flex items-center gap-1 bg-brand-surface rounded-lg px-2.5 text-xs">
										<span class="text-brand-text-muted shrink-0">Inicial $</span>
										<input
											type="text"
											inputmode="numeric"
											value={editBalance ? formatDigits(editBalance) : ''}
											oninput={(e) => amountInput(e, (v) => (editBalance = v))}
											onkeydown={(e) => e.key === 'Enter' && saveEdit()}
											placeholder="0"
											class="w-full min-w-0 bg-transparent py-2 text-xs text-brand-text tabular-nums focus:outline-none"
										/>
									</label>
								</div>
							</div>
						{:else}
							<div class="flex items-center gap-2">
								<span class="text-xl shrink-0">{meta.icon}</span>
								<div class="min-w-0 flex-1">
									<p class="text-sm font-semibold text-brand-text truncate">{acc.name}</p>
									<p class="text-[11px] text-brand-text-muted tabular-nums">
										{meta.label} ·
										<span class="font-bold {bal < 0 ? 'text-red-400' : 'text-brand-accent'}">{formatCOP(bal)}</span>
									</p>
								</div>
								<button onclick={() => startEdit(acc)} class="p-1.5 rounded-lg text-brand-text-muted hover:text-brand-text" aria-label="Editar {acc.name}">
									<Pencil class="w-4 h-4" />
								</button>
								<button
									onclick={() => remove(acc.id)}
									disabled={busy}
									class="px-2 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 {pendingDelete === acc.id ? 'bg-red-500 text-white' : 'text-brand-text-muted hover:text-red-400'}"
									aria-label="Eliminar {acc.name}"
								>
									<Trash2 class="w-4 h-4" />{pendingDelete === acc.id ? '¿Eliminar?' : ''}
								</button>
							</div>
						{/if}
					</li>
				{:else}
					<li class="text-sm text-brand-text-muted text-center py-4">Aún no tienes cuentas creadas.</li>
				{/each}
			</ul>

			<p class="text-xs font-bold text-brand-text-muted tracking-wider uppercase mb-2">Nueva cuenta</p>
			<div class="space-y-2">
				<div class="grid grid-cols-2 gap-2">
					<input
						bind:value={newName}
						maxlength={24}
						placeholder="Ej: Nequi, Efectivo…"
						onkeydown={(e) => e.key === 'Enter' && addAccount()}
						class="bg-brand-bg rounded-xl px-3 py-2.5 text-sm text-brand-text placeholder-brand-text-muted/60 focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
					/>
					<select
						bind:value={newType}
						aria-label="Tipo de nueva cuenta"
						class="bg-brand-bg rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 [color-scheme:dark]"
					>
						{#each ACCOUNT_TYPES as t}
							<option value={t.id}>{t.icon} {t.label}</option>
						{/each}
					</select>
				</div>
				<div class="flex gap-2">
					<label class="flex-1 flex items-center gap-2 bg-brand-bg rounded-xl px-3 text-xs">
						<span class="text-brand-text-muted shrink-0">Saldo inicial $</span>
						<input
							type="text"
							inputmode="numeric"
							value={newBalance ? formatDigits(newBalance) : ''}
							oninput={(e) => amountInput(e, (v) => (newBalance = v))}
							onkeydown={(e) => e.key === 'Enter' && addAccount()}
							placeholder="0"
							class="w-full min-w-0 bg-transparent py-2.5 text-sm text-brand-text tabular-nums placeholder-brand-text-muted/50 focus:outline-none"
						/>
					</label>
					<button
						onclick={addAccount}
						disabled={busy || !newName.trim()}
						class="px-4 rounded-xl bg-brand-accent text-brand-bg font-bold text-sm disabled:opacity-50 flex items-center gap-1"
					>
						<Plus class="w-4 h-4" /> Agregar
					</button>
				</div>
			</div>
			<p class="text-xs text-brand-text-muted mt-3">
				Al eliminar una cuenta, sus movimientos se conservan sin cuenta asignada. Las tarjetas de crédito permiten gastar sin límite de saldo.
			</p>

			{#if errorMsg}<p class="text-sm text-red-400 mt-3">{errorMsg}</p>{/if}
		</div>
	</div>
{/if}
