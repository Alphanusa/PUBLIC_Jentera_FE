<script lang="ts">
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Enrollment, type Platform } from '#lib/api/client.ts';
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
	let platform = $state<Platform>('linux');
	/** Where the apps are, when whoever runs this Jentera filled that in. */
	let apps = $state<string>();
	void call(api.GET('/v1/info')).then(({ data }) => (apps = /^https?:\/\//.test(data.apps_url) ? data.apps_url : undefined), () => {});
	const action = new Action();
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
						environment: form.environment,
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
	<PageHead title="Tambah server" subtitle={platform === 'windows' ? 'Komputer dihubungkan lewat aplikasi Jentera, tanpa SSH dan tanpa membuka port.' : 'Kamu yang memasang Jentera Agent. Jentera tidak pernah masuk sebagai root.'} />
	{#if !user.can('server:write')}
		<Alert tone="warning" title="Akunmu tidak punya izin menambah server">Izin yang dibutuhkan: server:write.</Alert>
	{:else}
		{#if !id && !user.local}
			<div class="kinds">
				<Choice name="jenis" value="linux" icon="dns" label="Server Linux" detail="Jentera masuk lewat SSH" bind:group={platform} />
				<Choice name="jenis" value="windows" icon="computer" label="Komputer" detail="Dihubungkan lewat aplikasi Jentera" bind:group={platform} />
			</div>
		{/if}
		{#if platform === 'windows'}
			<section class="panel stack">
				<h2>1. Pasang Jentera di komputer itu</h2>
				{#if apps}<div><Button icon="download" href={apps} external>Unduh Jentera untuk Windows</Button></div>
				{:else}<p>Minta file pemasangnya ke pengelola Jentera ini.</p>{/if}
				<p class="muted">Tidak perlu akses Administrator.</p>
				<h2>2. Tambah workspace di aplikasinya</h2>
				<p class="muted">Klik tombol + di atas, isi alamat ini, lalu login dengan akunmu.</p>
				<CopyCommand label="Alamat Jentera" value={connection.url('').replace(/\/$/, '')} />
				<h2>3. Izinkan di Komputer ini</h2>
				<p class="muted">Buka Komputer ini di aplikasinya, lalu nyalakan Izinkan untuk workspace ini. Komputernya lalu muncul di daftar server.</p>
				<Alert tone="warning" title="AI memakai akun Windows kamu">AI bisa membaca dan mengubah semua file akun itu, termasuk data browser, chat, dan login tersimpan.</Alert>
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
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	.username { max-width: 350px; margin-top: var(--space-3); }
</style>
