<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call } from '#lib/api/client.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';

	/** Where the login page of an MCP server returns the user. */
	const query = page.url.searchParams;
	const state = query.get('state');
	const action = new Action();
	if (state) {
		void action.run(async () => {
			const body = { state, code: query.get('code') ?? '', iss: query.get('iss') ?? '' };
			const { data } = await call(api.POST('/v1/mcps/login', { body }));
			// The code is of no use any more, and does not belong in the history of the browser.
			await goto(`/koneksi/mcp/${data.id}`, { replaceState: true });
		});
	}
</script>

<div class="page">
	<PageHead title="Login MCP" />
	{#if action.error || !state}
		<Alert tone="danger" title={action.error ?? 'Alamat ini tidak lengkap.'}>Login belum tersimpan. Coba lagi dari halaman MCP-nya.</Alert>
		<div><Button icon="arrow_back" href="/koneksi">Ke Koneksi MCP</Button></div>
	{:else}
		<p class="muted" role="status">Menyimpan login</p>
	{/if}
</div>
