<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type ChatNotice, type Connection } from '#lib/api/client.ts';
	import { noticeEvent, noticeState, noticeTopic } from '#lib/labels.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Status from '#lib/ui/Status.svelte';

	/** What Jentera told the chats of a connection, and whether it arrived. */
	let { connection, onclose }: { connection: Connection; onclose: () => void } = $props();

	let notices = $state.raw<ChatNotice[]>();
	let page = 0;
	let more = $state(false);
	const loading = new Action();
	const load = () =>
		loading.run(async () => {
			const params = { path: { id: connection.id }, query: { page: page + 1, size: 20 } };
			const { data, meta } = await call(api.GET('/v1/connections/{id}/notices', { params }));
			// New notices move the older ones to the next page, so some come twice.
			const known = new Set(notices?.map((n) => n.id));
			notices = [...(notices ?? []), ...data.filter((n) => !known.has(n.id))];
			page++;
			more = page < meta.total_page;
		});
	void load();
</script>

<Dialog title="Riwayat kabar {connection.label}" {onclose}>
	<p class="muted">Jentera mengabari chat saat agent atau tugas yang dimulainya sudah siap. Riwayatnya disimpan 30 hari.</p>
	{#each notices ?? [] as notice (notice.id)}
		{const state = $derived(noticeState[notice.state])}
		<article aria-label={notice.title}>
			<div class="head">
				<strong>{notice.title}</strong>
				<Status tone={state.tone} icon={state.icon}>{state.label}</Status>
			</div>
			<p class="caption">{noticeTopic(notice)}, untuk chat {notice.chat.name}</p>
			<ol>
				<li><time datetime={notice.created_at}>{when(notice.created_at)}</time><span>Kabar dibuat</span></li>
				{#each notice.history as entry, i (i)}
					<li><time datetime={entry.created_at}>{when(entry.created_at)}</time><span>{noticeEvent(entry)}</span></li>
				{/each}
			</ol>
		</article>
	{:else}
		{#if notices}<p class="muted">Belum ada kabar dalam 30 hari terakhir.</p>
		{:else if !loading.error}<p class="muted" role="status">Memuat riwayat</p>{/if}
	{/each}
	{#if loading.error}<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>{/if}
	{#snippet actions()}
		{#if more}<Button kind="ghost" busy={loading.busy} onclick={load}>Muat yang lebih lama</Button>{/if}
		<Button onclick={onclose}>Tutup</Button>
	{/snippet}
</Dialog>

<style>
	article { display: flex; flex-direction: column; gap: var(--space-1); padding-top: var(--space-4); border-top: 1px solid var(--border); overflow-wrap: anywhere; }
	.head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-1) var(--space-4); }
	strong { font-weight: 500; }
	ol { margin: var(--space-1) 0 0; padding: 0; list-style: none; font-size: 14px; }
	li { display: flex; gap: var(--space-3); }
	time { flex: 0 0 136px; color: var(--text-secondary); }
	li span { min-width: 0; }
</style>
