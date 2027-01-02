<script lang="ts">
	import Field from '#lib/ui/Field.svelte';
	import TextArea from '#lib/ui/TextArea.svelte';
	import type { ServerForm } from './form';

	type Props = { form: ServerForm; errors: Record<string, string>; disabled?: boolean; computer?: boolean };
	let { form = $bindable(), errors, disabled = false, computer = false }: Props = $props();
</script>

<div class="fields">
	{#if !computer}
	<Field label="Host" hint="IP atau nama domain" autocomplete="off" autocapitalize="off" spellcheck="false" {disabled} error={errors.host} bind:value={form.host} />
	<Field label="Port" hint="Bawaan SSH: 22" inputmode="numeric" {disabled} error={errors.port} bind:value={form.port} />
	{/if}
	<Field label="Nama server" hint="Tampil di daftar server" maxlength={100} {disabled} error={errors.name} bind:value={form.name} />
</div>
<TextArea
	label="Deskripsi"
	hint="Opsional. AI membaca ini untuk tahu kegunaan server, jadi jangan menulis password atau token."
	placeholder="Contoh: server staging untuk API booking dan database-nya. Jangan restart saat jam kerja."
	maxlength={2000}
	{disabled}
	error={errors.description}
	bind:value={form.description}
/>
{#if form.projectFolder !== undefined}
	<Field
		label="Folder project"
		hint="AI menaruh pekerjaannya di sini, satu folder per project. Kosong berarti ~/projects. Folder lama tidak ikut dipindah."
		placeholder="~/projects"
		maxlength={4096}
		autocomplete="off"
		autocapitalize="off"
		spellcheck="false"
		{disabled}
		error={errors.projectFolder}
		bind:value={form.projectFolder}
	/>
{/if}
{#if form.heavyLimit !== undefined}
	<Field
		label="Batas pekerjaan berat"
		hint="Berapa build dan tes penuh yang boleh berjalan bersamaan di sini, dari semua project. Sisanya antre. Kosong berarti tanpa batas."
		inputmode="numeric"
		{disabled}
		error={errors.heavyLimit ?? errors.heavy_limit}
		bind:value={form.heavyLimit}
	/>
{/if}

<style>
	.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-4); }
</style>
