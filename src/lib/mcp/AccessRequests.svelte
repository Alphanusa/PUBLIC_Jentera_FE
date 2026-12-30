<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type AccessRequest } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import { describeRequest } from './requests';

	const requests = $derived([...live.accessRequests.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)));
	const action = new Action();
	let busy = $state<string>();

	function answer(request: AccessRequest, how: 'approve' | 'deny') {
		busy = request.id + how;
		return action.run(async () => {
			const options = { params: { path: { id: request.id } } };
			try {
				await call(how === 'approve' ? api.POST('/v1/access-requests/{id}/approve', options) : api.POST('/v1/access-requests/{id}/deny', options));
			} catch (error) {
				// Someone else was faster, or the app is gone. Either way nothing waits here any more.
				if (error instanceof ApiError && (error.code === 'already_decided' || error.status === 404)) live.put.answered(request.id);
				throw error;
			}
			live.put.answered(request.id);
		});
	}
</script>

{#each requests as request (request.id)}
	{const text = $derived(describeRequest(request))}
	<article class="panel" aria-label={text.title}>
		<div class="what">
			<h3>{text.title}</h3>
			<p class="caption">{request.connection.name}{request.chat ? `, chat ${request.chat.name}` : ''}, {when(request.created_at)}</p>
			<p><span class="muted">Alasan menurut AI:</span> {request.reason || 'tidak disebutkan'}</p>
			<p class="caption">{text.effect}</p>
		</div>
		<div class="row">
			<Button icon="close" disabled={action.busy} busy={action.busy && busy === `${request.id}deny`} onclick={() => answer(request, 'deny')}>Tolak</Button>
			<Button kind="primary" icon="check" disabled={action.busy} busy={action.busy && busy === `${request.id}approve`} onclick={() => answer(request, 'approve')}>Izinkan</Button>
		</div>
	</article>
{/each}
{#if action.error}<Alert tone="danger" title={action.error} />{/if}

<style>
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); border-color: var(--warning); }
	.what { display: flex; flex: 1 1 360px; flex-direction: column; gap: var(--space-1); min-width: 0; overflow-wrap: anywhere; }
</style>
