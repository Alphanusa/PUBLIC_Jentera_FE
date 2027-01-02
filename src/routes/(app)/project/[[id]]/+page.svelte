<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Project } from '#lib/api/client.ts';
	import Steps from '#lib/ai/Steps.svelte';
	import { now } from '#lib/clock.svelte.ts';
	import { fileHref } from '#lib/files/path.ts';
	import { sessionLook } from '#lib/session/look.ts';
	import { live } from '#lib/live.svelte.ts';
	import { age } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Menu, { type Item } from '#lib/ui/Menu.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Select from '#lib/ui/Select.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';

	/** Chats without a project come as an item without an id. */
	const none = 'tanpa';
	const key = (project: Project) => project.id ?? none;
	const title = (project: Project) => project.name || 'Tanpa project';

	let projects = $state.raw<Project[]>();
	const loading = new Action();
	const load = () => loading.run(async () => { projects = (await call(api.GET('/v1/projects'))).data; });
	if (user.can('session:read')) void load();
	$effect(() => live.watch('project', load));

	const project = $derived(projects?.find((p) => key(p) === page.params.id) ?? (page.params.id ? undefined : projects?.[0]));
	const sessions = $derived(
		[...live.sessions.values()]
			.filter((s) => s.chat && (s.project?.id ?? null) === project?.id)
			.sort((a, b) => b.last_activity_at.localeCompare(a.last_activity_at))
	);
	const lists = $derived([...live.taskLists.values()].filter((l) => (l.project?.id ?? null) === project?.id && l.status !== 'done' && l.status !== 'cancelled'));

	type Chat = Project['chats'][number];
	type Reference = Project['references'][number];
	let dialog = $state<{ kind: 'project' } | { kind: 'chat' | 'move' | 'steps'; chat: Chat } | { kind: 'reference'; old?: Reference } | { kind: 'unreference'; old: Reference }>();
	let name = $state('');
	let url = $state('');
	let target = $state('');
	const onclose = () => (dialog = undefined);

	function chatItems(chat: Chat): Item[] {
		const mayChange = user.can('session:control');
		return [
			{ label: 'Lihat langkah AI', icon: 'history', onclick: () => (dialog = { kind: 'steps', chat }) },
			...(mayChange
				? ([
						{ label: 'Ganti nama', icon: 'edit', onclick: () => { name = chat.label; dialog = { kind: 'chat', chat }; } },
						{ label: 'Pindah project', icon: 'drive_file_move', onclick: () => { target = chat.project?.id ?? ''; dialog = { kind: 'move', chat }; } }
					] as const)
				: [])
		];
	}

	function editReference(old?: Reference) {
		name = old?.name ?? '';
		url = old?.url ?? '';
		dialog = { kind: 'reference', old };
	}
	const referenceItems = (old: Reference): Item[] => [
		{ label: 'Ubah', icon: 'edit', onclick: () => editReference(old) },
		{ label: 'Hapus', icon: 'delete', danger: true, onclick: () => (dialog = { kind: 'unreference', old }) }
	];

	async function changeProject(body: { name?: string; references?: Reference[] }) {
		if (!project?.id) return;
		await call(api.PATCH('/v1/projects/{id}', { params: { path: { id: project.id } }, body }));
		await load();
	}
	/** Puts `next` in the place of `old`. Without `old` it is added, and without `next` removed. */
	function changeReferences(old?: Reference, next?: Reference) {
		const references = project?.references ?? [];
		const at = old ? references.findIndex((r) => r.name === old.name && r.url === old.url) : -1;
		return changeProject({ references: references.toSpliced(at < 0 ? references.length : at, 1, ...(next ? [next] : [])) });
	}
	async function changeChat(chat: Chat, body: { label?: string; project_id?: string | null }) {
		await call(api.PATCH('/v1/chats/{id}', { params: { path: { id: chat.id } }, body }));
		await load();
	}
	/** A chat can only move between projects of the app it belongs to. */
	const targets = (chat: Chat) => [
		{ value: '', label: 'Tanpa project' },
		...(projects ?? []).filter((p) => p.id && p.chats.some((c) => c.connection.id === chat.connection.id)).map((p) => ({ value: p.id!, label: p.name }))
	];
</script>

<div class="page">
	<PageHead title={project ? title(project) : 'Project'} subtitle="Nama project dari aplikasi chat, dikirim AI saat tersambung">
		{#snippet actions()}
			{#if projects?.length}
				<div class="pick"><Select bare label="Project" options={projects.map((p) => ({ value: key(p), label: title(p) }))} bind:value={() => (project ? key(project) : ''), (id) => void goto(`/project/${id}`)} /></div>
			{/if}
			{#if project?.id && user.can('session:control')}
				<Button icon="edit" onclick={() => { name = project.name; dialog = { kind: 'project' }; }}>Ubah nama</Button>
			{/if}
		{/snippet}
	</PageHead>
	{#if !user.can('session:read')}
		<Alert tone="warning" title="Akunmu tidak punya izin melihat project">Izin yang dibutuhkan: session:read.</Alert>
	{:else if loading.error}
		<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
	{:else if projects && !projects.length}
		<div class="panel stack">
			<h2>Belum ada project</h2>
			<p class="muted">Project muncul sendiri saat AI di chat mulai bekerja lewat Jentera.</p>
			{#if user.can('mcp:manage')}<div><Button icon="conversion_path" href="/koneksi">Buka Koneksi</Button></div>{/if}
		</div>
	{:else if projects && !project}
		<Alert tone="warning" title="Project ini tidak ditemukan" />
	{:else if project}
		<div class="columns">
			<div class="stack">
				<section class="panel">
					<h2>Sesi</h2>
					{#each sessions as session (session.id)}
						{const look = $derived(sessionLook(session))}
						<a class="session" href="/sesi/{session.id}">
							<Icon name="terminal" />
							<span class="text">
								<strong>{session.name}{session.purpose ? `: ${session.purpose}` : ''}</strong>
								<span class="facts"><Status tone={look.tone} icon={look.icon}>{look.label}</Status><span class="mono">{session.server.name}</span></span>
							</span>
							<span class="mono">{age(now() - Date.parse(session.last_activity_at))}</span>
						</a>
					{:else}
						<p class="muted">Belum ada sesi.</p>
					{/each}
				</section>
				{#if lists.length}
					<section class="panel">
						<h2>Tugas</h2>
						{#each lists as list (list.id)}
							<a class="session" href="/tugas/{list.tasks[0]?.id ?? ''}">
								<Icon name="checklist" />
								<span class="text"><strong>{list.title}</strong><span class="caption">{list.tasks.filter((t) => t.status === 'done').length} dari {list.tasks.length} selesai</span></span>
							</a>
						{/each}
					</section>
				{/if}
				{#if project.folders.length}
					<section class="panel">
						<h2>Folder kerja</h2>
						<table>
							<thead><tr><th>Server</th><th>Folder</th><th>Branch</th><th>Chat</th></tr></thead>
							<tbody>
								{#each project.folders as folder (folder.server.id + folder.path + folder.chat.id)}
									<tr>
										<td>{folder.server.name}</td>
										<td>{#if user.can('session:control')}<a href={fileHref(folder.server.id, folder.path)}>{folder.path}</a>{:else}{folder.path}{/if}</td>
										<td>{folder.branch ?? 'Tidak diketahui'}</td>
										<td>{folder.chat.name}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</section>
				{/if}
			</div>
			<div class="stack">
				{#if project.id && (project.references.length || user.can('session:control'))}
					<section class="panel">
						<h2>Referensi</h2>
						<p class="muted">Tautan dokumen dan repo. Semua AI di project ini menerimanya saat mulai bekerja.</p>
						{#each project.references as reference}
							<div class="chat">
								<div>
									<a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.name}</a>
									<span class="caption">{reference.url}</span>
								</div>
								{#if user.can('session:control')}<Menu label="referensi {reference.name}" items={referenceItems(reference)} />{/if}
							</div>
						{/each}
						{#if user.can('session:control')}<Button icon="add" onclick={() => editReference()}>Tambah referensi</Button>{/if}
					</section>
				{/if}
				<section class="panel">
					<h2>Chat di project ini</h2>
					<p class="muted">Izin server diatur per aplikasi AI, bukan per chat.</p>
					{#each project.chats as chat (chat.id)}
						<div class="chat">
							<div>
								<strong>{chat.label}</strong>
								<span class="caption">{chat.connection.name}, {chat.active_sessions} sesi berjalan</span>
							</div>
							<Menu label="chat {chat.label}" items={chatItems(chat)} />
						</div>
					{/each}
					{#if user.can('mcp:manage')}<Button icon="conversion_path" href="/koneksi">Buka Koneksi</Button>{/if}
				</section>
			</div>
		</div>
	{:else}
		<p class="muted" role="status">Memuat project</p>
	{/if}
</div>

{#if dialog?.kind === 'project' && project}
	<ActionDialog title="Ubah nama project" label="Simpan" icon="check" disabled={!name.trim()} onconfirm={() => changeProject({ name: name.trim() })} {onclose}>
		<Field label="Nama" hint="Dari chat: {project.original_name}. Nama tidak memengaruhi izin." maxlength={100} bind:value={name} />
	</ActionDialog>
{:else if dialog?.kind === 'reference'}
	{const old = $derived(dialog.old)}
	<ActionDialog title={old ? 'Ubah referensi' : 'Tambah referensi'} label="Simpan" icon="check" disabled={!name.trim() || !url.trim()} onconfirm={() => changeReferences(old, { name: name.trim(), url: url.trim() })} {onclose}>
		<Field label="Nama" hint="Isinya apa, supaya AI tahu kapan membukanya. Contoh: Spesifikasi API" maxlength={100} bind:value={name} />
		<Field label="Tautan" type="url" hint="AI membukanya dengan akses yang sudah ia punya. Jangan isi tautan yang memuat password atau token." placeholder="https://" maxlength={500} bind:value={url} />
	</ActionDialog>
{:else if dialog?.kind === 'unreference'}
	{const old = $derived(dialog.old)}
	<ActionDialog title="Hapus referensi" label="Hapus" icon="delete" danger onconfirm={() => changeReferences(old)} {onclose}>
		<p>AI yang mulai setelah ini tidak lagi menerima {old.name}. Isi tautannya tidak ikut terhapus.</p>
	</ActionDialog>
{:else if dialog?.kind === 'chat'}
	{const chat = $derived(dialog.chat)}
	<ActionDialog title="Ganti nama chat" label="Simpan" icon="check" disabled={!name.trim()} onconfirm={() => changeChat(chat, { label: name.trim() })} {onclose}>
		<Field label="Nama" maxlength={200} bind:value={name} />
	</ActionDialog>
{:else if dialog?.kind === 'move'}
	{const chat = $derived(dialog.chat)}
	<ActionDialog title="Pindahkan {chat.label}" label="Pindahkan" icon="drive_file_move" onconfirm={() => changeChat(chat, { project_id: target || null })} {onclose}>
		<Select label="Ke project" options={targets(chat)} bind:value={target} />
	</ActionDialog>
{:else if dialog?.kind === 'steps'}
	{const chat = $derived(dialog.chat)}
	<Dialog title="Langkah AI di {chat.label}" {onclose}>
		<Steps query={{ chat_id: chat.id }} />
		{#snippet actions()}<Button icon="close" onclick={onclose}>Tutup</Button>{/snippet}
	</Dialog>
{/if}

<style>
	.facts { display: flex; align-items: center; flex-wrap: wrap; gap: 0 var(--space-2); }
	.pick { width: 240px; }
	.columns { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); gap: var(--space-5); align-items: start; }
	.session { display: flex; align-items: center; gap: var(--space-3); min-height: 58px; color: var(--text); }
	.text { flex: 1; min-width: 0; }
	.text strong { display: block; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
	.session .mono { color: var(--text-secondary); font-size: 12px; }
	table { width: 100%; border-collapse: collapse; }
	th { padding: var(--space-2) var(--space-3) 0 0; text-align: left; font: 400 12px/1.4 var(--font-sans); color: var(--text-muted); }
	td { padding: var(--space-2) var(--space-3) var(--space-2) 0; font: 400 13px/1.6 var(--font-mono); overflow-wrap: anywhere; }
	.chat { display: flex; align-items: center; justify-content: space-between; min-height: 58px; }
	.chat div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.chat strong, .chat .caption { display: block; font-weight: 500; }
	@media (max-width: 1100px) { .columns { grid-template-columns: minmax(0, 1fr); } }
</style>
