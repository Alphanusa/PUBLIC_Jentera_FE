<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { connection } from '#lib/connection.ts';
	import { api, call, type SudoConfirmation } from '#lib/api/client.ts';
	import { confirmationUrl } from '#lib/approval/approve.ts';
	import ConfirmationResult from '#lib/approval/ConfirmationResult.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import { user } from '#lib/user.svelte.ts';

	const choices: { value: SudoConfirmation; label: string; detail: string }[] = [
		{ value: 'off', label: 'Mati', detail: 'Cukup satu tekan untuk mengizinkan sudo' },
		{ value: 'basic', label: 'Verifikasi biasa', detail: 'Masuk ulang di Logto, misalnya dengan password' },
		{ value: 'mfa', label: 'Passkey atau 2FA', detail: 'Verifikasi yang lebih kuat di Logto' }
	];

	let saved = $state<SudoConfirmation>();
	let picked = $state<SudoConfirmation>();
	let leaving = $state(false);
	const loading = new Action();
	const saving = new Action();
	const canManage = $derived(user.can('settings:manage'));

	const load = () =>
		loading.run(async () => {
			picked = saved = (await call(api.GET('/v1/settings'))).data.sudo_confirmation;
		});
	void load();

	const save = () =>
		saving.run(async () => {
			if (!picked) return;
			try {
				const body = { sudo_confirmation: picked, return_to: '/pengaturan' };
				picked = saved = (await call(api.PATCH('/v1/settings', { body }))).data.sudo_confirmation;
			} catch (error) {
				const url = confirmationUrl(error);
				if (!url) throw error;
				leaving = true;
				connection.leave(url);
			}
		});
</script>

<div class="page">
	<PageHead title="Pengaturan" subtitle="Berlaku untuk semua orang di Jentera ini" />
	<ConfirmationResult success="Verifikasi berhasil. Pengaturan sudah berubah." />
	<section class="panel stack">
		<h2>Konfirmasi izin sudo</h2>
		<p class="muted">Kalau menyala, setiap izin sudo perlu verifikasi ulang di Logto. Mengubah pilihan ini juga butuh verifikasi.</p>
		{#if loading.error}
			<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
		{:else if saved}
			<fieldset disabled={!canManage || saving.busy || leaving}>
				<legend class="caption">Cara konfirmasi</legend>
				{#each choices as choice (choice.value)}
					<label>
						<input type="radio" name="konfirmasi" value={choice.value} bind:group={picked} />
						<span><strong>{choice.label}</strong><span class="caption">{choice.detail}</span></span>
					</label>
				{/each}
			</fieldset>
			{#if saving.error}<Alert tone="danger" title={saving.error} />{/if}
			{#if canManage}
				<div>
					<Button kind="primary" icon="check" disabled={picked === saved} busy={saving.busy || leaving} onclick={save}>
						{leaving ? 'Membuka Logto' : 'Simpan'}
					</Button>
				</div>
			{:else}
				<p class="caption">Akunmu tidak punya izin mengubah pengaturan.</p>
			{/if}
		{/if}
	</section>
</div>

<style>
	section { max-width: 600px; }
	fieldset { display: flex; flex-direction: column; gap: var(--space-2); border: 0; padding: 0; }
	legend { padding: 0 0 var(--space-2); }
	label { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3); border: 1px solid var(--border); cursor: pointer; }
	label:has(:checked) { border-color: var(--brand); background: var(--brand-subtle); }
	strong, label .caption { display: block; }
	strong { font-weight: 500; }
	input { accent-color: var(--brand); width: 16px; height: 16px; }
</style>
