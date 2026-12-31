<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Settings } from '#lib/api/client.ts';
	import ConfirmationResult from '#lib/approval/ConfirmationResult.svelte';
	import PushSettings from '#lib/push/PushSettings.svelte';
	import Devices from '#lib/settings/Devices.svelte';
	import RecordingDays from '#lib/settings/RecordingDays.svelte';
	import SudoConfirmation from '#lib/settings/SudoConfirmation.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	let settings = $state.raw<Settings>();
	const loading = new Action();
	const load = () => loading.run(async () => { settings = (await call(api.GET('/v1/settings'))).data; });
	void load();
</script>

<div class="page">
	<PageHead title="Pengaturan" subtitle={user.local ? 'Berlaku untuk workspace di komputer ini' : 'Berlaku untuk semua orang di Jentera ini, kecuali notifikasi dan perangkat'} />
	<ConfirmationResult success="Verifikasi berhasil. Pengaturan sudah berubah." />
	{#if loading.error}
		<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
	{/if}
	<div class="columns">
		{#if settings}
			{#if !user.local}<SudoConfirmation bind:settings />{/if}
			<RecordingDays bind:settings />
		{/if}
		{#if !user.local}
			<PushSettings />
			<Devices />
		{/if}
	</div>
</div>

<style>
	.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr)); gap: var(--space-5); align-items: start; max-width: 1240px; }
</style>
