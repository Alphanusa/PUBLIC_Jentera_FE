<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Enrollment, type HostKey, type Server } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import InstallCommand from './InstallCommand.svelte';

	type Props = {
		server: Server;
		enrollment?: Enrollment;
		onconnected?: (server: Server) => void;
	};
	let { server, enrollment = $bindable(), onconnected }: Props = $props();

	const scanning = new Action();
	const connecting = new Action();
	let key = $state.raw<HostKey & { trusted: boolean }>();
	let matched = $state(false);

	const params = $derived({ path: { id: server.id } });
	const changed = $derived(server.status === 'host_key_changed');

	const scan = () =>
		scanning.run(async () => {
			matched = false;
			key = undefined;
			key = (await call(api.POST('/v1/servers/{id}/host-key/scan', { params }))).data;
		});

	async function connect() {
		if (!key) return;
		const { fingerprint } = key;
		await connecting.run(async () => {
			const { data } = await call(api.POST('/v1/servers/{id}/connect', { params, body: { fingerprint } }));
			live.put.server(data);
			onconnected?.(data);
		});
		// The server now shows another key, so the one on screen must not be trusted.
		if (connecting.code === 'fingerprint_mismatch') {
			key = undefined;
			matched = false;
		}
	}
</script>

<section class="panel stack" aria-labelledby="pasang">
	<h2 id="pasang">2. Pasang Jentera Agent</h2>
	<InstallCommand {server} bind:enrollment />
</section>

<section class="panel stack key" aria-labelledby="cocokkan">
	<h2 id="cocokkan">3. Cocokkan, lalu hubungkan</h2>
	{#if changed}
		<Alert tone="danger" title="Identitas server berubah">
			Lanjutkan hanya kalau kamu sendiri yang mengganti atau memasang ulang server ini. Kalau tidak, bisa jadi ada
			yang menyamar sebagai servermu.
		</Alert>
	{/if}
	<p class="muted">Fingerprint ini harus sama persis dengan yang tampil di terminal server setelah Agent terpasang.</p>
	{#if key}
		<p class="mono fingerprint">{key.algorithm}<br />{key.fingerprint}</p>
		{#if key.trusted}<p class="caption">Sama dengan yang sudah kamu percayai.</p>{/if}
		<Toggle label="Sudah kucocokkan" bind:checked={matched} />
	{/if}
	{#if scanning.error}<Alert tone="danger" title={scanning.error} />{/if}
	{#if connecting.error}<Alert tone="danger" title={connecting.error} />{/if}
	<div class="row">
		{#if key}
			<Button kind="primary" icon="link" disabled={!matched} busy={connecting.busy} onclick={connect}>
				{connecting.busy ? 'Menghubungkan' : 'Hubungkan'}
			</Button>
		{/if}
		<Button
			kind={key ? 'ghost' : 'primary'}
			icon="refresh"
			busy={scanning.busy}
			disabled={connecting.busy}
			onclick={scan}>{key ? 'Ambil ulang' : 'Ambil fingerprint'}</Button
		>
	</div>
</section>

<style>
	.fingerprint { overflow-wrap: anywhere; user-select: all; }
	.key { border-color: var(--brand); }
</style>
