<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type MCP, type MCPChange, type MCPRule } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import { mcpRules, mcpStatus } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import McpDialog from '#lib/mcp/McpDialog.svelte';
	import { when } from '#lib/text.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Badge from '#lib/ui/Badge.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Select from '#lib/ui/Select.svelte';
	import Status from '#lib/ui/Status.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import { user } from '#lib/user.svelte.ts';

	const id = $derived(page.params.id ?? '');
	const params = $derived({ path: { id } });
	const allowed = $derived(user.can('mcp:manage'));
	let mcp = $state.raw<MCP>();
	let gone = $state(false);
	let dialog = $state<'edit' | 'delete'>();
	let limit = $state('');
	const loading = new Action();
	const saving = new Action();
	const checking = new Action();
	const entering = new Action();
	const mine = $derived(mcp?.owner.id === user.me?.id);
	const rules = Object.entries(mcpRules).map(([value, label]) => ({ value, label }));

	function show(data: MCP) {
		mcp = data;
		limit = String(data.call_limit ?? '');
	}
	const load = () =>
		loading.run(async () => {
			try {
				show((await call(api.GET('/v1/mcps/{id}', { params }))).data);
			} catch (error) {
				if (!(error instanceof ApiError) || error.status !== 404) throw error;
				gone = true;
			}
		});
	$effect(() => {
		if (id && allowed) void load();
	});
	$effect(() => live.watch('mcp', () => void (saving.busy || load())));

	async function save(body: MCPChange) {
		const saved = await saving.run(async () => show((await call(api.PATCH('/v1/mcps/{id}', { params, body }))).data));
		// The screen must not show a rule that is not in force, and only new objects put it back.
		if (!saved && mcp) mcp = structuredClone(mcp);
	}
	const check = () => checking.run(async () => show((await call(api.POST('/v1/mcps/{id}/check', { params }))).data));
	const login = () =>
		entering.run(async () => {
			const { url } = (await call(api.POST('/v1/mcps/{id}/login', { params }))).data;
			if (!url) return void (await load()); // It needs no login after all.
			// The address comes from somebody else's server, so only a web page may be opened.
			if (!/^https?:\/\//.test(url)) throw new ApiError(0, 'bad_url', 'Alamat login dari MCP ini tidak aman, jadi tidak dibuka.');
			connection.leave(url);
		});
	const limitProblem = $derived(limit.trim() && !/^[1-9]\d{0,5}$/.test(limit.trim()) ? 'Isi angka 1 sampai 999999, atau kosongkan' : undefined);
	const remove = async () => {
		await call(api.DELETE('/v1/mcps/{id}', { params }));
		await goto('/koneksi');
	};
</script>

<div class="page">
	<PageHead title={mcp?.name ?? 'MCP'} subtitle={mcp?.url}>
		{#snippet actions()}
			<Button kind="ghost" icon="arrow_back" href="/koneksi">Koneksi MCP</Button>
			{#if mcp}
				{#if mine}<Button icon="edit" onclick={() => (dialog = 'edit')}>Ubah</Button>{/if}
				<Button icon="delete" onclick={() => (dialog = 'delete')}>Hapus</Button>
			{/if}
		{/snippet}
	</PageHead>
	{#if !allowed}
		<Alert tone="warning" title="Akunmu tidak punya izin mengatur MCP">Izin yang dibutuhkan: mcp:manage.</Alert>
	{:else if gone}
		<Alert tone="warning" title="MCP ini tidak ditemukan">Mungkin sudah dihapus.</Alert>
	{:else if loading.error}
		<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
	{:else if mcp}
		{const look = $derived(mcpStatus[mcp.status])}
		<section class="panel stack">
			<div class="status">
				<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
				<span class="caption">{mcp.checked_at ? `Dicek ${when(mcp.checked_at)}` : 'Belum pernah dicek'}</span>
				<div class="row">
					{#if mine && (mcp.auth === 'oauth' || mcp.status === 'login_needed')}
						<Button kind={mcp.status === 'login_needed' ? 'primary' : 'secondary'} icon="login" busy={entering.busy} onclick={login}>{mcp.status === 'login_needed' ? 'Login' : 'Login ulang'}</Button>
					{/if}
					<Button icon="refresh" busy={checking.busy} onclick={check}>Cek lagi</Button>
				</div>
			</div>
			{#if mcp.problem}<Alert tone="warning" title={mcp.problem} />{/if}
			{#if entering.error}<Alert tone="danger" title={entering.error} />{/if}
			{#if checking.error}<Alert tone="danger" title={checking.error} />{/if}
			{#if !mine}<Alert tone="info" title="MCP ini milik {mcp.owner.name}">Hanya {mcp.owner.name} yang bisa memakai dan mengubahnya.</Alert>{/if}
			{#if mcp.note}<p><span class="muted">Catatan untuk AI:</span> {mcp.note}</p>{/if}
			<p class="caption">Koneksi AI memakai MCP ini setelah kamu memilihnya di <a href="/koneksi">Ubah izin</a>. Semua panggilannya tercatat di <a href="/audit?lihat=semua&mcp={mcp.id}">Audit</a>.</p>
		</section>

		<section class="panel stack">
			<h2>Kapan bertanya dulu</h2>
			<fieldset disabled={!mine || saving.busy}>
				<Select
					label="Tool yang mengubah sesuatu"
					hint="Berlaku untuk tool yang tidak menyatakan bahwa ia hanya membaca, kecuali yang kamu atur sendiri di bawah."
					options={rules}
					bind:value={() => mcp?.changing ?? 'ask', (value) => void save({ changing: value as MCPRule })}
				/>
				{#if mcp.restore_points !== null}
					<div>
						<Toggle label="Simpan titik balik sebelum perubahan pertama" bind:checked={() => !!mcp?.restore_points, (on) => void save({ restore_points: on })} />
						<p class="caption">Versi file tersimpan di riwayat Penpot. Kalau gagal disimpan, perubahannya ditahan.</p>
					</div>
				{/if}
				<div class="limit">
					<Field label="Jeda setelah sekian panggilan" hint="Opsional, untuk satu tujuan. AI lalu dijeda sampai kamu menjawab." error={limitProblem} inputmode="numeric" placeholder="Tanpa batas" bind:value={limit} />
					<Button icon="check" disabled={!!limitProblem || limit.trim() === String(mcp.call_limit ?? '')} onclick={() => save({ call_limit: limit.trim() ? Number(limit) : null })}>Simpan batas</Button>
				</div>
				<p class="caption">Tanpa batas pun Jentera menjeda AI yang mengulang panggilan yang sama atau gagal terus.</p>
			</fieldset>
			{#if saving.error}<Alert tone="danger" title={saving.error} />{/if}
		</section>

		<section class="panel">
			<h2>{mcp.tools.length} tool</h2>
			{#each mcp.tools as tool (tool.name)}
				{const common = $derived(mcpRules[tool.read_only ? 'allow' : (mcp?.changing ?? 'ask')])}
				<article aria-label={tool.name}>
					<div class="what">
						<h3>{tool.title || tool.name}</h3>
						{#if tool.title && tool.title !== tool.name}<p class="caption mono">{tool.name}</p>{/if}
						{#if tool.description}<p class="caption about">{tool.description}</p>{/if}
					</div>
					{#if tool.destructive}<Badge tone="danger">Bisa menghapus</Badge>
					{:else if tool.read_only}<Badge tone="neutral">Hanya membaca</Badge>{/if}
					<fieldset disabled={!mine || saving.busy}>
						<Select
							bare
							label="Aturan {tool.name}"
							options={[{ value: '', label: `Bawaan: ${common}` }, ...rules]}
							bind:value={() => (tool.chosen ? tool.rule : ''), (value) => void save({ rules: { [tool.name]: value as MCPRule | '' } })}
						/>
					</fieldset>
				</article>
			{:else}
				<p class="muted">Daftar tool muncul setelah MCP ini bisa dihubungi.</p>
			{/each}
		</section>
	{:else}
		<p class="muted" role="status">Memuat MCP</p>
	{/if}
</div>

{#if mcp && dialog === 'edit'}<McpDialog {mcp} onclose={() => (dialog = undefined)} onsaved={show} />{/if}
{#if mcp && dialog === 'delete'}
	<ActionDialog title="Hapus {mcp.name}?" label="Hapus" icon="delete" danger onconfirm={remove} onclose={() => (dialog = undefined)}>
		<p class="muted">Kunci dan loginnya ikut dihapus dari Jentera, dan AI langsung tidak bisa memakainya. Data di {mcp.name} sendiri tidak berubah.</p>
	</ActionDialog>
{/if}

<style>
	.status { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-4); }
	.status .row { margin-left: auto; }
	fieldset { display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; padding: 0; border: 0; }
	.limit { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); }
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2) var(--space-4); padding: var(--space-3) 0; border-top: 1px solid var(--border); }
	article:first-of-type { border: 0; }
	.what { flex: 1 1 320px; min-width: 0; overflow-wrap: anywhere; }
	.about { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
	article fieldset { flex: 0 1 220px; }
</style>
