<script lang="ts">
	import { untrack } from 'svelte';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIAction } from '#lib/api/client.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import type { IconName } from '#lib/ui/icons.ts';

	/** What an AI did, newest first. `stamp` changes when there may be something new. */
	let { query, stamp = '' }: { query: { session_id?: string; chat_id?: string }; stamp?: string } = $props();

	const size = 30;
	let steps = $state.raw<AIAction[]>();
	let total = $state(0);
	const loading = new Action();
	let dirty = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	/** Reads the newest part again and keeps the older steps that were already on screen. */
	async function load(page = 1) {
		await loading.run(async () => {
			const answer = await call(api.GET('/v1/ai-actions', { params: { query: { ...query, page, size } } }));
			const known = new Map((steps ?? []).map((step) => [step.id, step]));
			for (const step of answer.data) known.set(step.id, step);
			steps = [...known.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
			total = answer.meta.total_count;
		});
	}
	const more = () => load(Math.floor((steps?.length ?? 0) / size) + 1);

	// Sessions report activity often, so at most one refresh happens every three seconds.
	$effect(() => {
		void stamp;
		untrack(() => {
			if (timer) return void (dirty = true);
			void load();
			timer = setTimeout(function next() {
				timer = undefined;
				if (!dirty) return;
				dirty = false;
				void load();
				timer = setTimeout(next, 3000);
			}, 3000);
		});
	});
	$effect(() => () => clearTimeout(timer));

	const icons: Record<AIAction['kind'], IconName> = {
		open_session: 'add', command: 'terminal', input: 'edit', prompt: 'chat', check: 'check', file_read: 'visibility',
		file_write: 'upload', file_mkdir: 'create_new_folder', file_move: 'drive_file_move', file_delete: 'delete'
	};
	const states: Record<AIAction['status'], string> = {
		running: 'sedang berjalan', success: '', failed: 'gagal', timed_out: 'waktunya habis', interrupted: 'dihentikan', unknown: 'hasilnya tidak pasti'
	};
</script>

{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
<ol>
	{#each steps ?? [] as step (step.id)}
		<li class={step.status}>
			<Icon name={icons[step.kind]} />
			<div>
				<strong class={{ muted: !step.purpose }}>{step.purpose || 'Tanpa deskripsi'}</strong>
				<span class="content mono">{step.content}</span>
				<span class="caption">{when(step.created_at)}{states[step.status] ? `, ${states[step.status]}` : ''}{step.exit_code ? `, kode ${step.exit_code}` : ''}</span>
			</div>
		</li>
	{:else}
		{#if steps}<li class="muted">Belum ada langkah AI.</li>{/if}
	{/each}
</ol>
{#if steps && steps.length < total}<Button kind="ghost" icon="expand_more" busy={loading.busy} onclick={more}>Lebih lama</Button>{/if}

<style>
	ol { display: flex; flex-direction: column; padding: 0; list-style: none; }
	li { display: flex; gap: var(--space-3); padding: var(--space-3) 0; }
	li > :global(span) { margin-top: 2px; color: var(--brand); }
	.failed > :global(span), .timed_out > :global(span) { color: var(--danger); }
	div { min-width: 0; }
	strong { display: block; font-weight: 500; overflow-wrap: anywhere; }
	strong.muted { font-weight: 400; }
	.content { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-secondary); font-size: 12px; }
</style>
