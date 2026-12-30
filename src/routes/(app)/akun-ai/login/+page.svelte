<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LoginDialog from '#lib/ai/LoginDialog.svelte';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';

	/** The page an AI links to when an account has to log in again. Nothing starts before a press. */
	const account = $derived(live.accounts.get(page.url.searchParams.get('account') ?? ''));
	const target = $derived(account?.servers.find((s) => s.server.id === page.url.searchParams.get('server')));
	const leave = () => goto('/akun-ai');
</script>

<div class="page">
	<PageHead title="Login akun AI" />
	{#if live.loaded}
		{#if !account || !target}
			<Alert tone="warning" title="Akun atau server di link ini tidak ditemukan">Mungkin sudah dihapus. Cek di halaman Akun AI.</Alert>
		{:else if !account.can_manage}
			<Alert tone="warning" title="Akun ini bukan milikmu">Minta {account.owner?.name ?? 'pengelola Jentera'} yang login.</Alert>
		{:else}
			<LoginDialog {account} {target} onclose={leave} />
		{/if}
		<div><Button icon="arrow_back" onclick={leave}>Akun AI</Button></div>
	{:else if !live.failure}
		<p class="muted" role="status">Memuat akun AI</p>
	{/if}
</div>
