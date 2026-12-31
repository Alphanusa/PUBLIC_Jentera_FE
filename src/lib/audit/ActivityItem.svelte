<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Activity } from '#lib/api/client.ts';
	import { providers } from '#lib/labels.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ActivityItem from './ActivityItem.svelte';
	import EventList from './EventList.svelte';
	import { summaryText } from './summary';

	/** One purpose of an AI, which opens into its steps, and into the agents that it started. */
	let { activity }: { activity: Activity } = $props();
	type Step = NonNullable<Activity['steps']>[number];

	let steps = $state.raw<Step[]>();
	let agents = $state.raw<Activity[]>([]);
	let opened = $state<Record<string, boolean>>({});
	const loading = new Action();
	const load = () =>
		loading.run(async () => {
			const params = { path: { id: activity.id } };
			const [detail, started] = await Promise.all([
				call(api.GET('/v1/activities/{id}', { params })),
				// An agent starts no others.
				activity.agent ? undefined : call(api.GET('/v1/activities', { params: { query: { parent_id: activity.id, size: 100 } } }))
			]);
			steps = detail.data.steps ?? [];
			agents = [...(started?.data ?? [])].reverse();
		});

	const who = $derived(
		activity.agent
			? [providers[activity.agent.provider], activity.agent.task && `tugas ${activity.agent.task.name}`]
			: [activity.connection.name, activity.chat && `chat ${activity.chat.name}`]
	);
	const show = (key: string) => (event: Event & { currentTarget: HTMLDetailsElement }) => {
		if (event.currentTarget.open) opened[key] = true;
	};
</script>

{#snippet tally(of: Activity | Step)}
	<span class="caption">{summaryText(of.summary)}{of.failed ? `, ${of.failed} gagal` : ''}</span>
{/snippet}

<details ontoggle={(event) => { if (event.currentTarget.open && !steps) void load(); }}>
	<summary>
		<Icon name="chevron_right" />
		<div class="what">
			<strong>{activity.purpose}</strong>
			<span class="caption">{[...who, when(activity.started_at)].filter(Boolean).join(', ')}</span>
			{@render tally(activity)}
		</div>
		{#if activity.notable}<Status tone="warning" icon="warning">{activity.notable} perlu dilihat</Status>{/if}
		{#if activity.open}<Status tone="success" icon="play_arrow">Berjalan</Status>{/if}
	</summary>
	<div class="inside">
		{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
		{#if steps}
			{#if activity.agent?.session}<p class="caption lead"><a href="/sesi/{activity.agent.session.id}">Buka sesi {activity.agent.session.name}</a></p>{/if}
			{#if activity.notable}
				<details ontoggle={show('notable')}>
					<summary>
						<Icon name="chevron_right" />
						<div class="what"><strong>Perlu dilihat</strong><span class="caption">{activity.notable} yang gagal, ditolak, menghapus sesuatu, atau butuh izin</span></div>
					</summary>
					{#if opened.notable}<EventList query={{ activity_id: activity.id, notable: true }} />{/if}
				</details>
			{/if}
			{#each steps as step (step.id)}
				{const key = $derived(step.id ?? 'none')}
				<details ontoggle={show(key)}>
					<summary>
						<Icon name="chevron_right" />
						<div class="what"><strong>{step.id ? step.name : 'Di luar langkah'}</strong>{@render tally(step)}</div>
					</summary>
					{#if opened[key]}<EventList query={step.id ? { activity_id: activity.id, step_id: step.id } : { activity_id: activity.id, no_step: true }} />{/if}
				</details>
			{/each}
			{#each agents as agent (agent.id)}<ActivityItem activity={agent} />{/each}
			{#if !steps.length && !agents.length}<p class="caption lead">Belum ada tindakan.</p>{/if}
		{:else if !loading.error}
			<p class="caption lead" role="status">Memuat langkah</p>
		{/if}
	</div>
</details>

<style>
	details { border-top: 1px solid var(--border); }
	summary { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-4); padding: var(--space-3) var(--space-4); cursor: pointer; list-style: none; }
	summary::-webkit-details-marker { display: none; }
	summary:hover { background: var(--hover); }
	details[open] > summary > :global(span:first-child) { transform: rotate(90deg); }
	.what { display: flex; flex: 1 1 180px; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
	strong { font-weight: 500; }
	.inside { margin-left: var(--space-6); border-left: 1px solid var(--border); }
	.lead { padding: var(--space-3) var(--space-4); }
	@media (max-width: 800px) { .inside { margin-left: var(--space-2); } }
</style>
