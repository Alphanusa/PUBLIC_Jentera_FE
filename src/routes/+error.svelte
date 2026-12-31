<script lang="ts">
	// Files of the app can be missing when this shows, so it imports no component whose files could be missing too.
	import { page, updated } from '$app/state';

	/** How long to wait before asking for the missing files again, in ms. */
	const pause = 10_000;
	let missing = $state.raw<string[]>([]);

	async function without(files: string[], cache: RequestCache): Promise<string[]> {
		const arrived = await Promise.all(files.map((file) => fetch(file, { cache }).then((r) => r.ok, () => false)));
		return files.filter((_, i) => !arrived[i]);
	}

	/**
	 * While Jentera is being updated, a file can be answered with an error that the browser and a cache in
	 * front of Jentera keep for a while. This asks until the files are there, then loads the page again.
	 * An error with another cause leaves no file missing, so it never reloads by itself.
	 */
	$effect(() => {
		if (page.status === 404) return;
		// Vite adds a link for every file that the page needs, also for the ones that did not arrive.
		const files = [...document.querySelectorAll<HTMLLinkElement>('link[href*="/_app/immutable/"]')].map((link) => link.href);
		let timer: ReturnType<typeof setTimeout> | undefined;
		let left = false;
		async function retry() {
			// "reload" skips the cache of the browser and replaces the error in it.
			const rest = await without(missing, 'reload');
			const ready = !rest.length || (await updated.check());
			if (left) return;
			if (ready) location.reload();
			else timer = setTimeout(retry, pause);
		}
		void without(files, 'default').then((found) => {
			missing = found;
			if (found.length && !left) void retry();
		});
		return () => {
			left = true;
			clearTimeout(timer);
		};
	});
</script>

<svelte:head><title>{page.status === 404 ? 'Halaman tidak ditemukan' : 'Halaman belum bisa dibuka'} · Jentera</title></svelte:head>

<main class="aurora">
	<div class="panel stack">
		{#if page.status === 404}
			<h1>Halaman tidak ditemukan</h1>
			<p class="muted">Alamatnya salah, atau halamannya sudah tidak ada.</p>
		{:else}
			<h1>Halaman belum bisa dibuka</h1>
			<p class="muted" role="status">
				{#if missing.length}
					Sebagian file Jentera belum bisa diambil, biasanya karena Jentera baru diperbarui. Halaman ini mencoba lagi sendiri dan biasanya terbuka dalam 3 menit.
				{:else}
					Ada kesalahan saat membuka halaman ini. Muat ulang untuk mencoba lagi.
				{/if}
			</p>
		{/if}
		<div class="row">
			{#if page.status !== 404}<button type="button" onclick={() => location.reload()}>Muat ulang</button>{/if}
			<a href="/">Ke Dashboard</a>
		</div>
	</div>
</main>

<style>
	main { display: grid; place-items: center; min-height: 100dvh; padding: var(--space-4); }
	.panel { width: min(440px, 100%); }
	button {
		height: var(--control-md);
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		background: var(--surface);
		font-weight: 500;
		cursor: pointer;
	}
	button:hover { background: var(--hover); }
</style>
