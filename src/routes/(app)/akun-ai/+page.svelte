<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import AccountDialog from '#lib/ai/AccountDialog.svelte';
	import AccountRows from '#lib/ai/AccountRows.svelte';
	import BuiltinAccounts from '#lib/ai/BuiltinAccounts.svelte';
	import ChatAccounts from '#lib/ai/ChatAccounts.svelte';
	import LoginDialog from '#lib/ai/LoginDialog.svelte';
	import { checkAccounts, isOld } from '#lib/ai/limits.ts';
	import { serverNow, type AIAccount } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	const all = $derived([...live.accounts.values()].sort((a, b) => accountName(a).localeCompare(accountName(b))));
	const accounts = $derived(all.filter((a) => a.kind !== 'builtin'));
	const builtin = $derived(all.filter((a) => a.kind === 'builtin'));
	let adding = $state(false);
	let login = $state<{ account: string; server: string }>();
	const loginAccount = $derived(login && live.accounts.get(login.account));
	const loginTarget = $derived(loginAccount?.servers.find((s) => s.server.id === login?.server));

	const checking = new Action();
	const checkAll = () => checking.run(() => checkAccounts(all));
	$effect(() => {
		if (live.loaded) void checking.run(() => checkAccounts(all.filter((a) => isOld(a, serverNow()))));
	});

	/** Goes straight to login after adding, since an account does nothing before that. */
	function created(account: AIAccount) {
		const first = account.servers[0];
		if (first) login = { account: account.id, server: first.server.id };
	}
</script>

<div class="page">
	<PageHead title="Akun AI" subtitle="Satu provider bisa punya beberapa profil. Login dilakukan sekali per server.">
		{#snippet actions()}
			{#if user.can('session:read')}
				{#if all.length}<Button kind="ghost" icon="refresh" busy={checking.busy} onclick={checkAll}>Cek status</Button>{/if}
				<Button icon="bar_chart" href="/akun-ai/pemakaian">Lihat pemakaian</Button>
			{/if}
			{#if user.can('session:control')}<Button kind="primary" icon="add" onclick={() => (adding = true)}>Tambah profil</Button>{/if}
		{/snippet}
	</PageHead>
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat akun AI">Izin yang dibutuhkan: session:read.</Alert>
	{:else}
		<Alert tone="info" title="Jentera tidak menyimpan kredensial akun AI">Jentera cuma meneruskan link login atau API key. Hasil login ada di server.</Alert>
		{#if checking.error}<Alert tone="danger" title={checking.error} />{/if}
		{#if !live.loaded}
			{#if !live.failure}<p class="muted" role="status">Memuat akun AI</p>{/if}
		{:else if !accounts.length}
			<div class="panel stack">
				<h2>Belum ada profil</h2>
				<p class="muted">Tambahkan akun Codex atau Claude Code milikmu, lalu login sekali di setiap server.</p>
			</div>
		{:else}
			<div class="panel wrap">
				<table>
					<thead><tr><th scope="col">Profil</th><th scope="col">Terpasang di</th><th scope="col">Limit</th><th scope="col">Kondisi</th><th><span class="sr">Tindakan</span></th></tr></thead>
					{#each accounts as account (account.id)}
						<AccountRows {account} onlogin={(server) => (login = { account: account.id, server })} />
					{/each}
				</table>
			</div>
		{/if}
		{#if builtin.length}<BuiltinAccounts accounts={builtin} />{/if}
		{#if user.can('mcp:manage')}<ChatAccounts />{/if}
	{/if}
</div>

{#if adding}<AccountDialog onclose={() => (adding = false)} oncreated={created} />{/if}
{#if loginAccount && loginTarget}
	{#key `${login?.account} ${login?.server}`}<LoginDialog account={loginAccount} target={loginTarget} onclose={() => (login = undefined)} />{/key}
{/if}

<style>
	.wrap { padding: 0; }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-3) var(--space-4); text-align: left; font: 600 12px/1.4 var(--font-sans); color: var(--text-secondary); }
	.sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }

	@media (max-width: 800px) {
		thead { display: none; }
		table { display: block; }
		table :global(tbody:not([hidden])) { display: block; }
	}
</style>
