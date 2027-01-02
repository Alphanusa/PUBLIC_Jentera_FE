<script lang="ts">
	import { api, call, type AIAccount } from '#lib/api/client.ts';
	import { Action } from '#lib/action.svelte.ts';
	import { accountRule, loginStatus, managedHint, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Status from '#lib/ui/Status.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import Limits from './Limits.svelte';

	/** Logins that were on a machine before Jentera. Jentera may use them, but never changes them. */
	let { accounts }: { accounts: AIAccount[] } = $props();
	const action = new Action();
	const at = (account: AIAccount) => account.servers.find((s) => s.server.id === account.machine?.id);

	const allow = (account: AIAccount, on: boolean) =>
		action.run(async () => {
			if (!account.machine) return;
			const params = { path: { id: account.machine.id } };
			// The list is replaced as a whole, so it starts from what the server has now.
			const { data } = await call(api.GET('/v1/servers/{id}/ai', { params }));
			const others = data.accounts.filter((a) => a.enabled && a.id !== account.id).map((a) => a.id);
			await call(api.PUT('/v1/servers/{id}/ai', { params, body: { account_ids: on ? [...others, account.id] : others } }));
			await live.reloadAccounts();
		});
</script>

<section class="panel">
	<h2>Login bawaan mesin</h2>
	<p class="caption">Login yang sudah ada sebelum Jentera dipasang. Hanya bisa dipakai di mesin itu.</p>
	{#each accounts as account (account.id)}
		{const server = $derived(at(account))}
		<div class="line">
			<div>
				<h3>{providers[account.provider]}, {account.label}</h3>
				<p class="caption">Hanya di {account.machine?.name ?? 'mesin asalnya'}{account.plan ? `, paket ${account.plan}` : ''}</p>
				{#if accountRule(account)}<p class="caption">{accountRule(account)}</p>{/if}
				{#if account.managed}<p class="caption">{managedHint(account.machine?.name)}</p>{/if}
			</div>
			<div><Limits {account} /></div>
			<div>
				{#if server}<Status tone={loginStatus[server.status].tone} icon={loginStatus[server.status].icon}>{loginStatus[server.status].label}</Status>
				{:else}<Status tone="neutral" icon="block">{account.managed ? 'Tidak diizinkan' : 'Dimatikan'}</Status>{/if}
			</div>
			{#if account.can_manage}
				{#if !account.managed}<Toggle label="Boleh dipakai AI" disabled={action.busy || !account.machine} bind:checked={() => !!server, (on) => void allow(account, on)} />{/if}
				<AccountMenu {account} />
			{/if}
		</div>
	{/each}
	{#if action.error}<Alert tone="danger" title={action.error} />{/if}
</section>

<style>
	.line { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-4); min-height: 64px; padding-block: var(--space-2); }
	.line > div { flex: 1 1 140px; min-width: 0; overflow-wrap: anywhere; }
</style>
