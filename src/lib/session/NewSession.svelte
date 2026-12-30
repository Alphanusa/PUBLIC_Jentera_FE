<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { openTerminal } from './open';

	let { onclose }: { onclose: () => void } = $props();

	const options = $derived(
		[...live.servers.values()]
			.filter((s) => s.status === 'connected')
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((s) => ({ value: s.id, label: s.name }))
	);
	let picked = $state('');
	const server_id = $derived(options.some((o) => o.value === picked) ? picked : (options[0]?.value ?? ''));
	let name = $state('');
	let folder = $state('');
	let purpose = $state('');
	const action = new Action();
	const formId = $props.id();

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const opened = await action.run(() =>
			openTerminal({
				server_id,
				name: name.trim(),
				working_directory: folder.trim() || undefined,
				purpose: purpose.trim() || undefined
			})
		);
		if (opened) onclose();
	}
</script>

<Dialog title="Buka terminal" {onclose}>
	{#if options.length === 0}
		<Alert tone="warning" title="Belum ada server yang terhubung">Hubungkan server dulu dari halaman Server.</Alert>
	{:else}
		<form class="stack" id={formId} onsubmit={submit}>
			<Select label="Server" {options} bind:value={() => server_id, (value) => (picked = value)} />
			<Field label="Nama sesi" hint="Opsional" maxlength={100} error={action.fields.name} bind:value={name} />
			<Field
				label="Folder kerja"
				hint="Opsional, path lengkap. Kosong berarti folder home."
				maxlength={4096}
				autocapitalize="off"
				spellcheck="false"
				error={action.fields.working_directory}
				bind:value={folder}
			/>
			<Field label="Tujuan" hint="Opsional" maxlength={5000} error={action.fields.purpose} bind:value={purpose} />
		</form>
	{/if}
	{#if action.error}<Alert tone="danger" title={action.error} />{/if}
	{#snippet actions()}
		<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
		<Button kind="primary" icon="terminal" type="submit" form={formId} disabled={!server_id} busy={action.busy}>
			Buka terminal
		</Button>
	{/snippet}
</Dialog>
