<script lang="ts">
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type Enrollment } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import { live } from '#lib/live.svelte.ts';
	import Enroll from '#lib/inventory/Enroll.svelte';
	import { blank, check } from '#lib/inventory/form.ts';
	import ServerFields from '#lib/inventory/ServerFields.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import CopyCommand from '#lib/ui/CopyCommand.svelte';
	import Field from '#lib/ui/Field.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	let form = $state({ ...blank });
	let errors = $state<Record<string, string>>({});
	let id = $state<string>();
	let enrollment = $state.raw<Enrollment>();
	let kind = $state<'server' | 'computer'>('server');
	/** Where the apps are, when whoever runs this Jentera filled that in. */
	let apps = $state<string>();
	void call(api.GET('/v1/info')).then(({ data }) => (apps = /^https?:\/\//.test(data.apps_url) ? data.apps_url : undefined), () => {});
	const action = new Action();
	const opening = new Action();
	const openComputer = () =>
		opening.run(async () => {
			const answer = await fetch(connection.computer!, { method: 'POST' }).catch(() => undefined);
			if (!answer?.ok) throw new ApiError(answer?.status ?? 0, 'computer', 'Halaman itu tidak bisa dibuka dari sini. Klik Komputer ini di kanan atas.');
		});
	const server = $derived(id ? live.servers.get(id) : undefined);
	const shown = $derived({ ...action.fields, ...errors });

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		errors = check(form);
		if (Object.keys(errors).length) return;
		await action.run(async () => {
			const { data } = await call(
				api.POST('/v1/servers', {
					body: {
						name: form.name.trim(),
						host: form.host.trim(),
						port: Number(form.port),
						username: form.username,
						description: form.description.trim()
					}
				})
			);
			live.put.server(data.server);
			enrollment = data.enrollment ?? undefined;
			id = data.server.id;
		});
	}
</script>

<div class="page">
	<PageHead title="Tambah server" subtitle={kind === 'computer' ? 'Komputer dihubungkan lewat aplikasi Jentera, tanpa SSH dan tanpa membuka port.' : 'Kamu yang memasang Jentera Agent. Jentera tidak pernah masuk sebagai root.'} />
	{#if !user.can('server:write')}
		<Alert tone="warning" title="Akunmu tidak punya izin menambah server">Izin yang dibutuhkan: server:write.</Alert>
	{:else}
		{#if !id && !user.local}
			<div class="kinds">
				<Choice name="jenis" value="server" icon="dns" label="Server Linux" detail="Jentera masuk lewat SSH" bind:group={kind} />
				<Choice name="jenis" value="computer" icon="computer" label="Komputer" detail="Dihubungkan lewat aplikasi Jentera" bind:group={kind} />
			</div>
		{/if}
		{#if kind === 'computer'}
			{#if connection.computer}
				<section class="panel stack">
					<h2>Komputer yang sedang kamu pakai</h2>
					<p class="muted">Jentera sudah terpasang di sini. Buka Komputer ini, lalu nyalakan Izinkan untuk workspace ini.</p>
					{#if opening.error}<Alert tone="danger" title={opening.error} />{/if}
					<div><Button kind="primary" icon="computer" busy={opening.busy} onclick={openComputer}>Buka Komputer ini</Button></div>
				</section>
			{/if}
			<section class="panel stack">
				<h2>{connection.computer ? 'Komputer lain' : 'Hubungkan komputer'}</h2>
				<div class="stack step">
					<h3>1. Pasang Jentera di komputer itu</h3>
					{#if apps}<div><Button icon="download" href={apps} external>Unduh Jentera</Button></div>
					{:else if user.can('settings:manage')}<p class="muted">Salin file pemasang Jentera ke komputer itu. Supaya tombol unduhnya muncul di sini, isi <code>APPS_URL</code> di backend Jentera dengan alamat halaman unduhan.</p>
					{:else}<p class="muted">Minta file pemasangnya ke admin Jentera.</p>{/if}
					<p class="muted">Pemasangannya butuh hak administrator.</p>
				</div>
				<div class="stack step">
					<h3>2. Tambah workspace di aplikasinya</h3>
					<p class="muted">Klik nama workspace di kiri bawah aplikasi, lalu pilih Tambah workspace. Isi alamat ini, lalu login dengan akunmu.</p>
					<CopyCommand label="Salin alamat Jentera" value={connection.url('/').replace(/\/$/, '')} />
				</div>
				<div class="stack step">
					<h3>3. Izinkan di Komputer ini</h3>
					<p class="muted">Klik Komputer ini di kanan atas aplikasi, lalu nyalakan Izinkan untuk workspace tadi. Komputernya lalu muncul di daftar server.</p>
				</div>
				<Alert tone="warning" title="AI memakai akunmu di komputer itu">AI bisa membaca dan mengubah semua file di akun itu, termasuk data browser, chat, dan login tersimpan.</Alert>
			</section>
		{:else}
		<form class="panel stack" onsubmit={submit} novalidate>
			<h2>1. Isi alamat server</h2>
			<ServerFields bind:form errors={shown} disabled={!!id} />
			<details open={!!shown.username || undefined}>
				<summary>Lanjutan</summary>
				<div class="username">
					<Field
						label="Username di server"
						hint="Bawaannya jentera. Tidak bisa diubah setelah server didaftarkan."
						autocapitalize="off"
						spellcheck="false"
						disabled={!!id}
						error={shown.username}
						bind:value={form.username}
					/>
				</div>
			</details>
			{#if action.error}<Alert tone="danger" title={action.error} />{/if}
			{#if !id}
				<div><Button kind="primary" type="submit" icon="chevron_right" busy={action.busy}>Lanjut</Button></div>
			{/if}
		</form>
		{#if server}
			<Enroll {server} bind:enrollment onconnected={(s) => goto(`/server/${s.id}`)} />
		{/if}
		{/if}
	{/if}
</div>

<style>
	.kinds { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-3); max-width: 720px; }
	.step { gap: var(--space-2); }
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	.username { max-width: 350px; margin-top: var(--space-3); }
</style>
