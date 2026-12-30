<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import type { Approval } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { isPending, live } from '#lib/live.svelte.ts';
	import { countdown } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Command from '#lib/ui/Command.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import { user } from '#lib/user.svelte.ts';
	import { approve, deny, sessionLabel } from './approve';
	import Outcome from './Outcome.svelte';
	import Warnings from './Warnings.svelte';

	let { approval, onclose }: { approval: Approval; onclose: () => void } = $props();

	const action = new Action();
	let answer = $state<'approve' | 'deny'>();
	let always = $state(false);
	let leaving = $state(false);
	const open = $derived(isPending(approval));

	async function send(kind: 'approve' | 'deny') {
		answer = kind;
		const done = await action.run(async () => {
			const result = kind === 'deny' ? await deny(approval.id) : await approve(approval.id, always);
			if (result) live.put.approval(result);
			else leaving = true;
		});
		if (done && !leaving) onclose();
	}
</script>

<Dialog title="{approval.server.name} minta izin sudo" tone="warning" {onclose}>
	<dl>
		<Meta label="Server" value={approval.server.name} />
		{#if approval.session}<Meta label={sessionLabel(approval)} value={approval.session.name} />{/if}
		<Meta label="Diminta user" value={approval.username} />
		{#if approval.connection}<Meta label="Kemungkinan dari" value={[approval.connection.name, approval.chat?.name].filter(Boolean).join(', ')} />{/if}
		{#if open}<Meta label="Kedaluwarsa dalam" value={countdown(Date.parse(approval.expires_at) - now())} />{/if}
	</dl>
	<Command value={approval.command} />
	<p class="caption">Program yang dijalankan: <span class="mono exe">{approval.exe}</span></p>
	<Warnings {approval} />
	<div>
		<p class="caption">Alasan dari AI, belum tentu benar</p>
		<p class="reason">{approval.reason || 'AI tidak memberi alasan.'}</p>
	</div>
	{#if !open}
		<Outcome {approval} />
	{:else if user.can('sudo:approve')}
		{#if approval.can_always_allow}
			<fieldset disabled={action.busy}>
				<legend class="caption">Berlaku untuk</legend>
				<label>
					<Icon name="looks_one" size={20} />
					<span><strong>Sekali ini saja</strong><small class="caption">Permintaan berikutnya tetap bertanya ke kamu</small></span>
					<input type="radio" name="scope" checked={!always} onchange={() => (always = false)} />
				</label>
				<label>
					<Icon name="all_inclusive" size={20} />
					<span>
						<strong>Selalu izinkan command persis ini</strong>
						<small class="caption">Hanya di {approval.server.name}. Tetap bertanya kalau asal sesinya tidak bisa dipastikan. Bisa dicabut di halaman Permintaan izin.</small>
					</span>
					<input type="radio" name="scope" checked={always} onchange={() => (always = true)} />
				</label>
			</fieldset>
		{:else}
			<p class="caption">Hanya bisa diizinkan sekali. Pilihan selalu izinkan tidak tersedia untuk command seperti ini.</p>
		{/if}
	{:else}
		<p class="caption">Akunmu tidak punya izin menjawab permintaan ini.</p>
	{/if}
	{#if action.error}<Alert tone="danger" title={action.error} />{/if}
	{#snippet actions()}
		{#if open && user.can('sudo:approve')}
			<Button icon="close" busy={action.busy && answer === 'deny'} disabled={action.busy || leaving} onclick={() => send('deny')}>Tolak</Button>
			<Button
				kind="primary"
				icon="check"
				busy={leaving || (action.busy && answer === 'approve')}
				disabled={action.busy}
				onclick={() => send('approve')}>{leaving ? 'Membuka Logto' : always ? 'Selalu izinkan' : 'Izinkan sekali'}</Button
			>
		{:else}
			<Button icon="close" onclick={onclose}>Tutup</Button>
		{/if}
	{/snippet}
</Dialog>

<style>
	dl { display: flex; flex-wrap: wrap; gap: var(--space-3) var(--space-6); }
	.reason { font-weight: 500; white-space: pre-line; overflow-wrap: anywhere; }
	.exe { font-size: 12px; overflow-wrap: anywhere; }
	fieldset { display: flex; flex-direction: column; gap: var(--space-3); border: 0; padding: 0; min-width: 0; }
	legend { padding: 0 0 var(--space-2); }
	label { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3); border: 1px solid var(--border); cursor: pointer; }
	label:has(:checked) { border-color: var(--brand); background: var(--brand-subtle); }
	label > span { flex: 1; }
	label > :global(span:first-child) { flex: none; color: var(--brand); }
	strong { display: block; font-weight: 500; }
	input { accent-color: var(--brand); width: 16px; height: 16px; }
</style>
