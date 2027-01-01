<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	/** Where GitHub returns the user: first when the app was made, then when its repos were picked. */
	const query = page.url.searchParams;
	const state = query.get('state');
	const code = query.get('code');
	const made = state && code;
	/** Someone who does not own the organization can only ask its owners. */
	const asked = query.get('setup_action') === 'request';
	const action = new Action();

	const finish = () =>
		action.run(async () => {
			if (made) {
				const { data } = await call(api.POST('/v1/git/github/finish', { body: { state, code } }));
				connection.leave(data.install_url);
				// This page stays until the one of GitHub is there.
				await new Promise(() => {});
			}
			// GitHub does not say for which app, and anyone can open this address.
			const { data } = await call(api.GET('/v1/git/apps'));
			for (const app of data.filter((a) => a.owner.id === user.me?.id)) await call(api.POST('/v1/git/apps/{id}/check', { params: { path: { id: app.id } } }));
			await goto('/koneksi', { replaceState: true });
		});
	if (!asked) void finish();
</script>

<div class="page">
	<PageHead title="Hubungkan GitHub" />
	{#if asked}
		<Alert tone="info" title="Menunggu persetujuan di GitHub">Owner organisasinya harus menyetujui pemasangan app ini dulu. Setelah disetujui, statusnya berubah di halaman Koneksi.</Alert>
		<div><Button icon="arrow_back" href="/koneksi">Ke Koneksi</Button></div>
	{:else if action.error}
		<Alert tone="danger" title={action.error} />
		<div class="row">
			{#if action.code !== 'git_expired'}<Button kind="primary" icon="refresh" onclick={finish}>Coba lagi</Button>{/if}
			<Button icon="arrow_back" href="/koneksi">Ke Koneksi</Button>
		</div>
	{:else}
		<p class="muted" role="status">{made ? 'Menyimpan app, lalu memilih repo di GitHub' : 'Memeriksa repo yang kamu pilih'}</p>
	{/if}
</div>
