<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Enrollment, type Server } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { countdown } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import CopyCommand from '#lib/ui/CopyCommand.svelte';
	import Status from '#lib/ui/Status.svelte';

	type Props = {
		server: Server;
		/** Shown once by the backend, so a reloaded page has to ask for a new one. */
		enrollment?: Enrollment;
	};
	let { server, enrollment = $bindable() }: Props = $props();

	const making = new Action();
	const left = $derived(enrollment ? Date.parse(enrollment.expires_at) - now() : 0);
	// Compare the link itself: a fresh link must not look used because an older one was.
	const used = $derived(
		!!enrollment && !!server.enrollment?.used_at && Date.parse(server.enrollment.expires_at) === Date.parse(enrollment.expires_at)
	);

	const make = () =>
		making.run(async () => {
			const params = { path: { id: server.id } };
			enrollment = (await call(api.POST('/v1/servers/{id}/enrollments', { params }))).data;
		});
</script>

{#if enrollment && (left > 0 || used)}
	{#if enrollment.run_on === 'computer'}
		<p class="muted">Tempel di terminal komputermu sendiri, bukan di server. Di Windows pakai PowerShell. Command ini mengirim script lewat SSH, lalu meminta user admin dan password server.</p>
	{:else}
		<p class="muted">Tempel di terminal server. Izin sudo ditanyakan di sana.</p>
	{/if}
	<CopyCommand value={enrollment.command} />
	{#if used}
		<Status tone="success" icon="check_circle">Script sudah diunduh. Tunggu sampai selesai di terminal server.</Status>
	{:else}
		<Status tone="warning" icon="schedule">Khusus server ini, sekali pakai, berlaku {countdown(left)}</Status>
	{/if}
{:else}
	<p class="muted">
		{enrollment ? 'Perintah tadi sudah kedaluwarsa.' : 'Buat satu baris perintah untuk memasang Agent. Perintahnya hanya tampil sekali.'}
	</p>
{/if}
{#if making.error}<Alert tone="danger" title={making.error} />{/if}
{#if !enrollment || left <= 0 || used}
	<div><Button icon="refresh" busy={making.busy} onclick={make}>Buat perintah baru</Button></div>
{/if}
