<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIAccount } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Status from '#lib/ui/Status.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';

	type Props = { account: AIAccount; server?: string; onback?: () => void; onclose: () => void };
	let { account, server, onback, onclose }: Props = $props();

	let key = $state('');
	let chosen = $state<Record<string, boolean>>((() => (server ? { [server]: true } : {}))());
	let results = $state.raw<{ server: { id: string; name: string }; ok: boolean; error: string | null }[]>();
	const action = new Action();
	const id = $props.id();
	const picked = $derived(account.servers.filter((s) => chosen[s.server.id]).map((s) => s.server.id));

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		await action.run(async () => {
			const params = { path: { id: account.id } };
			const body = { key: key.trim(), server_ids: picked };
			results = (await call(api.PUT('/v1/ai/accounts/{id}/key', { params, body }))).data;
			// Never keep a key in the page longer than the one request that needs it.
			key = '';
		});
	}
</script>

<Dialog title="Login pakai API key" {onclose}>
	{#if results}
		{#each results as result (result.server.id)}
			<Status tone={result.ok ? 'success' : 'danger'} icon={result.ok ? 'check_circle' : 'error'}>
				{result.server.name}: {result.ok ? 'API key terpasang' : (result.error ?? 'Gagal dipasang')}
			</Status>
		{/each}
	{:else}
		<p class="muted">Buat {accountName(account)}.</p>
		<form {id} class="stack" onsubmit={submit}>
			<Field
				label="API key"
				type="password"
				autocomplete="off"
				minlength={20}
				maxlength={500}
				required
				hint="Dikirim ke server yang dipilih. Jentera tidak menyimpannya, hanya mencatat empat karakter terakhir."
				error={action.fields.key}
				bind:value={key}
			/>
			<h3>Pasang di server</h3>
			{#each account.servers as { server: s } (s.id)}
				<Toggle label={s.name} bind:checked={() => !!chosen[s.id], (on) => (chosen[s.id] = on)} />
			{:else}
				<p class="muted">Akun ini belum dipakai di server mana pun. Pilih servernya dulu lewat Ubah profil.</p>
			{/each}
		</form>
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
	{/if}
	{#snippet actions()}
		{#if results}
			{#if results.some((r) => !r.ok)}<Button kind="ghost" icon="refresh" onclick={() => (results = undefined)}>Coba lagi</Button>{/if}
			<Button kind="primary" icon="check" onclick={onclose}>Selesai</Button>
		{:else}
			<Button kind="ghost" icon={onback ? 'arrow_back' : 'close'} onclick={onback ?? onclose}>{onback ? 'Kembali' : 'Batal'}</Button>
			<Button kind="primary" icon="send" type="submit" form={id} disabled={!picked.length || key.trim().length < 20} busy={action.busy}>Kirim ke server</Button>
		{/if}
	{/snippet}
</Dialog>
