<script lang="ts">
	import { untrack } from 'svelte';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Activity } from '#lib/api/client.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Select from '#lib/ui/Select.svelte';
	import ActivityItem from './ActivityItem.svelte';
	import { periods, since } from './period';

	let period = $state('7');
	let page = $state(1);
	let pages = $state(1);
	let activities = $state.raw<Activity[]>();
	let loading = $state.raw(new Action());
	function load() {
		// A new one each time, so that a slower answer to an older choice counts for nothing.
		const mine = (loading = new Action());
		return mine.run(async () => {
			const query = { page, size: 25, top_level: true, filter_date_start: since(period) };
			const { data, meta } = await call(api.GET('/v1/activities', { params: { query } }));
			if (mine !== loading) return;
			activities = data;
			pages = Math.max(1, meta.total_page);
		});
	}
	$effect(() => {
		void [period, page];
		untrack(() => void load());
	});
</script>

<div class="bar">
	<Select bare label="Waktu" bind:value={period} onchange={() => (page = 1)} options={periods} />
	<Button kind="ghost" icon="refresh" busy={loading.busy} onclick={load}>Muat ulang</Button>
</div>
<p class="caption">Tujuan dan langkah ditulis oleh AI, jadi bukan bukti. Jumlah dan catatan di dalamnya dibuat Jentera.</p>
{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
{#if activities?.length}
	<div class="panel rows">{#each activities as activity (activity.id)}<ActivityItem {activity} />{/each}</div>
{:else if activities}
	<p class="panel muted">Belum ada pekerjaan AI di waktu ini. Tindakanmu sendiri ada di Semua catatan.</p>
{:else if !loading.error}
	<p class="muted" role="status">Memuat pekerjaan AI</p>
{/if}
{#if pages > 1}
	<div class="row end">
		<Button disabled={page <= 1} onclick={() => page--}>Sebelumnya</Button>
		<span class="muted">Halaman {page} dari {pages}</span>
		<Button disabled={page >= pages} onclick={() => page++}>Berikutnya</Button>
	</div>
{/if}

<style>
	.bar { display: flex; flex-wrap: wrap; gap: var(--space-3); }
	.rows { padding: 0; }
	.rows > :global(details:first-child) { border-top: 0; }
</style>
