<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AuditEvent } from '#lib/api/client.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import AuditRows from './AuditRows.svelte';

	/** The entries of an activity, or of one step of it, newest first. */
	type Props = { query: { activity_id: string; step_id?: string; no_step?: boolean; notable?: boolean } };
	let { query }: Props = $props();

	let events = $state.raw<AuditEvent[]>();
	let page = 0;
	let more = $state(false);
	const loading = new Action();
	const load = () =>
		loading.run(async () => {
			const { data, meta } = await call(api.GET('/v1/audit', { params: { query: { ...query, page: page + 1, size: 50 } } }));
			// New entries move the older ones to the next page, so some come twice.
			const known = new Set(events?.map((e) => e.id));
			events = [...(events ?? []), ...data.filter((e) => !known.has(e.id))];
			page++;
			more = page < meta.total_page;
		});
	void load();
</script>

{#if events?.length}<AuditRows {events} compact />
{:else if events}<p class="caption empty">Rinciannya sudah dihapus. Yang tersisa hanya jumlahnya.</p>
{:else if !loading.error}<p class="caption empty" role="status">Memuat catatan</p>{/if}
{#if loading.error}<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>{/if}
{#if more}<div class="empty"><Button kind="ghost" busy={loading.busy} onclick={load}>Muat yang lebih lama</Button></div>{/if}

<style>
	.empty { padding: var(--space-3) var(--space-4); }
</style>
