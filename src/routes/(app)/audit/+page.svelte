<script lang="ts">
	import { untrack } from 'svelte';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AuditEvent } from '#lib/api/client.ts';
	import AuditRows from '#lib/audit/AuditRows.svelte';
	import { auditActions, outcomes } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { user } from '#lib/user.svelte.ts';

	let server = $state('');
	let action = $state('');
	let outcome = $state('');
	let period = $state('1');
	let page = $state(1);

	let events = $state.raw<AuditEvent[]>();
	let pages = $state(1);
	let failure = $state<string>();
	let run = 0;

	const all = (label: string, entries: [string, string][]) => [
		{ value: '', label },
		...entries.map(([value, label]) => ({ value, label }))
	];

	/** The start of the day in the user's own time zone, `days` days counting today. */
	function since(days: number) {
		const date = new Date();
		date.setHours(0, 0, 0, 0);
		date.setDate(date.getDate() - (days - 1));
		return date.toISOString();
	}

	async function load() {
		const current = ++run;
		failure = undefined;
		const query = {
			page,
			size: 50,
			server_id: server || undefined,
			action: (action || undefined) as AuditEvent['action'] | undefined,
			outcome: (outcome || undefined) as AuditEvent['outcome'] | undefined,
			filter_date_start: period ? since(Number(period)) : undefined
		};
		const request = new Action();
		await request.run(async () => {
			const answer = await call(api.GET('/v1/audit', { params: { query } }));
			// A slower answer to an older filter must not replace this one.
			if (current !== run) return;
			events = answer.data;
			pages = Math.max(1, answer.meta.total_page);
		});
		if (current === run) failure = request.error;
	}

	const allowed = $derived(user.can('session:read'));
	$effect(() => {
		void [server, action, outcome, period, page];
		if (allowed) untrack(() => void load());
	});
	const first = () => (page = 1);
</script>

<div class="page">
	<PageHead title="Audit" subtitle="Siapa melakukan apa, di mana, dan hasilnya">
		{#snippet actions()}<Button kind="ghost" icon="refresh" onclick={load}>Muat ulang</Button>{/snippet}
	</PageHead>
	{#if !allowed}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat audit">Izin yang dibutuhkan: session:read.</Alert>
	{:else}
		<div class="filters">
			<Select bare label="Server" bind:value={server} onchange={first} options={all('Semua server', [...live.servers.values()].map((s) => [s.id, s.name]))} />
			<Select bare label="Tindakan" bind:value={action} onchange={first} options={all('Semua tindakan', Object.entries(auditActions))} />
			<Select bare label="Hasil" bind:value={outcome} onchange={first} options={all('Semua hasil', Object.entries(outcomes).map(([value, look]) => [value, look.label]))} />
			<Select
				bare
				label="Waktu"
				bind:value={period}
				onchange={first}
				options={[{ value: '1', label: 'Hari ini' }, { value: '7', label: '7 hari terakhir' }, { value: '30', label: '30 hari terakhir' }, { value: '', label: 'Semua waktu' }]}
			/>
		</div>
		{#if failure}<Alert tone="danger" title={failure} />{/if}
		{#if events?.length}
			<div class="panel rows"><AuditRows {events} /></div>
		{:else if events}
			<p class="panel muted">Tidak ada catatan untuk pilihan ini.</p>
		{:else if !failure}
			<p class="muted" role="status">Memuat audit</p>
		{/if}
		{#if pages > 1}
			<div class="row end">
				<Button disabled={page <= 1} onclick={() => page--}>Sebelumnya</Button>
				<span class="muted">Halaman {page} dari {pages}</span>
				<Button disabled={page >= pages} onclick={() => page++}>Berikutnya</Button>
			</div>
		{/if}
	{/if}
</div>

<style>
	.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 240px)); gap: var(--space-3); }
	.rows { padding: var(--space-2) 0; }
</style>
