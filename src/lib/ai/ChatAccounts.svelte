<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Connection } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Select from '#lib/ui/Select.svelte';

	let connections = $state.raw<Connection[]>([]);
	const loading = new Action();
	const saving = new Action();
	const load = () => loading.run(async () => { connections = (await call(api.GET('/v1/connections'))).data; });
	void load();
	$effect(() => live.watch('connection', load));

	const options = $derived([
		{ value: '', label: 'Belum dipilih' },
		...[...live.accounts.values()].filter((a) => a.can_use).map((a) => ({ value: a.id, label: accountName(a) }))
	]);

	const choose = (connection: Connection, account: string) =>
		saving.run(async () => {
			const params = { path: { id: connection.id } };
			const { data } = await call(api.PATCH('/v1/connections/{id}', { params, body: { chat_account_id: account || null } }));
			connections = connections.map((c) => (c.id === data.id ? data : c));
		});
</script>

{#if connections.length || loading.error || saving.error}
	<section class="panel stack">
		<h2>Profil yang kamu pakai buat chat</h2>
		{#each connections as connection (connection.id)}
			<div>
				<h3>{connection.label}</h3>
				<Select bare label="Profil untuk {connection.label}" {options} disabled={saving.busy} bind:value={() => connection.chat_account?.id ?? '', (id) => void choose(connection, id)} />
			</div>
		{/each}
		{#if loading.error ?? saving.error}<Alert tone="danger" title={loading.error ?? saving.error ?? ''} />{/if}
		<p class="caption">AI di chat bisa melihat profil ini sedang dipakai, jadi bisa memilih profil lain buat tugas.</p>
	</section>
{/if}

<style>
	div { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-2) var(--space-4); }
	div > :global(.field) { flex: 0 1 240px; }
</style>
