<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import type { PushDevice, PushKind } from '#lib/api/client.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import { user } from '#lib/user.svelte.ts';
	import { Push, support } from './push.svelte';

	const kinds: { value: PushKind; label: string }[] = [
		{ value: 'approval', label: 'AI minta izin atau akses' },
		{ value: 'agent_waiting', label: 'AI bertanya' },
		{ value: 'agent_failed', label: 'AI gagal' },
		{ value: 'ai_login', label: 'Akun AI perlu login' },
		{ value: 'agent_done', label: 'AI selesai bekerja' }
	];
	// Only people who can answer a request are told about one: sudo, or access for their own AI apps.
	const shown = $derived(kinds.filter((kind) => kind.value !== 'approval' || user.can('sudo:approve') || user.can('mcp:manage')));

	const push = new Push();
	const loading = new Action();
	const action = new Action();
	let sent = $state(false);
	const supported = support();
	const load = () => loading.run(() => push.load());
	void load();

	const enable = () =>
		action.run(() => push.enable(shown.map((kind) => kind.value).filter((kind) => kind !== 'agent_done')));
	const choose = (device: PushDevice, kind: PushKind, on: boolean) =>
		action.run(() => push.choose(device, on ? [...device.kinds, kind] : device.kinds.filter((k) => k !== kind)));
	const test = (device: PushDevice) =>
		action.run(async () => {
			sent = false;
			await push.test(device);
			sent = true;
		});
</script>

<section class="panel stack">
	<h2>Notifikasi</h2>
	<p class="muted">Hanya untukmu, di perangkat ini. Notifikasi tidak memuat command, dan tidak bisa dipakai untuk menyetujui izin.</p>
	{#if loading.error}
		<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
	{:else if push.loaded}
		{const here = $derived(push.here)}
		{#if here}
			<h3>Kabari aku kalau</h3>
			{#each shown as kind (kind.value)}
				<Toggle label={kind.label} disabled={action.busy} bind:checked={() => here.kinds.includes(kind.value), (on) => void choose(here, kind.value, on)} />
			{/each}
			<div class="row">
				<Button icon="send" busy={action.busy} onclick={() => test(here)}>Kirim percobaan</Button>
				<Button kind="ghost" icon="close" disabled={action.busy} onclick={() => action.run(() => push.remove(here))}>Matikan di sini</Button>
			</div>
			{#if sent}<p class="caption" role="status">Percobaan terkirim. Kalau tidak muncul, cek izin notifikasi di perangkatmu.</p>{/if}
		{:else if supported === 'yes'}
			<div><Button kind="primary" icon="notifications" busy={action.busy} onclick={enable}>Nyalakan di perangkat ini</Button></div>
		{:else if supported === 'desktop'}
			<Alert tone="info" title="Di komputer ini, notifikasi datang dari aplikasinya">Atur di halaman Komputer ini, lewat tombol Pengaturan aplikasi.</Alert>
		{:else if supported === 'insecure'}
			<Alert tone="info" title="Notifikasi butuh HTTPS">Buka Jentera lewat alamat https:// untuk menyalakannya.</Alert>
		{:else}
			<Alert tone="info" title="Browser ini belum bisa menerima notifikasi">
				Di iPhone dan iPad, tambahkan Jentera ke Home Screen dulu, lalu buka dari sana.
			</Alert>
		{/if}
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#if push.others.length}
			<h3>Perangkat lain</h3>
			{#each push.others as device (device.id)}
				<div class="device">
					<span>{device.name}</span>
					<Button kind="ghost" icon="close" disabled={action.busy} aria-label="Hentikan notifikasi di {device.name}" onclick={() => action.run(() => push.remove(device))}>Hentikan</Button>
				</div>
			{/each}
		{/if}
	{/if}
</section>

<style>
	.device { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
</style>
