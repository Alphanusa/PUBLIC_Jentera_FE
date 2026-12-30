<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type TaskList } from '#lib/api/client.ts';
	import { listStatus, providers, taskStatus } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { tokens } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Menu, { type Item } from '#lib/ui/Menu.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { user } from '#lib/user.svelte.ts';
	import { moved, taskDetail } from './tasks';

	/** One list, as an AI made it. `onopen` shows one task. */
	let { list, onopen }: { list: TaskList; onopen: (task: string) => void } = $props();

	const look = $derived(listStatus[list.status]);
	const tasks = $derived([...list.tasks].sort((a, b) => a.position - b.position));
	const finished = $derived(list.status === 'done' || list.status === 'cancelled');
	const mayControl = $derived(user.can('session:control') && !finished);
	const queued = $derived(tasks.filter((t) => t.status === 'queued').length);
	const action = new Action();
	let dialog = $state<'cancel' | 'parallel'>();
	let parallel = $state('');
	const params = $derived({ path: { id: list.id } });

	type Answer = Promise<{ data?: { data: TaskList }; error?: unknown; response: Response }>;
	const settle = async (request: Answer) => live.put.taskList((await call(request)).data);
	const toggle = () =>
		action.run(() =>
			settle(list.status === 'paused' ? api.POST('/v1/task-lists/{id}/resume', { params }) : api.POST('/v1/task-lists/{id}/pause', { params }))
		);
	const change = (body: { order?: string[]; max_parallel?: number }) => settle(api.PATCH('/v1/task-lists/{id}', { params, body }));
	const move = (id: string, by: -1 | 1) => {
		const order = moved(list, id, by);
		if (order) void action.run(() => change({ order }));
	};
	const limit = $derived(/^\d{1,2}$/.test(parallel) && +parallel >= 1 && +parallel <= 10 ? +parallel : undefined);

	const items = $derived<Item[]>([
		{ label: 'Atur paralel', icon: 'tune', onclick: () => { parallel = String(list.max_parallel); dialog = 'parallel'; } },
		{ label: 'Batalkan semua', icon: 'close', danger: true, onclick: () => (dialog = 'cancel') }
	]);
</script>

<section class="panel" aria-label="Tugas {list.title}">
	<header>
		<div class="title">
			<h2>{list.title}</h2>
			<p class="caption">
				Dibagi {list.connection.name} di chat {list.chat.name}{list.project ? `, project ${list.project.name}` : ''}. Paling banyak {list.max_parallel} jalan bersamaan.
			</p>
		</div>
		<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
		{#if mayControl}
			<Button icon={list.status === 'paused' ? 'play_arrow' : 'pause'} busy={action.busy} onclick={toggle}>{list.status === 'paused' ? 'Lanjutkan' : 'Jeda'}</Button>
			<Menu label={list.title} {items} />
		{/if}
	</header>
	{#if action.error}<div class="error"><Alert tone="danger" title={action.error} /></div>{/if}
	<table>
		<thead><tr><th>Tugas</th><th>Status</th><th>Profil dan model</th><th>Token</th><th><span class="sr">Tindakan</span></th></tr></thead>
		<tbody>
			{#each tasks as task, i (task.id)}
				{const status = $derived(taskStatus[task.status])}
				<tr>
					<td>
						<button type="button" class="open" onclick={() => onopen(task.id)}>{task.title}</button>
						<span class="caption detail">{taskDetail(task, list)}</span>
					</td>
					<td><Status tone={status.tone} icon={status.icon}>{status.label}</Status></td>
					<td>{providers[task.provider]}, {task.account.name}<span class="caption">{task.model_used ?? task.model}, {task.server.name}</span></td>
					<td class="muted">{task.started_at ? tokens(task.usage?.total_tokens) : 'Belum ada'}</td>
					<td class="action">
						{#if mayControl && task.status === 'queued' && queued > 1}
							<ToolButton icon="arrow_upward" label="Dahulukan {task.title}" disabled={i === 0 || action.busy} onclick={() => move(task.id, -1)} />
							<ToolButton icon="arrow_downward" label="Belakangkan {task.title}" disabled={i === tasks.length - 1 || action.busy} onclick={() => move(task.id, 1)} />
						{:else if task.status === 'waiting_login' && live.accounts.get(task.account.id)?.can_manage}
							<ToolButton icon="login" label="Login untuk {task.title}" href="/akun-ai/login?account={task.account.id}&server={task.server.id}" />
						{:else if task.session}
							<ToolButton icon="terminal" label="Buka terminal {task.title}" href="/sesi/{task.session.id}" />
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</section>

{#if dialog === 'cancel'}
	<ActionDialog title="Batalkan semua yang belum selesai?" label="Batalkan semua" icon="close" danger onconfirm={() => settle(api.POST('/v1/task-lists/{id}/cancel', { params }))} onclose={() => (dialog = undefined)}>
		<p class="muted">Agent yang sedang berjalan ikut diakhiri. Perubahan file yang sudah dibuat tidak dibatalkan.</p>
	</ActionDialog>
{:else if dialog === 'parallel'}
	<ActionDialog title="Berapa tugas boleh jalan bersamaan?" label="Simpan" icon="check" disabled={!limit} onconfirm={() => change({ max_parallel: limit })} onclose={() => (dialog = undefined)}>
		<Field label="Jumlah" inputmode="numeric" error={limit ? undefined : 'Isi 1 sampai 10'} hint="Tetap dibatasi sesi bersamaan di setiap profil AI" bind:value={parallel} />
	</ActionDialog>
{/if}

<style>
	section { padding: 0; }
	header { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); padding: var(--space-4); }
	.title { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere; }
	.error { padding: 0 var(--space-4) var(--space-3); }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-3) var(--space-4); text-align: left; font: 600 12px/1.4 var(--font-sans); color: var(--text-secondary); }
	td { height: 72px; padding: var(--space-2) var(--space-4); }
	td:first-child { width: 45%; }
	.open { padding: 0; border: 0; background: none; font-weight: 500; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
	.open:hover { color: var(--brand); }
	td .caption { display: block; }
	.detail { display: -webkit-box !important; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow-wrap: anywhere; }
	.action { text-align: right; white-space: nowrap; }
	.sr { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }

	@media (max-width: 800px) {
		thead { display: none; }
		tr { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-4); padding: var(--space-3) var(--space-4); border-top: 1px solid var(--border); }
		td { height: auto; padding: 0; }
		td:first-child { width: calc(100% - 84px); flex: none; }
		td:nth-child(4) { display: none; }
		.action { position: absolute; top: var(--space-2); right: var(--space-2); }
	}
</style>
