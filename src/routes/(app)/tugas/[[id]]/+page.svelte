<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import TaskDialog from '#lib/tasks/TaskDialog.svelte';
	import TaskListPanel from '#lib/tasks/TaskListPanel.svelte';
	import { needsUser } from '#lib/tasks/tasks.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import { user } from '#lib/user.svelte.ts';

	const lists = $derived([...live.taskLists.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)));
	const over = (status: string) => status === 'done' || status === 'cancelled';
	let all = $state(false);
	const shown = $derived(lists.filter((list) => all || !over(list.status) || list.tasks.some((t) => t.id === id)));
	const waiting = $derived(lists.filter((l) => !over(l.status)).flatMap((l) => l.tasks).filter(needsUser).length);

	/** The address may name one task, as a notification does. */
	const id = $derived(page.params.id);
	const task = $derived(id ? lists.flatMap((l) => l.tasks).find((t) => t.id === id) : undefined);
	const finding = new Action();
	$effect(() => {
		const wanted = id;
		if (!wanted || !live.loaded || untrack(() => task)) return;
		void finding.run(async () => {
			try {
				const { data } = await call(api.GET('/v1/tasks/{id}', { params: { path: { id: wanted } } }));
				live.put.taskList((await call(api.GET('/v1/task-lists/{id}', { params: { path: { id: data.list_id } } }))).data);
			} catch (error) {
				if (!(error instanceof ApiError) || error.status !== 404) throw error;
				throw new ApiError(404, 'not_found', 'Tugas ini sudah tidak ada.');
			}
		});
	});
	const open = (task?: string) => goto(task ? `/tugas/${task}` : '/tugas', { reset: false });
</script>

<div class="page">
	<PageHead title="Tugas" subtitle={waiting ? `${waiting} tugas butuh perhatian kamu` : 'Dibagi AI di chat, dikerjakan Codex dan Claude Code'}>
		{#snippet actions()}
			{#if lists.some((l) => over(l.status))}<Toggle label="Tampilkan yang selesai" bind:checked={all} />{/if}
		{/snippet}
	</PageHead>
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat tugas">Izin yang dibutuhkan: session:read.</Alert>
	{:else if !live.loaded}
		{#if !live.failure}<p class="muted" role="status">Memuat tugas</p>{/if}
	{:else}
		{#if finding.error}<Alert tone="warning" title={finding.error} />{/if}
		{#each shown as list (list.id)}
			<TaskListPanel {list} onopen={open} />
		{:else}
			<div class="panel stack">
				<h2>Tidak ada tugas yang berjalan</h2>
				<p class="muted">Minta AI di chat membagi pekerjaan ke Codex atau Claude Code lewat Jentera. Daftarnya muncul di sini.</p>
			</div>
		{/each}
	{/if}
</div>

{#if task}<TaskDialog {task} onclose={() => open()} />{/if}
