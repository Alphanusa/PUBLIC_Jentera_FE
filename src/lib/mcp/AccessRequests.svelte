<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type AccessRequest } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Arguments from './Arguments.svelte';
	import { describeRequest } from './requests';

	const requests = $derived([...live.accessRequests.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)));
	const action = new Action();
	let busy = $state<string>();

	type How = 'approve' | 'chat' | 'deny';
	function answer(request: AccessRequest, how: How) {
		busy = request.id + how;
		return action.run(async () => {
			const params = { path: { id: request.id } };
			try {
				if (how === 'deny') await call(api.POST('/v1/access-requests/{id}/deny', { params }));
				else await call(api.POST('/v1/access-requests/{id}/approve', { params, body: how === 'chat' ? { for_chat: true } : undefined }));
			} catch (error) {
				// Someone else was faster, or the app is gone. Either way nothing waits here any more.
				if (error instanceof ApiError && (error.code === 'already_decided' || error.status === 404)) live.put.answered(request.id);
				throw error;
			}
			live.put.answered(request.id);
		});
	}
	const wholeChat = (request: AccessRequest) => request.kind === 'mcp_call' && !!request.chat;
	const from = (request: AccessRequest) =>
		[request.connection.name, request.chat && `chat ${request.chat.name}`, request.mcp && request.session && `agent ${request.session.name}`, when(request.created_at)].filter(Boolean).join(', ');
</script>

{#each requests as request (request.id)}
	{const text = $derived(describeRequest(request))}
	{const button = $derived((how: How) => ({ disabled: action.busy, busy: action.busy && busy === request.id + how, onclick: () => void answer(request, how) }))}
	<article class="panel" aria-label={text.title}>
		<div class="what">
			<h3>{text.title}</h3>
			<p class="caption">{from(request)}</p>
			{#if request.purpose}<p><span class="muted">Tujuan menurut AI:</span> {request.purpose}{request.step ? `, langkah ${request.step}` : ''}</p>{/if}
			{#if request.kind === 'mcp_pause'}<p>{request.reason}</p>
			{:else if request.kind === 'repo'}<p><span class="muted">Yang meminta:</span> {request.reason}</p>
			{:else if request.reason || request.kind !== 'mcp_call'}<p><span class="muted">Alasan menurut AI:</span> {request.reason || 'tidak disebutkan'}</p>{/if}
			{#if request.arguments}<Arguments value={request.arguments} />{/if}
			<p class="caption">{text.effect}</p>
			{#if wholeChat(request)}
				<p class="caption">
					"Izinkan selama chat ini" berlaku untuk chat {request.chat?.name} dan semua agent-nya, dengan isi apa pun. Untuk mengakhirinya, ubah aturan di <a href="/koneksi/mcp/{request.mcp?.id}">halaman {request.mcp?.name}</a>.
				</p>
			{/if}
		</div>
		<div class="row">
			{#if request.mcp && request.session}<Button kind="ghost" icon="terminal" href="/sesi/{request.session.id}">Lihat sesi</Button>{/if}
			<Button icon="close" {...button('deny')}>{text.no ?? 'Tolak'}</Button>
			{#if wholeChat(request)}<Button icon="chat" {...button('chat')}>Izinkan selama chat ini</Button>{/if}
			<Button kind="primary" icon="check" {...button('approve')}>{text.yes ?? 'Izinkan'}</Button>
		</div>
	</article>
{/each}
{#if action.error}<Alert tone="danger" title={action.error} />{/if}

<style>
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); border-color: var(--warning); }
	.what { display: flex; flex: 1 1 360px; flex-direction: column; gap: var(--space-1); min-width: 0; overflow-wrap: anywhere; }
	.row { flex-wrap: wrap; }
</style>
