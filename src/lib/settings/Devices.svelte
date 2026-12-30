<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Login } from '#lib/api/client.ts';
	import { when } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';

	let logins = $state.raw<Login[]>();
	let ending = $state.raw<Login>();
	const loading = new Action();
	const load = () => loading.run(async () => { logins = (await call(api.GET('/v1/auth/logins'))).data; });
	void load();

	async function end(login: Login) {
		await call(api.DELETE('/v1/auth/logins/{id}', { params: { path: { id: login.id } } }));
		logins = logins?.filter((other) => other.id !== login.id);
	}
</script>

<section class="panel stack">
	<h2>Perangkat yang sedang masuk</h2>
	<p class="muted">Hanya milikmu. Keluarkan perangkat yang hilang atau tidak kamu kenal.</p>
	{#if loading.error}<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>{/if}
	{#each logins ?? [] as login (login.id)}
		<div>
			<span>{login.name}<span class="caption">{login.current ? 'Perangkat ini, masuk' : 'Masuk'} {when(login.created_at)}</span></span>
			{#if !login.current}<Button kind="ghost" icon="logout" aria-label="Keluarkan {login.name}" onclick={() => (ending = login)}>Keluarkan</Button>{/if}
		</div>
	{/each}
</section>

{#if ending}
	{const login = $derived(ending)}
	<ActionDialog title="Keluarkan {login.name}?" label="Keluarkan" icon="logout" danger onconfirm={() => end(login)} onclose={() => (ending = undefined)}>
		<p class="muted">Perangkat itu harus masuk lagi, dan notifikasinya berhenti.</p>
	</ActionDialog>
{/if}

<style>
	div { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
	.caption { display: block; }
</style>
