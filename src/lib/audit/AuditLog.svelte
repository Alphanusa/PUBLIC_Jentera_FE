<script lang="ts">
	import { untrack } from 'svelte';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AuditEvent, type MCP } from '#lib/api/client.ts';
	import { auditActions, outcomes } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { user } from '#lib/user.svelte.ts';
	import AuditRows from './AuditRows.svelte';
	import { periods, since } from './period';

	/** `mcp` is the MCP server to begin with, from a link. */
	let { mcp: first }: { mcp: string } = $props();
	let server = $state('');
	let mcp = $state((() => first)());
	let action = $state('');
	let outcome = $state('');
	let period = $state((() => (first ? '30' : '1'))());
	let page = $state(1);

	let mcps = $state.raw<MCP[]>([]);
	if (user.can('mcp:manage')) void call(api.GET('/v1/mcps')).then(({ data }) => (mcps = data), () => {});
	let events = $state.raw<AuditEvent[]>();
	let pages = $state(1);
	let loading = $state.raw(new Action());

	const all = (label: string, entries: [string, string][]) => [
		{ value: '', label },
		...entries.map(([value, label]) => ({ value, label }))
	];

	function load() {
		// A new one each time, so that a slower answer to an older filter counts for nothing.
		const mine = (loading = new Action());
		const query = {
			page,
			size: 50,
			server_id: server || undefined,
			mcp_id: mcp || undefined,
			action: (action || undefined) as AuditEvent['action'] | undefined,
			outcome: (outcome || undefined) as AuditEvent['outcome'] | undefined,
			filter_date_start: since(period)
		};
		return mine.run(async () => {
			const answer = await call(api.GET('/v1/audit', { params: { query } }));
			if (mine !== loading) return;
			events = answer.data;
			pages = Math.max(1, answer.meta.total_page);
		});
	}

	$effect(() => {
		void [server, mcp, action, outcome, period, page];
		untrack(() => void load());
	});
	const restart = () => (page = 1);
</script>

<div class="filters">
	<Select bare label="Server" bind:value={server} onchange={restart} options={all('Semua server', [...live.servers.values()].map((s) => [s.id, s.name]))} />
	{#if mcps.length}<Select bare label="MCP" bind:value={mcp} onchange={restart} options={all('Semua MCP', mcps.map((m) => [m.id, m.name]))} />{/if}
	<Select bare label="Tindakan" bind:value={action} onchange={restart} options={all('Semua tindakan', Object.entries(auditActions))} />
	<Select bare label="Hasil" bind:value={outcome} onchange={restart} options={all('Semua hasil', Object.entries(outcomes).map(([value, look]) => [value, look.label]))} />
	<Select bare label="Waktu" bind:value={period} onchange={restart} options={periods} />
	<Button kind="ghost" icon="refresh" onclick={load}>Muat ulang</Button>
</div>
{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
{#if events?.length}
	<div class="panel rows"><AuditRows {events} /></div>
{:else if events}
	<p class="panel muted">Tidak ada catatan untuk pilihan ini.</p>
{:else if !loading.error}
	<p class="muted" role="status">Memuat audit</p>
{/if}
{#if pages > 1}
	<div class="row end">
		<Button disabled={page <= 1} onclick={() => page--}>Sebelumnya</Button>
		<span class="muted">Halaman {page} dari {pages}</span>
		<Button disabled={page >= pages} onclick={() => page++}>Berikutnya</Button>
	</div>
{/if}

<style>
	.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 240px)); gap: var(--space-3); }
	.rows { padding: var(--space-2) 0; }
</style>
