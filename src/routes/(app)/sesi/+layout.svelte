<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Session } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { live } from '#lib/live.svelte.ts';
	import { sessionLook } from '#lib/session/look.ts';
	import NewSession from '#lib/session/NewSession.svelte';
	import { tabs } from '#lib/session/tabs.svelte.ts';
	import { age } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { user } from '#lib/user.svelte.ts';

	let { children } = $props();

	const current = $derived(page.params.id);
	let creating = $derived(page.url.searchParams.has('baru'));

	/** Sessions from chats sit under their project and chat. The rest was opened by people. */
	const groups = $derived.by(() => {
		type Chat = { name: string; items: Session[] };
		const projects = new Map<string, { name: string; count: number; chats: Map<string, Chat> }>();
		const manual: Session[] = [];
		const pc: Session[] = [];
		const ended: Session[] = [];
		for (const session of [...live.sessions.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
			if (session.status === 'ended') ended.push(session);
			else if (session.origin === 'pc') pc.push(session);
			else if (session.origin === 'manual') manual.push(session);
			else {
				const key = session.project?.id ?? '';
				const project = projects.get(key) ?? { name: session.project?.name ?? 'Tanpa project', count: 0, chats: new Map<string, Chat>() };
				const chat = project.chats.get(session.chat?.id ?? '') ?? { name: session.chat?.name ?? 'Tanpa chat', items: [] };
				chat.items.push(session);
				project.count++;
				project.chats.set(session.chat?.id ?? '', chat);
				projects.set(key, project);
			}
		}
		return {
			// Sessions without a project come last.
			projects: [...projects.entries()].sort(([a, x], [b, y]) => +!a - +!b || x.name.localeCompare(y.name)),
			people: [
				{ name: 'Sesi manual', icon: 'person' as const, items: manual },
				{ name: 'Dibuka di komputer', icon: 'computer' as const, items: pc }
			].filter((group) => group.items.length),
			ended
		};
	});

	function closeTab(id: string) {
		const next = tabs.close(id);
		if (id === current) void goto(next ? `/sesi/${next}` : '/sesi');
	}
</script>

{#snippet item(session: Session)}
	{const status = $derived(sessionLook(session))}
	<a class="item" href="/sesi/{session.id}" aria-current={session.id === current ? 'page' : undefined}>
		<Icon name="terminal" />
		<span class="text">
			<span class="name">{session.name}</span>
			<span class="facts"><Status tone={status.tone} icon={status.icon}>{status.label}</Status><span class="mono where">{session.server.name}</span></span>
		</span>
		<span class="mono age">{age(now() - Date.parse(session.last_activity_at))}</span>
	</a>
{/snippet}

{#if !user.can('session:read')}
	<div class="page"><Alert tone="warning" title="Akunmu tidak punya izin melihat sesi">Izin yang dibutuhkan: session:read.</Alert></div>
{:else}
	<div class={['workspace', { open: current }]}>
		<aside aria-label="Daftar sesi">
			<header>
				<h2>Sesi</h2>
				{#if user.can('session:control')}
					<ToolButton icon="add" label="Buka terminal" onclick={() => (creating = true)} />
				{/if}
			</header>
			{#each groups.projects as [key, project] (key)}
				<h3 class="group"><Icon name="folder_open" />{project.name}<span class="mono">{project.count}</span></h3>
				{#each project.chats as [id, chat] (id)}
					<h4 class="group"><Icon name="smart_toy" />{chat.name}<span class="mono">{chat.items.length}</span></h4>
					{#each chat.items as session (session.id)}{@render item(session)}{/each}
				{/each}
			{/each}
			{#each groups.people as group (group.name)}
				<h3 class="group"><Icon name={group.icon} />{group.name}<span class="mono">{group.items.length}</span></h3>
				{#each group.items as session (session.id)}{@render item(session)}{/each}
			{/each}
			{#if live.loaded && !groups.projects.length && !groups.people.length}<p class="empty muted">Belum ada terminal yang berjalan.</p>{/if}
			{#if groups.ended.length}
				<details>
					<summary class="group"><Icon name="history" />Sudah berakhir<span class="mono">{groups.ended.length}</span></summary>
					{#each groups.ended as session (session.id)}{@render item(session)}{/each}
				</details>
			{/if}
		</aside>
		<div class="main">
			{#if tabs.ids.length}
				<nav class="tabs" aria-label="Terminal terbuka">
					{#each tabs.ids as id (id)}
						{const name = $derived(live.sessions.get(id)?.name ?? 'Sesi')}
						<span class={['tab', { active: id === current }]}>
							<a href="/sesi/{id}" aria-current={id === current ? 'page' : undefined}><Icon name="terminal" />{name}</a>
							<button type="button" aria-label="Tutup tab {name}, terminal tetap berjalan" onclick={() => closeTab(id)}>
								<Icon name="close" size={16} />
							</button>
						</span>
					{/each}
				</nav>
			{/if}
			{@render children()}
		</div>
	</div>
{/if}

{#if creating && user.can('session:control') && live.loaded}
	<NewSession
		onclose={() => {
			creating = false;
			if (page.url.searchParams.has('baru')) void goto(page.url.pathname, { replace: true });
		}}
	/>
{/if}

<style>
	.workspace { display: grid; grid-template-columns: 304px minmax(0, 1fr); height: 100%; }
	aside { overflow: auto; border-right: 1px solid var(--border); background: var(--glass-2); }
	aside header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4); }
	.group { display: flex; align-items: center; gap: var(--space-2); height: 36px; padding: 0 var(--space-3); font-weight: 500; }
	.group .mono { margin-left: auto; color: var(--text-muted); font-size: 12px; }
	h4 { font: inherit; }
	h4.group { padding-left: var(--space-5); color: var(--text-secondary); }
	.facts { display: flex; align-items: center; flex-wrap: wrap; gap: 0 var(--space-2); }
	.where { color: var(--text-secondary); font-size: 12px; }
	summary { cursor: pointer; }
	.item { display: flex; align-items: center; gap: 10px; min-height: 58px; padding: var(--space-2) var(--space-3); color: var(--text); }
	.item:hover { background: var(--hover); }
	.item[aria-current] { background: var(--brand-subtle); }
	.text { flex: 1; min-width: 0; }
	.name { display: block; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.age { color: var(--text-secondary); font-size: 12px; }
	.empty { padding: var(--space-2) var(--space-4); }
	.main { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
	.tabs { display: flex; flex: none; overflow-x: auto; border-bottom: 1px solid var(--border); background: var(--glass-2); }
	.tab { display: flex; flex: none; align-items: center; height: var(--control-md); border-top: 2px solid transparent; }
	.tab a { display: flex; align-items: center; gap: var(--space-2); max-width: 220px; height: 100%; padding-left: var(--space-3); color: var(--text-secondary); font-weight: 500; white-space: nowrap; }
	.tab button { display: grid; place-items: center; width: 32px; height: 100%; border: 0; background: none; color: var(--text-secondary); cursor: pointer; }
	.active { border-color: var(--brand); background: var(--surface); }
	.active a { color: var(--text); }

	@media (max-width: 800px) {
		.workspace { grid-template-columns: minmax(0, 1fr); }
		.workspace.open aside, .workspace:not(.open) .main { display: none; }
		.main { height: 100%; }
	}
</style>
