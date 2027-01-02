<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import ServerAI from '#lib/ai/ServerAI.svelte';
	import { fileHref } from '#lib/files/path.ts';
	import { api, call } from '#lib/api/client.ts';
	import { serverLook, statusReason } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Enroll from '#lib/inventory/Enroll.svelte';
	import InstallCommand from '#lib/inventory/InstallCommand.svelte';
	import { check, fromServer } from '#lib/inventory/form.ts';
	import ServerFields from '#lib/inventory/ServerFields.svelte';
	import { openTerminal } from '#lib/session/open.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Badge from '#lib/ui/Badge.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';

	const id = $derived(page.params.id!);
	const server = $derived(live.servers.get(id));
	const status = $derived(server && serverLook(server));
	const canWrite = $derived(user.can('server:write'));
	/** A computer signs itself up from the desktop app, so nothing is installed or matched here. */
	const computer = $derived(server?.agent);
	const outdated = $derived(!!server?.agent_version && !!server.latest_agent_version && server.agent_version !== server.latest_agent_version);
	const setup = $derived(
		!computer && (server?.status === 'pending' || server?.status === 'host_key_changed' || server?.status_reason === 'login_rejected')
	);

	const basics = { tmux: 'Sesi tetap hidup walau koneksi putus', git: 'Branch bisa dibaca', sftp: 'File bisa dikirim' };

	const fileNames: Record<string, string> = {
		'/etc/ssh/jentera/authorized_keys': 'Kunci login',
		'/etc/ssh/sshd_config.d/00-jentera.conf': 'Pengaturan SSH',
		'/usr/local/bin/jentera-sudo': 'Program izin sudo',
		'/etc/sudoers.d/jentera': 'Aturan sudo',
		'/etc/jentera/izin.pub': 'Kunci pemeriksa izin'
	};
	/** Every Jentera has its own folder in /etc/jentera, named after its id. */
	const fileName = (path: string) => fileNames[path.replace(/^\/etc\/jentera\/[^/]+\//, '/etc/jentera/')] ?? path;

	const checking = new Action();
	const opening = new Action();
	const saving = new Action();
	let dialog = $state<'edit' | 'delete' | 'disable' | 'reinstall'>();
	let form = $state<ReturnType<typeof fromServer>>();
	let errors = $state<Record<string, string>>({});

	const params = $derived({ path: { id } });
	const tool = (name: string) => server?.readiness?.tools.find((t) => t.name === name)?.path;

	const recheck = () =>
		checking.run(async () => live.put.server((await call(api.POST('/v1/servers/{id}/check', { params }))).data));
	const open = () => opening.run(() => openTerminal({ server_id: id }));

	function edit() {
		if (!server) return;
		form = fromServer(server);
		errors = {};
		saving.error = undefined;
		dialog = 'edit';
	}

	async function save() {
		if (!form) return;
		const { name, host, port, description, projectFolder, heavyLimit } = form;
		errors = check(form, computer);
		if (Object.keys(errors).length) return;
		const saved = await saving.run(async () => {
			const body = {
				name: name.trim(),
				...(!computer && { host: host.trim(), port: Number(port) }),
				description: description.trim(),
				...(projectFolder !== undefined && projectFolder.trim() !== server?.project_folder && { project_folder: projectFolder.trim() }),
				...(heavyLimit !== undefined && Number(heavyLimit) !== server?.heavy_limit && { heavy_limit: Number(heavyLimit) })
			};
			live.put.server((await call(api.PATCH('/v1/servers/{id}', { params, body }))).data);
		});
		if (saved) dialog = undefined;
	}

	async function setEnabled(enabled: boolean) {
		live.put.server((await call(api.PATCH('/v1/servers/{id}', { params, body: { enabled } }))).data);
	}

	async function remove() {
		// Leaving the page changes `id`, and removing the server first would flash "not found".
		const removed = id;
		await call(api.DELETE('/v1/servers/{id}', { params }));
		await goto('/server');
		live.put.removed(removed);
	}
</script>

{#snippet row(ok: boolean, title: string, detail: string, badge?: string)}
	<div class="check">
		<span class={ok ? 'ok' : 'bad'}><Icon name={ok ? 'check_circle' : 'error'} size={20} /></span>
		<div>
			<h3>{title}</h3>
			<p class="caption">{detail}</p>
		</div>
		{#if badge}<Badge tone={ok ? 'success' : 'danger'}>{badge}</Badge>{/if}
	</div>
{/snippet}

<div class="page">
	{#if !server || !status}
		<PageHead title={live.loaded ? 'Server tidak ditemukan' : 'Memuat server'} />
		{#if live.loaded}<div><Button icon="arrow_back" href="/server">Ke daftar server</Button></div>{/if}
	{:else}
		<PageHead title={server.name} subtitle={computer ? `Komputer${server.host ? ` ${server.host}` : ''}` : `${server.username}@${server.host}:${server.port}`}>
			{#snippet actions()}
				<Status tone={status.tone} icon={status.icon}>{status.label}</Status>
				{#if server.status === 'connected'}
					<Button kind="ghost" icon="refresh" busy={checking.busy} onclick={recheck}>Cek ulang</Button>
					{#if user.can('session:control')}
						<Button icon="draft" href={fileHref(server.id)}>File</Button>
						<Button kind="primary" icon="terminal" busy={opening.busy} onclick={open}>Buka terminal</Button>
					{/if}
				{/if}
			{/snippet}
		</PageHead>

		{#if checking.error}<Alert tone="danger" title={checking.error} />{/if}
		{#if opening.error}<Alert tone="danger" title={opening.error} />{/if}
		{#if server.status !== 'connected' && server.status_reason}
			<Alert tone={computer ? 'info' : 'warning'} title={computer ? 'Komputer offline' : 'Belum terhubung'}>{computer ? 'Komputernya mati, sedang tidak login, atau aplikasi Jentera di komputer itu tidak berjalan.' : statusReason[server.status_reason]}</Alert>
		{/if}
		{#if server.sudo === 'held'}
			<Alert tone="danger" title="Izin sudo ditahan">
				{server.sudo_held_reason ?? 'Pemeriksaan keamanan file tidak lolos.'} Pasang ulang Agent untuk memperbaikinya.
			</Alert>
		{/if}

		{#if setup && canWrite}
			<Enroll {server} />
		{/if}

		<div class="facts">
			{#if server.description || canWrite}
				<section class="panel">
					<h2>Deskripsi</h2>
					<p class={['description', { muted: !server.description }]}>
						{server.description || 'Belum diisi. Tulis kegunaan server ini lewat tombol Ubah, supaya AI tahu.'}
					</p>
				</section>
			{/if}
			{#if server.project_folder}
				<section class="panel">
					<h2>Folder project</h2>
					<p class="description"><code>{server.project_folder}</code></p>
					<p class="muted">AI menaruh pekerjaannya di sini, satu folder per project. {computer ? 'Folder ini dipilih di aplikasi Jentera di komputer itu.' : canWrite ? 'Ganti lewat tombol Ubah.' : ''}</p>
				</section>
			{/if}
			{#if server.platform !== 'windows'}
				<section class="panel">
					<h2>Pekerjaan berat</h2>
					<p class="description">{server.heavy_limit ? `Paling banyak ${server.heavy_limit} bersamaan` : 'Tanpa batas'}</p>
					<p class="muted">{server.heavy_limit ? 'Build dan tes penuh dari semua project berbagi batas ini. Sisanya antre.' : 'Build dan tes penuh dari semua project boleh berjalan bersamaan.'} {canWrite ? 'Ganti lewat tombol Ubah.' : ''}</p>
				</section>
			{/if}
		</div>

		{#if server.readiness || computer}
			<div class="columns">
				<ServerAI {server} />
				{#if server.readiness && !computer}
				<section class="panel">
					<h2>Keamanan file</h2>
					<p class="muted">Semua file ini harus milik root dan tidak bisa diubah AI. Dicek setiap kali Jentera terhubung.</p>
					{#each server.readiness.files as file (file.path)}
						{@render row(file.ok, fileName(file.path), `${file.path}, ${file.detail}`, file.ok ? 'Aman' : 'Berubah')}
					{/each}
				</section>
				<section class="panel">
					<h2>Kebutuhan dasar</h2>
					{#each Object.entries(basics) as [name, use] (name)}
						{const path = $derived(tool(name))}
						{@render row(!!path, name, path ? use : 'Tidak ada di server', path ? 'Siap' : 'Belum ada')}
					{/each}
				</section>
				{/if}
				<section class="panel">
					<header>
						<h2>{computer ? 'Aplikasi Jentera' : 'Jentera Agent'}</h2>
						{#if canWrite && !setup && !computer}
							<Button icon="refresh" onclick={() => (dialog = 'reinstall')}>{outdated ? 'Perbarui' : 'Pasang ulang'}</Button>
						{/if}
					</header>
					{@render row(
						!outdated && !!server.agent_version,
						'Versi',
						!server.agent_version
							? 'Tidak diketahui'
							: `${server.agent_version}, ${outdated ? `ada versi baru ${server.latest_agent_version}` : computer ? 'diperbarui dari komputer itu' : 'sudah terbaru'}`
					)}
					{#if !computer || server.platform === 'windows'}
						{@render row(
							server.sudo !== 'held',
							server.platform === 'windows' ? 'Izin Administrator' : 'Izin sudo',
							server.platform === 'windows' ? 'Disetujui di layar komputer, tidak bisa dari HP' : { off: 'Tidak dipasang, AI tidak bisa memakai sudo', active: 'Aktif, setiap command butuh persetujuan', held: 'Ditahan' }[server.sudo]
						)}
					{/if}
				</section>
			</div>
		{/if}

		{#if canWrite}
			<div class="row">
				<Button icon="edit" onclick={edit}>Ubah</Button>
				{#if server.enabled}
					<Button icon="pause" onclick={() => (dialog = 'disable')}>Nonaktifkan</Button>
				{:else}
					<Button icon="play_arrow" busy={saving.busy} onclick={() => saving.run(() => setEnabled(true))}>Aktifkan</Button>
				{/if}
				<Button icon="delete" onclick={() => (dialog = 'delete')}>{computer ? 'Cabut akses' : 'Hapus'}</Button>
			</div>
			{#if saving.error && !dialog}<Alert tone="danger" title={saving.error} />{/if}
		{/if}

		{#if dialog === 'edit' && form}
			<Dialog title="Ubah {server.name}" onclose={() => (dialog = undefined)}>
				<ServerFields bind:form errors={{ ...saving.fields, ...errors }} {computer} />
				{#if saving.error}<Alert tone="danger" title={saving.error} />{/if}
				{#snippet actions()}
					<Button kind="ghost" icon="close" onclick={() => (dialog = undefined)}>Batal</Button>
					<Button kind="primary" icon="check" busy={saving.busy} onclick={save}>Simpan</Button>
				{/snippet}
			</Dialog>
		{:else if dialog === 'disable'}
			<ActionDialog
				title="Nonaktifkan {server.name}?"
				label="Nonaktifkan"
				icon="pause"
				onconfirm={() => setEnabled(false)}
				onclose={() => (dialog = undefined)}
			>
				<p class="muted">
					Jentera memutus koneksi ke server ini. {computer
						? 'Terminal yang terbuka tetap hidup di komputer itu.'
						: tool('tmux')
						? 'Terminal yang memakai tmux tetap hidup di server.'
						: 'Server ini tidak punya tmux, jadi terminal yang terbuka ikut berakhir.'}
				</p>
			</ActionDialog>
		{:else if dialog === 'delete'}
			<ActionDialog
				title={computer ? `Cabut akses ke ${server.name}?` : `Hapus ${server.name}?`}
				label={computer ? 'Cabut akses' : 'Hapus server'}
				icon="delete"
				danger
				onconfirm={remove}
				onclose={() => (dialog = undefined)}
			>
				<p class="muted">
					Riwayat sesi dan izinnya ikut terhapus, auditnya tetap ada. {computer
						? 'Komputer itu langsung terputus dan hilang dari daftar. Untuk menyambung lagi, daftarkan ulang dari aplikasi Jentera di komputer itu.'
						: `User ${server.username} dan kunci login di server tidak ikut dihapus.`}
				</p>
			</ActionDialog>
		{:else if dialog === 'reinstall'}
			<Dialog title="Pasang ulang Jentera Agent" onclose={() => (dialog = undefined)}>
				<InstallCommand {server} />
				{#snippet actions()}
					<Button icon="check" onclick={() => { dialog = undefined; void recheck(); }}>Selesai, cek ulang</Button>
				{/snippet}
			</Dialog>
		{/if}
	{/if}
</div>

<style>
	.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr)); gap: var(--space-5); }
	.facts:not(:has(section)) { display: none; }
	/* Cards of very different heights: text columns pack them without the holes a grid row leaves. */
	.columns { columns: 3 420px; column-gap: var(--space-5); }
	.columns > :global(.panel) { break-inside: avoid; }
	.columns > :global(.panel ~ .panel) { margin-top: var(--space-5); }
	header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-2); }
	section > p { margin-top: var(--space-1); }
	.description { white-space: pre-line; overflow-wrap: anywhere; }
	.check { display: flex; align-items: center; gap: var(--space-4); min-height: 64px; padding: var(--space-2) 0; }
	.check > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.ok { color: var(--success); }
	.bad { color: var(--warning); }
</style>
