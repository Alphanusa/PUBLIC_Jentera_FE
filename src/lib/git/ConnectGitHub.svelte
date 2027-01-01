<script lang="ts">
	import { api, call } from '#lib/api/client.ts';
	import { askApp } from '#lib/app.ts';
	import { connection } from '#lib/connection.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Field from '#lib/ui/Field.svelte';

	/** `onoutside` hears that it goes on in the browser of this computer, which only the desktop app does. */
	let { onoutside, onclose }: { onoutside: () => void; onclose: () => void } = $props();
	/** Nothing is picked at first: an app on the wrong account never sees the repos. */
	let whose = $state<'me' | 'organization'>();
	let name = $state('');
	const organization = $derived(whose === 'organization' ? name.trim() : '');

	async function connect() {
		if (connection.github) {
			await askApp('POST', connection.github, { organization });
			onoutside();
			return;
		}
		const { url, manifest } = (await call(api.POST('/v1/git/github', { body: { organization } }))).data;
		// GitHub only takes the description of a new app from a form that the browser sends.
		const form = document.createElement('form');
		form.method = 'post';
		form.action = url;
		const field = document.createElement('input');
		field.type = 'hidden';
		field.name = 'manifest';
		field.value = JSON.stringify(manifest);
		form.append(field);
		document.body.append(form);
		form.submit();
		// The dialog stays until the page is gone.
		await new Promise(() => {});
	}
</script>

<ActionDialog title="Hubungkan GitHub" label="Lanjut ke GitHub" icon="open_in_browser" disabled={!whose || (whose === 'organization' && !organization)} onconfirm={connect} {onclose}>
	<fieldset>
		<legend>Repo-nya milik siapa?</legend>
		<Choice name="pemilik" value="me" icon="person" label="Akun pribadiku" detail="github.com/nama-kamu/..." bind:group={whose} />
		<Choice name="pemilik" value="organization" icon="hub" label="Organisasi" detail="github.com/nama-organisasi/..." bind:group={whose} />
	</fieldset>
	{#if whose === 'organization'}
		<Field label="Nama organisasi" hint="Persis seperti di alamatnya. Kamu harus owner organisasi itu." autocomplete="off" maxlength={39} bind:value={name} />
	{/if}
	<p class="muted">Di GitHub kamu hanya menekan "Create GitHub App", lalu memilih repo dan menekan "Install".</p>
</ActionDialog>

<style>
	fieldset { display: flex; flex-direction: column; gap: var(--space-2); padding: 0; border: 0; }
	legend { padding: 0 0 var(--space-2); font: 600 12px/1.4 var(--font-sans); }
</style>
