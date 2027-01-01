<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type SkillDetail, type SkillWorker } from '#lib/api/client.ts';
	import { outside } from '#lib/files/editing.svelte.ts';
	import Outside from '#lib/files/Outside.svelte';
	import { skillWorker } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { when } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Status from '#lib/ui/Status.svelte';
	import TextArea from '#lib/ui/TextArea.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import DiffView from './DiffView.svelte';
	import { changesOf, contentOf, entriesOf, guide, importSkill, originOf, pathProblem, readEntry, type Entry } from './skill';

	/** Without `id` it makes a new skill. The parent recreates this component when that changes. */
	let { id }: { id?: string } = $props();

	let skill = $state.raw<SkillDetail>();
	let gone = $state(false);
	/** Somebody changed the skill while this user works on it, or is about to approve something else than is shown. */
	let newer = $state.raw<SkillDetail>();
	let name = $state('');
	let about = $state('');
	let needs = $state('');
	let worker = $state<string>('chosen');
	let leader = $state(false);
	let files = $state<Entry[]>([{ path: guide, text: '' }]);
	let selected = $state(guide);
	let editing = $state(false);
	let dialog = $state<'add' | 'delete' | 'reject'>();
	let path = $state('');
	let leaving = $state<string>();
	let clean = $state('');
	const loading = new Action();
	const saving = new Action();
	const picking = new Action();
	const opening = new Action();

	const params = $derived({ path: { id: id ?? '' } });
	const proposal = $derived(skill?.proposal);
	const draft = () => JSON.stringify([name, about, needs, worker, leader, files]);
	const dirty = $derived(draft() !== clean);
	const before = $derived(skill?.active ? entriesOf(skill.content) : []);
	const changes = $derived(proposal ? changesOf(before, files) : []);
	const change = $derived(changes.find((one) => one.path === selected));
	const file = $derived(files.find((one) => one.path === selected));
	const scripts = $derived(new Set([...(skill?.content.files ?? []), ...(skill?.proposed?.files ?? [])].filter((one) => one.script).map((one) => one.path)));
	const kinds = { added: 'baru', changed: 'berubah', removed: 'dihapus' };
	const nameProblem = $derived(name && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(name) ? 'Hanya huruf kecil, angka, dan tanda hubung' : undefined);
	const ready = $derived(!!name && !nameProblem && !!about.trim() && !!files[0].text?.trim());

	function show(data: SkillDetail) {
		skill = data;
		newer = undefined;
		const from = data.proposal ?? data;
		({ name } = data);
		({ about, needs, worker } = from);
		leader = data.leader;
		files = entriesOf(data.proposed ?? data.content);
		if (!files.some((one) => one.path === selected)) selected = guide;
		editing = false;
		clean = draft();
	}
	const load = () =>
		loading.run(async () => {
			if (!id) return;
			try {
				show((await call(api.GET('/v1/skills/{id}', { params }))).data);
			} catch (error) {
				if (!(error instanceof ApiError) || error.status !== 404) throw error;
				gone = true;
			}
		});
	// The fields of a new skill start out empty, which is no change.
	(() => (clean = draft()))();
	void load();
	$effect(() =>
		live.watch('skill', async () => {
			if (!skill || saving.busy || dialog === 'delete') return;
			const data = await call(api.GET('/v1/skills/{id}', { params })).then((r) => r.data, () => undefined);
			if (!data || saving.busy || JSON.stringify(data) === JSON.stringify(skill)) return;
			// What the user is reading to approve never changes under their hands.
			if (dirty || proposal) newer = data;
			else show(data);
		})
	);

	const save = () =>
		saving.run(async () => {
			const body = { name, about: about.trim(), needs: needs.trim(), worker: worker as SkillWorker, leader, content: contentOf($state.snapshot(files)) };
			const { data } = id ? await call(api.PUT('/v1/skills/{id}', { params, body })) : await call(api.POST('/v1/skills', { body }));
			live.put.skill(data);
			show(data);
			if (!id) await goto(`/skill/${data.id}`, { replaceState: true });
		});
	const enable = (enabled: boolean) =>
		saving.run(async () => {
			const { data } = await call(api.PUT('/v1/skills/{id}/enabled', { params, body: { enabled } }));
			live.put.skill(data);
			if (skill) skill = { ...skill, enabled: data.enabled, updated_at: data.updated_at };
		});
	async function leave() {
		clean = draft();
		await goto('/skill');
	}
	async function remove() {
		await call(api.DELETE('/v1/skills/{id}', { params }));
		live.put.removedSkill(id ?? '');
		await leave();
	}
	async function reject() {
		await call(api.DELETE('/v1/skills/{id}/proposal', { params }));
		if (!skill?.active) {
			live.put.removedSkill(id ?? '');
			return leave();
		}
		await load();
		if (skill) live.put.skill(skill);
	}

	/** Fills the form from a folder. An existing skill keeps its name and who gets it. */
	const pick = (picked: FileList | null) =>
		picking.run(async () => {
			if (!picked?.length) return;
			const found = await importSkill([...picked]);
			if (!id) name = found.name;
			about = found.about || about;
			needs = found.needs || needs;
			files = found.files;
			selected = guide;
		});
	const upload = (picked: FileList | null) =>
		picking.run(async () => {
			for (const one of picked ?? []) {
				const entry = await readEntry(one, one.name);
				const at = files.findIndex((old) => old.path === entry.path);
				if (at >= 0) files[at] = entry;
				else files.push(entry);
				selected = entry.path;
			}
			dialog = undefined;
		});
	async function addFile() {
		files.push({ path: path.trim(), text: '' });
		selected = path.trim();
		editing = true;
		path = '';
	}
	function removeFile() {
		files = files.filter((one) => one.path !== selected);
		selected = guide;
	}

	beforeNavigate((navigation) => {
		if (!dirty || leaving || saving.busy) return;
		navigation.cancel();
		if (navigation.type !== 'leave' && navigation.to) leaving = navigation.to.url.pathname + navigation.to.url.search;
	});
	function keys(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key === 's') {
			event.preventDefault();
			if (dirty && ready && !proposal) void save();
		}
	}
</script>

<svelte:window onkeydown={keys} />

{#snippet fields()}
	<section class="panel stack">
		<Field label="Nama" placeholder="ponytail" maxlength={64} autocomplete="off" autocapitalize="off" error={nameProblem} bind:value={name} />
		<TextArea
			label="Kegunaan"
			hint={proposal && skill?.active && skill.about !== about ? `Sebelumnya: ${skill.about}` : 'Satu kalimat: untuk pekerjaan apa. AI memilih skill dari kalimat ini, dan hanya melihat 300 karakter pertamanya.'}
			rows={2}
			maxlength={1024}
			bind:value={about}
		/>
		<Field
			label="Yang harus ada di server"
			hint={proposal && skill?.active && skill.needs !== needs ? `Sebelumnya: ${skill.needs || 'kosong'}` : 'Opsional, misalnya Python 3 atau khusus Linux. AI membacanya sebelum memilih skill ini. Jentera tidak memasangnya.'}
			maxlength={500}
			bind:value={needs}
		/>
		<fieldset>
			<legend>Untuk worker</legend>
			{#each Object.entries(skillWorker) as [value, { label, detail }] (value)}
				<Choice name="worker" {value} {label} {detail} bind:group={worker} />
			{/each}
			{#if proposal && skill?.active && skill.worker !== worker}<p class="caption">Sebelumnya: {skillWorker[skill.worker].label}</p>{/if}
		</fieldset>
		<div>
			<Toggle label="Leader juga memakainya" bind:checked={leader} />
			<p class="caption">Biasanya tidak perlu. Leader tidak menulis kode, dan setiap skill menambah isi konteksnya.</p>
		</div>
	</section>
{/snippet}

{#snippet contents()}
	{#if id && outside.available}<Outside />{/if}
	<section class="panel files" aria-label="File di skill ini">
		<nav aria-label="Daftar file">
			{#each [...files, ...changes.filter((one) => one.kind === 'removed')] as one (one.path)}
				{const kind = $derived(changes.find((other) => other.path === one.path)?.kind)}
				<button type="button" aria-current={one.path === selected} onclick={() => ((selected = one.path), (editing = false))}>
					<Icon name={scripts.has(one.path) ? 'code' : 'description'} size={16} /><span>{one.path}</span>
					{#if kind}<small>{kinds[kind]}</small>{/if}
				</button>
			{/each}
			<Button kind="ghost" icon="add" onclick={() => (dialog = 'add')}>Tambah file</Button>
		</nav>
		<div class="content">
			<header>
				<h3 class="mono">{selected}</h3>
				{#if scripts.has(selected)}<Status tone="warning" icon="code">Script</Status>{/if}
				{#if change && file?.text !== undefined}
					<Button kind="ghost" icon={editing ? 'visibility' : 'edit'} onclick={() => (editing = !editing)}>{editing ? 'Lihat perubahan' : 'Edit'}</Button>
				{/if}
				{#if outside.available && skill?.active && !proposal && file?.text !== undefined}
					<Button icon="open_in_new" disabled={dirty} title={dirty ? 'Simpan dulu perubahanmu di sini' : undefined} busy={opening.busy} onclick={() => opening.run(() => outside.open(`skill:${id}`, selected))}>
						Buka di {outside.editor}
					</Button>
				{/if}
				{#if file && selected !== guide}<ToolButton icon="delete" label="Hapus {selected} dari skill" onclick={removeFile} />{/if}
			</header>
			{#if opening.error}<Alert tone="danger" title={opening.error} />{/if}
			{#if change && !editing}
				<DiffView {change} />
			{:else if file?.text !== undefined}
				<textarea
					aria-label="Isi {selected}"
					spellcheck="false"
					autocapitalize="off"
					autocomplete="off"
					wrap={selected.endsWith('.md') ? 'soft' : 'off'}
					placeholder={selected === guide ? 'Tulis panduannya di sini. Semakin pendek, semakin hemat konteks.' : undefined}
					bind:value={file.text}
				></textarea>
			{:else}
				<p class="muted">File ini bukan teks, jadi tidak bisa dibuka di sini. Isinya tetap ikut ke server.</p>
			{/if}
		</div>
	</section>
{/snippet}

<PageHead title={skill?.name ?? (id ? 'Skill' : 'Skill baru')} subtitle={skill ? `Diubah ${when(skill.updated_at)}` : undefined}>
	{#snippet actions()}
		<Button kind="ghost" icon="arrow_back" href="/skill">Skill</Button>
		{#if skill?.active}
			<Toggle label={skill.enabled ? 'Aktif' : 'Nonaktif'} disabled={saving.busy} bind:checked={() => !!skill?.enabled, (on) => void enable(on)} />
			<Button icon="delete" onclick={() => (dialog = 'delete')}>Hapus</Button>
		{/if}
		{#if skill ? !proposal : !id}
			<Button kind="primary" icon="save" disabled={!dirty || !ready} busy={saving.busy} onclick={save}>Simpan</Button>
		{/if}
	{/snippet}
</PageHead>

{#if gone}
	<Alert tone="warning" title="Skill ini tidak ditemukan">Mungkin sudah dihapus, atau usulannya sudah ditolak.</Alert>
{:else if loading.error}
	<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
{:else if skill || !id}
	{#if newer}
		<Alert tone="warning" title={newer.proposal ? 'AI baru saja mengubah usulannya' : 'Skill ini baru saja berubah'}>
			Yang tampil di sini isi yang lama. <Button kind="ghost" icon="refresh" onclick={() => newer && show(newer)}>Muat yang baru</Button>
		</Alert>
	{/if}
	{#if proposal}
		<section class="panel stack proposal" aria-label="Usulan dari AI">
			<div>
				<h2>{proposal.agent ? 'Worker' : 'AI'} {skill?.active ? 'mau mengubah skill ini' : 'mengusulkan skill baru'}</h2>
				<p class="caption">{originOf(proposal)}</p>
			</div>
			{#if proposal.reason}<p><span class="muted">Alasan menurut AI:</span> {proposal.reason}</p>{/if}
			<p>
				{changes.length ? `File yang ${skill?.active ? 'berubah' : 'dibuat'}: ` : 'Tidak ada file yang berubah.'}
				{#each changes as one, i (one.path)}{i ? ', ' : ''}<button type="button" class="link mono" onclick={() => ((selected = one.path), (editing = false))}>{one.path}</button> ({kinds[one.kind]}){/each}
			</p>
			{#if proposal.scripts}
				<Alert tone="warning" title="Skill ini berisi script">Baca dulu isinya. Setelah disetujui, worker bisa menjalankannya di servermu sebagai user biasa.</Alert>
			{/if}
			<div class="row end">
				{#if proposal.agent}<Button kind="ghost" icon="terminal" href="/sesi/{proposal.agent.session.id}">Lihat sesi worker</Button>{/if}
				<Button icon="close" disabled={saving.busy} onclick={() => (dialog = 'reject')}>Tolak</Button>
				<Button kind="primary" icon="check" disabled={!ready} busy={saving.busy} onclick={save}>{dirty ? 'Setujui dengan perubahanku' : 'Setujui'}</Button>
			</div>
		</section>
	{:else if !id}
		<section class="panel stack">
			<div>
				<h2>Sudah punya foldernya?</h2>
				<p class="muted">Pilih folder yang berisi SKILL.md. Script dan file lain di dalamnya ikut, dan isiannya terisi sendiri. Kamu masih bisa mengubahnya sebelum disimpan.</p>
			</div>
			<div class="row">
				<label class="pick"><Icon name="folder_open" />Pilih folder<input type="file" webkitdirectory multiple onchange={(event) => { void pick(event.currentTarget.files); event.currentTarget.value = ''; }} /></label>
				<label class="pick"><Icon name="draft" />Pilih SKILL.md saja<input type="file" accept=".md" onchange={(event) => { void pick(event.currentTarget.files); event.currentTarget.value = ''; }} /></label>
			</div>
		</section>
	{/if}
	{#if picking.error}<Alert tone="danger" title={picking.error} />{/if}
	{#if saving.error}<Alert tone="danger" title={saving.error}>Perubahanmu masih ada di sini.</Alert>{/if}

	<!-- Who decides about a proposal wants to see what changes first. -->
	{#if proposal}{@render contents()}{@render fields()}{:else}{@render fields()}{@render contents()}{/if}
{/if}

{#if dialog === 'add'}
	<ActionDialog title="Tambah file" label="Buat file kosong" icon="add" disabled={!!pathProblem(path.trim(), files)} onconfirm={addFile} onclose={() => (dialog = undefined)}>
		<Field label="Path di dalam folder skill" placeholder="scripts/periksa.sh" autocomplete="off" autocapitalize="off" maxlength={200} error={path ? pathProblem(path.trim(), files) : undefined} bind:value={path} />
		<label class="pick"><Icon name="upload" />Atau ambil dari komputer ini<input type="file" multiple onchange={(event) => void upload(event.currentTarget.files)} /></label>
	</ActionDialog>
{:else if dialog === 'delete'}
	<ActionDialog title="Hapus {skill?.name}?" label="Hapus" icon="delete" danger onconfirm={remove} onclose={() => (dialog = undefined)}>
		<p class="muted">Skill dan semua filenya hilang dari Jentera. Kalau hanya ingin berhenti memakainya, nonaktifkan saja.</p>
	</ActionDialog>
{:else if dialog === 'reject'}
	<ActionDialog title="Tolak usulan ini?" label="Tolak" icon="close" danger onconfirm={reject} onclose={() => (dialog = undefined)}>
		<p class="muted">{skill?.active ? 'Skill tetap seperti sebelumnya, dan usulannya dihapus.' : 'Skill yang diusulkan ini dihapus.'}</p>
	</ActionDialog>
{/if}
{#if leaving}
	{const target = $derived(leaving)}
	<ActionDialog title="Buang perubahan?" label="Buang" icon="delete" danger onconfirm={() => goto(target)} onclose={() => (leaving = undefined)}>
		<p class="muted">Perubahan di skill ini belum disimpan.</p>
	</ActionDialog>
{/if}

<style>
	.proposal { border-color: var(--warning); }
	.link { padding: 0; border: 0; background: none; color: var(--brand); text-decoration: underline; cursor: pointer; overflow-wrap: anywhere; }
	fieldset { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-3); min-width: 0; margin: 0; padding: 0; border: 0; }
	legend { margin-bottom: 6px; padding: 0; font: 600 12px/1.4 var(--font-sans); }
	fieldset p { grid-column: 1 / -1; }
	.pick { position: relative; display: inline-flex; align-items: center; gap: 10px; min-height: var(--control-md); padding: 0 var(--space-4); border: 1px solid var(--border); font-weight: 500; cursor: pointer; }
	.pick:hover { background: var(--hover); }
	.pick:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
	.pick input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
	.files { display: flex; flex-wrap: wrap; gap: var(--space-4); padding: var(--space-3); }
	nav { display: flex; flex: 1 1 200px; flex-direction: column; align-items: stretch; min-width: 0; max-height: 70vh; overflow: auto; }
	nav > button { display: flex; align-items: center; gap: var(--space-2); min-height: 36px; padding: var(--space-1) var(--space-2); border: 0; background: none; color: var(--text); text-align: left; cursor: pointer; }
	nav > button:hover { background: var(--hover); }
	nav > button[aria-current='true'] { background: var(--brand-subtle); color: var(--brand); }
	nav span { flex: 1; min-width: 0; overflow-wrap: anywhere; font: 400 13px/1.4 var(--font-mono); }
	small { color: var(--warning); }
	.content { display: flex; flex: 4 1 480px; flex-direction: column; gap: var(--space-3); min-width: 0; }
	header { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); min-height: var(--control-md); }
	header h3 { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	textarea { flex: 1; min-height: 320px; width: 100%; padding: var(--space-3); border: 1px solid var(--border); background: var(--bg); font: 400 13px/1.6 var(--font-mono); font-variant-ligatures: none; tab-size: 4; resize: vertical; }
</style>
