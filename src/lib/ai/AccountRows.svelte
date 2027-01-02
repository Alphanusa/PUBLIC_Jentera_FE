<script lang="ts">
	import { now } from '#lib/clock.svelte.ts';
	import type { AIAccount, AIAccountServer } from '#lib/api/client.ts';
	import { accountName, accountRule, loginStatus, managedHint, providers, type Look } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Button from '#lib/ui/Button.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { user } from '#lib/user.svelte.ts';
	import AccountDialog from './AccountDialog.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import Limits from './Limits.svelte';

	/** One account, and behind it every machine where it is set up. */
	let { account, onlogin }: { account: AIAccount; onlogin: (server: string) => void } = $props();

	let open = $state(false);
	let all = $state(false);
	let placing = $state(false);
	const id = $props.id();
	const name = $derived(accountName(account));

	const isComputer = (at: AIAccountServer) => live.servers.get(at.server.id)?.agent;
	/** A computer that is switched off is normal, unlike a server that went away. */
	const asleep = (at: AIAccountServer) => at.status === 'disconnected' && isComputer(at);
	const daysLeft = (at: AIAccountServer) =>
		at.status === 'logged_in' && at.expires_at ? Math.max(0, Math.ceil((Date.parse(at.expires_at) - now()) / 86_400_000)) : undefined;
	const ending = (at: AIAccountServer) => (daysLeft(at) ?? 99) < 7;
	const needsCheck = (at: AIAccountServer) => (at.status !== 'logged_in' || ending(at)) && !asleep(at);
	const mayLogin = (at: AIAccountServer) =>
		account.can_manage && !account.managed && (['other_account', 'logged_out', 'expired', 'unknown'].includes(at.status) || ending(at));

	function lookOf(at: AIAccountServer): Look {
		const left = daysLeft(at);
		if (left !== undefined && left < 7) return { tone: 'warning', icon: 'schedule', label: left ? `Habis ${left} hari lagi` : 'Habis hari ini' };
		if (asleep(at)) return { tone: 'neutral', icon: 'cloud_off', label: 'Komputer offline' };
		if (at.status === 'cli_missing') return { ...loginStatus.cli_missing, label: `${providers[account.provider]} belum ada` };
		return loginStatus[at.status];
	}

	/** Machines that need attention first. */
	const places = $derived([...account.servers].sort((a, b) => Number(needsCheck(b)) - Number(needsCheck(a)) || a.server.name.localeCompare(b.server.name)));
	const problems = $derived(places.filter(needsCheck));
	const shown = $derived(all ? places : places.slice(0, Math.max(5, problems.length)));
	const names = $derived(account.servers.map((s) => s.server.name).sort((a, b) => a.localeCompare(b)));
	const summary = $derived.by((): Look => {
		if (!places.length) return { tone: 'neutral', icon: 'circle', label: account.managed ? 'Tidak diizinkan' : 'Belum dipasang' };
		if (problems.length === 1) return lookOf(problems[0]);
		if (problems.length) return { tone: 'warning', icon: 'error', label: `${problems.length} perlu dicek` };
		const ready = places.filter((at) => !asleep(at)).length;
		if (ready < places.length) return { tone: 'neutral', icon: 'cloud_off', label: ready ? `${ready} siap, ${places.length - ready} offline` : 'Offline' };
		return { tone: 'success', icon: 'check_circle', label: 'Semua siap' };
	});
</script>

<tbody>
	<tr>
		<th scope="row">
			{name}
			<span class="caption">
				{[account.email, account.plan ? `paket ${account.plan}` : '', account.kind === 'api_key' ? 'dipakai bersama' : account.owner && account.owner.id !== user.me?.id ? `milik ${account.owner.name}` : ''].filter(Boolean).join(', ')}
			</span>
			{#if accountRule(account)}<span class="caption">{accountRule(account)}</span>{/if}
		</th>
		<td>
			{places.length} server
			<span class="caption">{names.length > 3 ? `${names.slice(0, 2).join(', ')}, dan ${names.length - 2} lainnya` : names.join(', ')}</span>
		</td>
		<td><Limits {account} /></td>
		<td><Status tone={summary.tone} icon={summary.icon}>{summary.label}</Status></td>
		<td class="action">
			<span class="buttons">
				<span class={['fold', { open }]}>
					<ToolButton icon="expand_more" label="{open ? 'Tutup' : 'Lihat'} server {name}" aria-expanded={open} aria-controls={id} onclick={() => (open = !open)} />
				</span>
				{#if account.can_manage}<AccountMenu {account} />{/if}
			</span>
		</td>
	</tr>
</tbody>
<tbody {id} hidden={!open}>
	{#if open}
		{#each shown as at (at.server.id)}
			{const look = $derived(lookOf(at))}
			<tr class="place">
				<th scope="row">
					{at.server.name}
					{#if at.key_last4}<span class="caption">API key ...{at.key_last4}</span>
					{:else if at.email && at.email !== account.email}<span class="caption">Login sebagai {at.email}</span>{/if}
				</th>
				<td class="muted" colspan="2">{isComputer(at) ? 'Komputer' : 'Server'}</td>
				<td><Status tone={look.tone} icon={look.icon}>{look.label}</Status></td>
				<td class="action">
					{#if mayLogin(at)}
						{const label = $derived(at.status === 'other_account' ? 'Periksa' : at.status === 'expired' || ending(at) ? 'Login lagi' : 'Login')}
						<Button icon={at.status === 'other_account' ? 'person_search' : 'login'} aria-label="{label} {name} di {at.server.name}" onclick={() => onlogin(at.server.id)}>{label}</Button>
					{/if}
				</td>
			</tr>
		{/each}
		<tr class="more">
			<td colspan="5">
				{#if !places.length}<p class="muted">{account.managed ? 'Izin memakai profil ini sudah dicabut di komputernya.' : 'Profil ini belum dipasang di server mana pun.'}</p>{/if}
				{#if shown.length < places.length}<Button kind="ghost" icon="expand_more" onclick={() => (all = true)}>Tampilkan {places.length - shown.length} server lagi</Button>{/if}
				{#if account.managed}<p class="caption">{managedHint(account.machine?.name)}</p>
				{:else if account.can_manage}<Button kind="ghost" icon="add" onclick={() => (placing = true)}>Pasang di server lain</Button>{/if}
			</td>
		</tr>
	{/if}
</tbody>
{#if placing}<AccountDialog {account} onclose={() => (placing = false)} />{/if}

<style>
	th { min-width: 170px; padding: var(--space-3) var(--space-4); text-align: left; font-weight: 500; overflow-wrap: anywhere; }
	td { height: 64px; padding: var(--space-2) var(--space-4); }
	.caption { display: block; }
	.place { background: var(--bg); }
	.place th { padding-left: var(--space-8); }
	.more { background: var(--bg); }
	.more td { height: auto; padding-left: var(--space-6); }
	.action { text-align: right; }
	.buttons { display: inline-flex; }
	.fold { display: inline-flex; }
	.fold.open :global(svg) { transform: rotate(180deg); }

	@media (max-width: 800px) {
		tr { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-4); padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
		th, .place th { flex: 1 0 100%; padding: 0; }
		td, .more td { height: auto; padding: 0; }
		tbody:first-child th { padding-right: 88px; }
		.buttons { position: absolute; top: var(--space-2); right: var(--space-2); }
		.place { padding-left: var(--space-6); }
	}
</style>
