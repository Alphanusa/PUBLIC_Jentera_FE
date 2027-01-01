<script lang="ts">
	import type { Approval } from '#lib/api/client.ts';
	import Alert from '#lib/ui/Alert.svelte';

	let { approval }: { approval: Approval } = $props();
</script>

{#if approval.session && approval.session_check === 'mismatch'}
	<Alert tone="warning" title="Asal sesinya tidak cocok">
		Permintaan ini mengaku dari {approval.session.name}, tetapi login SSH-nya berbeda. Cek terminalnya sebelum mengizinkan.
	</Alert>
{/if}
{#if approval.has_hidden_characters}
	<Alert tone="danger" title="Command ini berisi karakter tersembunyi">
		Karakternya ditulis sebagai kode di command. Tolak kalau kamu tidak tahu alasannya.
	</Alert>
{/if}
{#if approval.terminal}
	<Alert tone="warning" title="Yang diketik di terminalnya ikut berjalan sebagai root">
		Kamu mengizinkan command ini beserta semua ketikan sampai programnya selesai, termasuk ketikan AI. Kalau programnya bisa membuka shell, itu sama dengan akses root penuh.
	</Alert>
{/if}
{#if approval.writable_args.length}
	<Alert tone="warning" title="AI bisa mengubah isi {approval.writable_args.join(', ')}">
		Cek isi filenya dulu. Command ini akan berjalan sebagai root.
	</Alert>
{/if}
