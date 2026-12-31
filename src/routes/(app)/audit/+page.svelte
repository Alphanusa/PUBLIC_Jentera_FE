<script lang="ts">
	import { page } from '$app/state';
	import Activities from '#lib/audit/Activities.svelte';
	import AuditLog from '#lib/audit/AuditLog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	const all = $derived(page.url.searchParams.get('lihat') === 'semua');
	const mcp = $derived(page.url.searchParams.get('mcp') ?? '');
</script>

<div class="page">
	<PageHead title="Audit" subtitle="Siapa melakukan apa, di mana, dan hasilnya" />
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat audit">Izin yang dibutuhkan: session:read.</Alert>
	{:else}
		<nav aria-label="Tampilan audit">
			<a href="/audit" aria-current={all ? undefined : 'page'}>Menurut tujuan AI</a>
			<a href="/audit?lihat=semua" aria-current={all ? 'page' : undefined}>Semua catatan</a>
		</nav>
		{#if all}{#key mcp}<AuditLog {mcp} />{/key}{:else}<Activities />{/if}
	{/if}
</div>

<style>
	nav { display: flex; gap: var(--space-5); border-bottom: 1px solid var(--border); }
	a { padding: var(--space-2) 0; border-bottom: 2px solid transparent; color: var(--text-secondary); font-weight: 500; }
	a[aria-current] { border-color: var(--brand); color: var(--text); }
</style>
