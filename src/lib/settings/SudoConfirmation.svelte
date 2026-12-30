<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Settings, type SudoConfirmation } from '#lib/api/client.ts';
	import { confirmationUrl } from '#lib/approval/approve.ts';
	import { connection } from '#lib/connection.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import type { IconName } from '#lib/ui/icons.ts';
	import { user } from '#lib/user.svelte.ts';

	let { settings = $bindable() }: { settings: Settings } = $props();

	const choices: { value: SudoConfirmation; label: string; detail: string; icon: IconName }[] = [
		{ value: 'off', label: 'Mati', detail: 'Cukup satu tekan untuk mengizinkan sudo', icon: 'lock_open' },
		{ value: 'basic', label: 'Verifikasi biasa', detail: 'Masuk ulang di Logto, misalnya dengan password', icon: 'key' },
		{ value: 'mfa', label: 'Passkey atau 2FA', detail: 'Verifikasi yang lebih kuat di Logto', icon: 'lock' }
	];
	let picked = $derived(settings.sudo_confirmation);
	let leaving = $state(false);
	const saving = new Action();
	const canManage = $derived(user.can('settings:manage'));

	const save = () =>
		saving.run(async () => {
			try {
				const body = { sudo_confirmation: picked, return_to: '/pengaturan' };
				settings = (await call(api.PATCH('/v1/settings', { body }))).data;
			} catch (error) {
				const url = confirmationUrl(error);
				if (!url) throw error;
				leaving = true;
				connection.leave(url);
			}
		});
</script>

<section class="panel stack">
	<h2>Konfirmasi izin sudo</h2>
	<p class="muted">Kalau menyala, setiap izin sudo perlu verifikasi ulang di Logto. Mengubah pilihan ini juga butuh verifikasi.</p>
	<fieldset disabled={!canManage || saving.busy || leaving}>
		<legend class="caption">Cara konfirmasi</legend>
		{#each choices as choice (choice.value)}
			<Choice name="konfirmasi" {...choice} bind:group={picked} />
		{/each}
	</fieldset>
	{#if saving.error}<Alert tone="danger" title={saving.error} />{/if}
	{#if canManage}
		<div>
			<Button kind="primary" icon="check" disabled={picked === settings.sudo_confirmation} busy={saving.busy || leaving} onclick={save}>
				{leaving ? 'Membuka Logto' : 'Simpan'}
			</Button>
		</div>
	{:else}
		<p class="caption">Akunmu tidak punya izin mengubah pengaturan.</p>
	{/if}
</section>

<style>
	fieldset { display: flex; flex-direction: column; gap: var(--space-2); border: 0; padding: 0; }
	legend { padding: 0 0 var(--space-2); }
</style>
