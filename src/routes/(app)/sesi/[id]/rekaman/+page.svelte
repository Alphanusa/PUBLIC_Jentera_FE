<script lang="ts">
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import { live } from '#lib/live.svelte.ts';
	import { parseCast, type Cast } from '#lib/recording/cast.ts';
	import Player from '#lib/recording/Player.svelte';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { user } from '#lib/user.svelte.ts';

	const id = $derived(page.params.id!);
	const name = $derived(live.sessions.get(id)?.name ?? 'Sesi');
	let cast = $state.raw<Cast>();
	let gone = $state(false);
	let deleting = $state(false);
	const loading = new Action();

	const load = (of: string) =>
		loading.run(async () => {
			cast = undefined;
			gone = false;
			try {
				const text = await call(api.GET('/v1/sessions/{id}/recording', { params: { path: { id: of } }, parseAs: 'text' }), '');
				if (of !== id) return;
				try {
					cast = parseCast(text);
				} catch {
					throw new ApiError(0, 'unreadable', 'Rekaman ini tidak bisa dibaca. Coba unduh filenya.');
				}
			} catch (error) {
				if (!(error instanceof ApiError) || error.status !== 404) throw error;
				gone = true;
			}
		});
	$effect(() => void load(id));

	async function remove() {
		await call(api.DELETE('/v1/sessions/{id}/recording', { params: { path: { id } } }));
		cast = undefined;
		gone = true;
	}
</script>

<svelte:head><title>Rekaman {name} · Jentera</title></svelte:head>

<section aria-label="Rekaman {name}">
	<header>
		<ToolButton icon="arrow_back" label="Ke sesi" href="/sesi/{id}" />
		<div>
			<h1>Rekaman {name}</h1>
			<p class="caption">Hanya output terminal, ketikan tidak direkam. Jeda lebih dari 2 detik dipersingkat.</p>
		</div>
		{#if cast}
			<ToolButton icon="download" label="Unduh rekaman" onclick={() => connection.download(`/v1/sessions/${id}/recording?download=true`)} />
			{#if user.can('settings:manage')}
				<ToolButton icon="delete" label="Hapus rekaman" onclick={() => (deleting = true)} />
			{/if}
		{/if}
	</header>
	{#if cast}
		{#key cast}<Player {cast} label="Rekaman {name}" />{/key}
	{:else if gone}
		<p class="message muted">Tidak ada rekaman. Mungkin masa simpannya sudah lewat, atau perekaman sedang mati.</p>
	{:else if loading.error}
		<div class="message"><Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={() => load(id)}>Coba lagi</Button></Alert></div>
	{:else}
		<p class="message muted" role="status">Memuat rekaman</p>
	{/if}
</section>

{#if deleting}
	<ActionDialog title="Hapus rekaman {name}?" label="Hapus rekaman" icon="delete" danger onconfirm={remove} onclose={() => (deleting = false)}>
		<p class="muted">Rekamannya tidak bisa dikembalikan. Catatan audit tetap ada.</p>
	</ActionDialog>
{/if}

<style>
	section { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
	header { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-3) var(--space-4) var(--space-3) var(--space-2); border-bottom: 1px solid var(--border); background: var(--surface); }
	header > div { flex: 1; min-width: 0; }
	h1 { font-size: 20px; overflow-wrap: anywhere; }
	.message { padding: var(--space-6); }
</style>
