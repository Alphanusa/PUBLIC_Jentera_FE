<script lang="ts">
	import { api, call, type Task } from '#lib/api/client.ts';
	import { accountName, accountRule } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Select from '#lib/ui/Select.svelte';
	import TextArea from '#lib/ui/TextArea.svelte';

	let { task, onclose }: { task: Task; onclose: () => void } = $props();

	// Only accounts that may run on this task's server.
	const accounts = $derived(
		[...live.accounts.values()].filter((a) => a.id === task.account.id || (a.can_use && a.servers.some((s) => s.server.id === task.server.id)))
	);
	let picked = $state((() => task.account.id)());
	const account = $derived(live.accounts.get(picked));
	const models = $derived([
		...(picked === task.account.id && !account?.models.some((m) => m.id === task.model) ? [{ value: task.model, label: task.model || 'Bawaan CLI' }] : []),
		...(account?.models ?? []).map((m) => ({ value: m.id, label: m.id }))
	]);
	let model = $derived(picked === task.account.id ? task.model : (account?.default_model ?? account?.models[0]?.id ?? ''));
	let note = $state('');

	async function retry() {
		const changed = picked !== task.account.id;
		const body = {
			...(changed && { account_id: picked, effort: null }),
			...((changed || model !== task.model) && model && { model }),
			note: note.trim() || undefined
		};
		await call(api.POST('/v1/tasks/{id}/retry', { params: { path: { id: task.id } }, body }));
	}
</script>

<ActionDialog title="Ulangi {task.title}?" label="Ulangi" icon="refresh" onconfirm={retry} {onclose}>
	{#if accounts.length}
		<Select label="Profil" hint={account && accountRule(account)} options={accounts.map((a) => ({ value: a.id, label: accountName(a) }))} bind:value={picked} />
	{/if}
	{#if models.length}<Select label="Model" options={models} bind:value={model} />{/if}
	<TextArea label="Petunjuk tambahan" hint="Opsional. Misalnya apa yang harus diperbaiki." maxlength={5000} bind:value={note} />
	<p class="caption">{picked === task.account.id ? 'Agent melanjutkan percakapan sebelumnya.' : 'Dengan profil lain, agent mulai dari awal.'}</p>
</ActionDialog>
