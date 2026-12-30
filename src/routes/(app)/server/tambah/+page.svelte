<script lang="ts">
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Enrollment, type Platform } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import Enroll from '#lib/inventory/Enroll.svelte';
	import { blank, check } from '#lib/inventory/form.ts';
	import ServerFields from '#lib/inventory/ServerFields.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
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
	<PageHead title="Tambah server" subtitle="Kamu yang memasang Jentera Agent. Jentera tidak pernah masuk sebagai root." />
	{#if !user.can('server:write')}
		<Alert tone="warning" title="Akunmu tidak punya izin menambah server">Izin yang dibutuhkan: server:write.</Alert>
	{:else}
		{#if !id}
			<div class="kinds">
				<Choice name="jenis" value="linux" icon="dns" label="Server Linux" detail="Jentera masuk lewat SSH" bind:group={platform} />
				<Choice name="jenis" value="windows" icon="computer" label="PC Windows" detail="Didaftarkan dari PC itu sendiri" bind:group={platform} />
			</div>
		{/if}
		{#if platform === 'windows'}
			<section class="panel stack">
				<h2>Daftarkan dari PC itu</h2>
				<ol>
					<li>Pasang aplikasi Jentera untuk Windows di PC yang mau didaftarkan.</li>
					<li>Masuk ke Jentera di aplikasi itu dengan akunmu, lalu daftarkan PC-nya.</li>
					<li>PC-nya muncul sendiri di daftar server.</li>
				</ol>
				<Alert tone="warning" title="AI bisa membaca semua file akun Windows itu">Aplikasinya berjalan sebagai akun Windows yang sedang dipakai, jadi AI di sana punya akses yang sama.</Alert>
				{#if apps}<div><Button kind="primary" icon="download" href={apps} external>Unduh aplikasinya</Button></div>
				{:else}<p class="caption">Minta file pemasangnya ke pengelola Jentera ini.</p>{/if}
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
	ol { padding-left: var(--space-5); line-height: 2; }
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	.username { max-width: 350px; margin-top: var(--space-3); }
</style>
