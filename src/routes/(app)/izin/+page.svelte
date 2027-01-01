<script lang="ts">
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type ApprovalRule } from '#lib/api/client.ts';
	import { sessionLabel } from '#lib/approval/approve.ts';
	import ApprovalDialog from '#lib/approval/ApprovalDialog.svelte';
	import ConfirmationResult from '#lib/approval/ConfirmationResult.svelte';
	import Outcome from '#lib/approval/Outcome.svelte';
	import Warnings from '#lib/approval/Warnings.svelte';
	import { now } from '#lib/clock.svelte.ts';
	import AccessRequests from '#lib/mcp/AccessRequests.svelte';
	import SkillProposals from '#lib/skills/SkillProposals.svelte';
	import { isPending, live } from '#lib/live.svelte.ts';
	import { countdown } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Command from '#lib/ui/Command.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	// Answered requests stay in their place until the page is opened again. Removing them would
	// move the next request under a click that was already on its way.
	const requests = $derived([...live.approvals.values()]);
	const waiting = $derived(live.pending.length + live.accessRequests.size + live.proposals.length);
	// A notification leads straight to its request.
	let openedId = $derived(page.url.searchParams.get('id') ?? undefined);
	const opened = $derived(openedId ? live.approvals.get(openedId) : undefined);

	let rules = $state.raw<ApprovalRule[]>();
	let revoking = $state.raw<ApprovalRule>();
	const loading = new Action();
	const loadRules = () =>
		loading.run(async () => {
			rules = (await call(api.GET('/v1/approval-rules'))).data;
		});
	if (user.can('session:read')) void loadRules();

	async function revoke(rule: ApprovalRule) {
		await call(api.DELETE('/v1/approval-rules/{id}', { params: { path: { id: rule.id } } }));
		rules = rules?.filter((r) => r.id !== rule.id);
	}
</script>

<div class="page">
	<PageHead title="Permintaan izin" subtitle={waiting ? `${waiting} menunggu jawaban, dari semua server` : 'Tidak ada yang menunggu'} />
	<ConfirmationResult success="Verifikasi berhasil. Izin sudah diberikan." />
	<AccessRequests />
	<SkillProposals />
	{#if user.can('session:read')}
		{#each requests as approval (approval.id)}
			{const open = $derived(isPending(approval))}
			<article class={['panel', { open }]} aria-label="Permintaan dari {approval.server.name}">
				<div class="what">
					<h3>Minta izin sudo</h3>
					<Command value={approval.command} />
					<p class="caption">{approval.reason || 'AI tidak memberi alasan.'}</p>
					{#if open}<Warnings {approval} />{/if}
				</div>
				<Meta label="Server" value={approval.server.name} />
				{#if approval.session}<Meta label={sessionLabel(approval)} value={approval.session.name} />{/if}
				{#if open}
					<Meta label="Kedaluwarsa dalam" value={countdown(Date.parse(approval.expires_at) - now())} />
					<Button icon="visibility" onclick={() => (openedId = approval.id)}>
						{user.can('sudo:approve') ? 'Periksa dan jawab' : 'Lihat'}
					</Button>
				{:else}
					<Outcome {approval} />
				{/if}
			</article>
		{:else}
			{#if live.loaded && !live.accessRequests.size && !live.proposals.length}<p class="panel muted">Permintaan sudo dari server akan muncul di sini.</p>{/if}
		{/each}

		<div>
			<h2>Selalu diizinkan</h2>
			<p class="muted">Command ini jalan tanpa bertanya, kecuali asal sesinya tidak bisa dipastikan.</p>
		</div>
		{#if loading.error}
			<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={loadRules}>Coba lagi</Button></Alert>
		{/if}
		{#each rules ?? [] as rule (rule.id)}
			<article class="panel">
				<div class="what">
					<Command value={rule.command} />
					<p class="caption">
						Oleh {rule.created_by.name}, {new Date(rule.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
					</p>
				</div>
				<Meta label="Server" value={rule.server.name} />
				{#if user.can('sudo:approve')}<Button icon="close" onclick={() => (revoking = rule)}>Cabut</Button>{/if}
			</article>
		{:else}
			{#if rules}<p class="panel muted">Belum ada command yang selalu diizinkan.</p>{/if}
		{/each}
	{:else if !user.can('mcp:manage')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat permintaan">Izin yang dibutuhkan: session:read.</Alert>
	{/if}
</div>

{#if opened}
	<ApprovalDialog
		approval={opened}
		onclose={() => {
			openedId = undefined;
			// "Always allow" may have added one.
			void loadRules();
		}}
	/>
{/if}
{#if revoking}
	{const rule = $derived(revoking)}
	<ActionDialog title="Cabut izin permanen?" label="Cabut" icon="close" onconfirm={() => revoke(rule)} onclose={() => (revoking = undefined)}>
		<Command value={rule.command} />
		<p class="muted">Setelah dicabut, command ini bertanya lagi setiap kali dijalankan di {rule.server.name}.</p>
	</ActionDialog>
{/if}

<style>
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); }
	.open { border-color: var(--warning); }
	.what { flex: 1 1 360px; min-width: 0; display: flex; flex-direction: column; gap: var(--space-2); }
</style>
