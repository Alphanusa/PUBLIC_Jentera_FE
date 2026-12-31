<script lang="ts">
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type MCP } from '#lib/api/client.ts';
	import { mcpStatus } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';
	import McpDialog from './McpDialog.svelte';

	let mcps = $state.raw<MCP[]>();
	let adding = $state(false);
	/** A Jentera that is older than this app does not have this. */
	let missing = $state(false);
	const loading = new Action();
	const load = () =>
		loading.run(async () => {
			try {
				mcps = (await call(api.GET('/v1/mcps'))).data;
			} catch (error) {
				if (!(error instanceof ApiError) || error.status !== 404) throw error;
				missing = true;
			}
		});
	void load();
	$effect(() => live.watch('mcp', load));
</script>

{#if !missing}
	<section class="panel" aria-labelledby="pusat-mcp">
		<div class="head">
			<div>
				<h2 id="pusat-mcp">MCP yang bisa dipakai AI</h2>
				<p class="muted">Login sekali di sini, misalnya ke Penpot. AI dan agent-nya lalu memakainya lewat Jentera, tanpa memegang kuncinya.</p>
			</div>
			<Button kind="primary" icon="add" onclick={() => (adding = true)}>Tambah MCP</Button>
		</div>
		{#if loading.error}
			<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
		{/if}
		{#each mcps ?? [] as mcp (mcp.id)}
			{const look = $derived(mcpStatus[mcp.status])}
			<article aria-label={mcp.name}>
				<div class="what">
					<h3>{mcp.name}</h3>
					<p class="caption">{mcp.url}{mcp.owner.id === user.me?.id ? '' : `, milik ${mcp.owner.name}`}</p>
				</div>
				<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
				<span class="muted">{mcp.tools.length} tool</span>
				<Button icon="tune" href="/koneksi/mcp/{mcp.id}">Atur</Button>
			</article>
		{:else}
			{#if mcps}<p class="muted">Belum ada. AI baru bisa memakai MCP setelah kamu menambahkannya di sini dan memilihnya di Ubah izin.</p>{/if}
		{/each}
	</section>
{/if}

{#if adding}
	<McpDialog onclose={() => (adding = false)} onsaved={(saved) => void goto(`/koneksi/mcp/${saved.id}`)} />
{/if}

<style>
	.head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: var(--space-3); margin-bottom: var(--space-3); }
	.head > div { flex: 1 1 320px; }
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); padding: var(--space-4) 0; border-top: 1px solid var(--border); }
	article:first-of-type { border: 0; }
	.what { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere; }
</style>
