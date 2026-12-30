<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Settings } from '#lib/api/client.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { user } from '#lib/user.svelte.ts';

	let { settings = $bindable() }: { settings: Settings } = $props();

	const presets = ['0', '1', '7', '30'];
	const options = [
		{ value: '0', label: 'Tidak disimpan' },
		{ value: '1', label: '1 hari' },
		{ value: '7', label: '7 hari' },
		{ value: '30', label: '30 hari' },
		{ value: 'custom', label: 'Atur sendiri' }
	];
	const saved = $derived(String(settings.recording_days));
	let picked = $derived(presets.includes(saved) ? saved : 'custom');
	let custom = $derived(saved === '0' ? '14' : saved);
	const days = $derived(picked === 'custom' ? custom.trim() : picked);
	const valid = $derived(/^\d{1,3}$/.test(days) && Number(days) <= 365 && (picked !== 'custom' || Number(days) > 0));
	const shorter = $derived(Number(days) < settings.recording_days);
	let asking = $state(false);
	const saving = new Action();
	const canManage = $derived(user.can('settings:manage'));

	async function save() {
		settings = (await call(api.PATCH('/v1/settings', { body: { recording_days: Number(days) } }))).data;
	}
</script>

<section class="panel stack">
	<h2>Rekaman terminal</h2>
	<p class="muted">Rekaman bisa memuat password atau token yang tampil di layar. Setelah waktunya habis, rekaman dihapus otomatis.</p>
	<Select label="Simpan selama" {options} disabled={!canManage} bind:value={picked} />
	{#if picked === 'custom'}
		<Field
			label="Jumlah hari"
			inputmode="numeric"
			hint="Makin lama, makin besar risikonya kalau bocor"
			error={valid ? undefined : 'Isi 1 sampai 365'}
			disabled={!canManage}
			bind:value={custom}
		/>
	{/if}
	<p class="caption">Catatan audit disimpan terpisah dan tidak ikut terhapus.</p>
	{#if saving.error}<Alert tone="danger" title={saving.error} />{/if}
	{#if canManage}
		<div>
			<Button
				kind="primary"
				icon="check"
				disabled={!valid || Number(days) === settings.recording_days}
				busy={saving.busy}
				onclick={() => (shorter ? (asking = true) : void saving.run(save))}>Simpan</Button
			>
		</div>
	{/if}
</section>

{#if asking}
	<ActionDialog
		title={days === '0' ? 'Hapus semua rekaman?' : 'Hapus rekaman lama?'}
		label={days === '0' ? 'Matikan dan hapus' : 'Simpan dan hapus'}
		icon="delete"
		danger
		onconfirm={save}
		onclose={() => (asking = false)}
	>
		<p class="muted">
			{days === '0'
				? 'Semua rekaman terminal langsung dihapus, dan terminal tidak direkam lagi.'
				: `Rekaman yang lebih tua dari ${days} hari langsung dihapus.`} Ini tidak bisa dibatalkan.
		</p>
	</ActionDialog>
{/if}
