<script lang="ts">
	import { api, call, type MCP } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import CopyCommand from '#lib/ui/CopyCommand.svelte';
	import Field from '#lib/ui/Field.svelte';
	import TextArea from '#lib/ui/TextArea.svelte';

	/** Without `mcp` it adds one. */
	type Props = { mcp?: MCP; onsaved: (mcp: MCP) => void; onclose: () => void };
	let { mcp, onsaved, onclose }: Props = $props();
	const before = (() => ({ name: mcp?.name ?? '', url: mcp?.url ?? '', note: mcp?.note ?? '', header: mcp?.header ?? '' }))();
	let name = $state(before.name);
	let url = $state(before.url);
	let note = $state(before.note);
	let header = $state(before.header);
	let key = $state('');
	let clientId = $state('');
	let clientSecret = $state('');

	async function save() {
		// Only what was filled in or changed, because what is saved now cannot be read back.
		const keys = { header: header.trim() === before.header ? undefined : header.trim(), key: key.trim() || undefined, client_id: clientId.trim() || undefined, client_secret: clientSecret.trim() || undefined };
		if (!mcp) {
			onsaved((await call(api.POST('/v1/mcps', { body: { name: name.trim(), url: url.trim(), note: note.trim(), ...keys } }))).data);
			return;
		}
		const body = { name: name.trim(), url: url.trim() === before.url ? undefined : url.trim(), note: note.trim(), ...keys };
		onsaved((await call(api.PATCH('/v1/mcps/{id}', { params: { path: { id: mcp.id } }, body }))).data);
	}
</script>

<ActionDialog title={mcp ? `Ubah ${mcp.name}` : 'Tambah MCP'} label={mcp ? 'Simpan' : 'Tambah'} icon={mcp ? 'check' : 'add'} disabled={!name.trim() || !url.trim()} onconfirm={save} {onclose}>
	<Field label="Nama" placeholder="Penpot" maxlength={100} bind:value={name} />
	<Field
		label="Alamat MCP"
		hint={mcp?.key_in_url ? 'Kuncinya disembunyikan. Tempel lagi alamat lengkapnya untuk menggantinya.' : 'Tempel lengkap dengan kuncinya kalau ada, misalnya ?userToken=... Kunci disimpan terenkripsi.'}
		placeholder="https://"
		type="url"
		autocomplete="off"
		maxlength={2000}
		bind:value={url}
	/>
	<TextArea label="Catatan untuk AI" hint="Opsional. Kapan MCP ini dipakai, dan file mana yang boleh disentuh." rows={2} maxlength={1000} bind:value={note} />
	<details>
		<summary>MCP ini butuh kunci atau client khusus?</summary>
		<div class="stack">
			<p class="caption">Kalau MCP-nya login lewat browser, lewati bagian ini. Tombol loginnya muncul setelah disimpan.</p>
			<Field label="Kunci" hint={mcp?.header ? 'Sudah ada. Isi untuk menggantinya.' : 'API key atau token dari MCP itu'} type="password" autocomplete="off" maxlength={8000} bind:value={key} />
			<Field label="Header untuk kunci" placeholder="Authorization" maxlength={100} bind:value={header} />
			<Field label="Client ID" hint="Hanya untuk login browser di MCP yang tidak menerima pendaftaran otomatis" autocomplete="off" maxlength={500} bind:value={clientId} />
			<Field label="Client secret" type="password" autocomplete="off" maxlength={2000} bind:value={clientSecret} />
			<div><span class="caption">Alamat kembali untuk didaftarkan di sana</span><CopyCommand value={connection.url('/koneksi/mcp/masuk')} label="Salin alamat" /></div>
		</div>
	</details>
</ActionDialog>

<style>
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	details .stack { margin-top: var(--space-3); }
</style>
