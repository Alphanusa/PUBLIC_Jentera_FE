<script lang="ts">
	import { environments } from '#lib/labels.ts';
	import Field from '#lib/ui/Field.svelte';
	import Select from '#lib/ui/Select.svelte';
	import type { ServerForm } from './form';

	type Props = { form: ServerForm; errors: Record<string, string>; disabled?: boolean };
	let { form = $bindable(), errors, disabled = false }: Props = $props();
	const options = Object.entries(environments).map(([value, label]) => ({ value, label }));
</script>

<div class="fields">
	<Field label="Host" hint="IP atau nama domain" autocomplete="off" autocapitalize="off" spellcheck="false" {disabled} error={errors.host} bind:value={form.host} />
	<Field label="Port" hint="Bawaan SSH: 22" inputmode="numeric" {disabled} error={errors.port} bind:value={form.port} />
	<Field label="Nama server" hint="Tampil di daftar server" maxlength={100} {disabled} error={errors.name} bind:value={form.name} />
	<Select label="Environment" hint="Untuk membedakan server" {options} {disabled} bind:value={form.environment} />
</div>

<style>
	.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-4); }
</style>
