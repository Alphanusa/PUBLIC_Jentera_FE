<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { messageOf } from '#lib/api/client.ts';
	import StopButton from '#lib/emergency/StopButton.svelte';
	import { live } from '#lib/live.svelte.ts';
	import { hasAnyAccess, type Permission } from '#lib/permissions.ts';
	import { followNotifications } from '#lib/push/push.svelte.ts';
	import { theme, type Mode } from '#lib/theme.svelte.ts';
	import { refreshUser, signOut, toSignIn, user } from '#lib/user.svelte.ts';
	import { Action } from '#lib/action.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Brand from '#lib/ui/Brand.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Finder, { type Found } from '#lib/ui/Finder.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Select from '#lib/ui/Select.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import type { IconName } from '#lib/ui/icons.ts';

	let { children } = $props();

	const nav: { href: string; label: string; icon: IconName; needs?: Permission }[] = [
		{ href: '/', label: 'Dashboard', icon: 'dashboard' },
		{ href: '/sesi', label: 'Sesi', icon: 'terminal', needs: 'session:read' },
		{ href: '/tugas', label: 'Tugas', icon: 'checklist', needs: 'session:read' },
		{ href: '/project', label: 'Project', icon: 'folder_open', needs: 'session:read' },
		{ href: '/server', label: 'Server', icon: 'dns', needs: 'server:read' },
		{ href: '/file', label: 'File', icon: 'draft', needs: 'session:control' },
		{ href: '/koneksi', label: 'Koneksi', icon: 'conversion_path', needs: 'mcp:manage' },
		{ href: '/skill', label: 'Skill', icon: 'menu_book', needs: 'mcp:manage' },
		{ href: '/akun-ai', label: 'Akun AI', icon: 'badge', needs: 'session:read' },
		{ href: '/audit', label: 'Audit', icon: 'history', needs: 'session:read' },
		{ href: '/pengaturan', label: 'Pengaturan', icon: 'settings' }
	];
	const modes = [
		{ value: 'system', label: 'Ikut perangkat' },
		{ value: 'light', label: 'Terang' },
		{ value: 'dark', label: 'Gelap' }
	];

	let failure = $state<string>();
	const leaving = new Action();

	async function load() {
		failure = undefined;
		try {
			if (!(await refreshUser())) toSignIn();
		} catch (error) {
			failure = messageOf(error);
		}
	}
	void load();

	const findable = $derived<Found[]>([
		...[...live.servers.values()].map((s): Found => ({ href: `/server/${s.id}`, label: s.name, detail: s.host, icon: s.agent ? 'computer' : 'dns' })),
		...new Map(
			[...live.sessions.values()].flatMap((s) => (s.project ? [[s.project.id, { href: `/project/${s.project.id}`, label: s.project.name, detail: 'Project', icon: 'folder_open' } satisfies Found] as const] : []))
		).values(),
		...[...live.sessions.values()].map((s): Found => ({ href: `/sesi/${s.id}`, label: s.name, detail: `${s.server.name}${s.status === 'ended' ? ', sudah berakhir' : ''}`, icon: 'terminal' }))
	]);

	const id = $derived(user.me?.id);
	const held = $derived(user.me?.permissions.join() ?? '');
	const access = $derived(!!user.me && hasAnyAccess(user.me.permissions));
	// Starts again when the permissions change, because they decide which data arrives.
	$effect(() => {
		if (id && held && access) return untrack(live.start);
	});

	$effect(() => followNotifications((path) => void goto(path)));

	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
	const initials = $derived(
		(user.me?.name || user.me?.email || '?').split(/[\s@.]+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
	);
	const shown = $derived(nav.filter((item) => !item.needs || user.can(item.needs)));
	/** How many entries the bottom bar of a phone has room for, next to "Lainnya". */
	const onPhone = 4;
	let more = $state<HTMLElement>();
	const pending = $derived(live.pending.length + live.accessRequests.size + live.proposals.length);
</script>

{#snippet entry(item: (typeof nav)[number], className: string, onclick?: () => void)}
	<a class={className} href={item.href} {onclick} aria-current={isActive(item.href) ? 'page' : undefined}>
		<Icon name={item.icon} />{item.label}
	</a>
{/snippet}

{#if failure}
	<main class="center aurora">
		<div class="panel stack">
			<h1><Brand /></h1>
			<Alert tone="danger" title={failure} />
			<div><Button icon="refresh" onclick={load}>Coba lagi</Button></div>
		</div>
	</main>
{:else if user.me && !access}
	<main class="center aurora">
		<div class="panel stack">
			<h1><Brand /></h1>
			<Alert tone="warning" title="Akunmu belum diberi akses">
				Minta admin memberi permission Jentera di Logto, lalu masuk lagi.
			</Alert>
			<div><Button icon="logout" onclick={() => leaving.run(signOut)}>Keluar</Button></div>
		</div>
	</main>
{:else if user.me && page.url.pathname === '/koneksi/izinkan'}
	<!-- The consent page stands alone: the user came from another app and goes back to it. -->
	<main class="center aurora">{@render children()}</main>
{:else if user.me}
	<div class="shell">
		<header>
			<a class="home" href="/" aria-label="Jentera, ke Dashboard"><Brand /></a>
			<div class="finder"><Finder label="Cari sesi, project, atau server" items={findable} /></div>
			<div class="tools">
				{#if live.loaded && !live.connected}
					<span class="caption offline" role="status">Menyambung ulang</span>
				{/if}
				<StopButton />
				{#if user.can('session:read')}
					<ToolButton icon="notifications" label={pending > 0 ? `${pending} izin menunggu` : 'Permintaan izin'} count={pending} href="/izin" />
				{/if}
				<button class="avatar" type="button" popovertarget="akun" aria-label="Akun">{initials}</button>
			</div>
			<div id="akun" popover class="panel">
				<div>
					<strong>{user.me.name}</strong>
					<p class="caption">{user.me.email}</p>
				</div>
				<p class="caption">
					Izin: {user.can('mcp:manage') && user.can('settings:manage') && user.can('sudo:approve') && user.can('server:write')
						? 'semua'
						: user.me.permissions.join(', ')}
				</p>
				<Select label="Tampilan" options={modes} bind:value={() => theme.mode, (v) => (theme.mode = v as Mode)} />
				{#if leaving.error}<Alert tone="danger" title={leaving.error} />{/if}
				{#if !user.local}<div><Button kind="ghost" icon="logout" busy={leaving.busy} onclick={() => leaving.run(signOut)}>Keluar</Button></div>{/if}
			</div>
		</header>
		<nav aria-label="Menu utama">
			{#each shown as item, i (item.href)}
				{@render entry(item, i >= onPhone ? 'rest' : '')}
			{/each}
			{#if shown.length > onPhone}
				<button type="button" class="more" popovertarget="lainnya" aria-current={shown.slice(onPhone).some((item) => isActive(item.href)) ? 'page' : undefined}>
					<Icon name="more_vert" />Lainnya
				</button>
				<div id="lainnya" bind:this={more} popover>
					{#each shown.slice(onPhone) as item (item.href)}{@render entry(item, '', () => more?.hidePopover())}{/each}
				</div>
			{/if}
		</nav>
		<main class="aurora">
			{#if live.failure}
				<div class="failure">
					<Alert tone="danger" title={live.failure}>
						<Button kind="ghost" icon="refresh" onclick={live.reload}>Coba lagi</Button>
					</Alert>
				</div>
			{/if}
			{@render children()}
		</main>
	</div>
{:else}
	<p class="center muted" role="status">Memuat</p>
{/if}

<style>
	.center { display: grid; place-items: center; min-height: 100dvh; padding: var(--space-4); }
	.center .panel { width: min(400px, 100%); }
	.shell {
		display: grid;
		grid-template: 56px minmax(0, 1fr) / 240px minmax(0, 1fr);
		grid-template-areas: 'top top' 'nav main';
		height: 100dvh;
	}
	header {
		grid-area: top;
		/* What comes and goes on the right must not move the search field. */
		display: grid;
		grid-template-columns: 1fr minmax(0, 420px) 1fr;
		align-items: center;
		gap: var(--space-3);
		padding: 0 var(--space-4);
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}
	.home { justify-self: start; }
	.tools { grid-column: -2; justify-self: end; display: flex; align-items: center; gap: var(--space-3); }
	.offline { color: var(--warning); }
	.avatar {
		width: var(--control-sm);
		height: var(--control-sm);
		border: 0;
		background: var(--brand-subtle);
		color: var(--brand);
		font: 600 12px/1 var(--font-sans);
		cursor: pointer;
	}
	#akun {
		inset: 56px var(--space-4) auto auto;
		width: 280px;
		padding: var(--space-4);
		color: var(--text);
	}
	#akun:popover-open { display: flex; flex-direction: column; gap: var(--space-3); }
	nav {
		grid-area: nav;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		/* The desktop app puts its workspace picker over the foot of this menu. */
		padding: var(--space-4) 0 calc(var(--space-4) + var(--menu-foot, 0px));
		scroll-padding-bottom: var(--menu-foot, 0px);
		border-right: 1px solid var(--border);
		background: var(--surface);
		overflow: auto;
	}
	nav a,
	.more {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		height: var(--control-md);
		padding: 0 var(--space-3);
		border-left: 2px solid transparent;
		color: var(--text-secondary);
		font-weight: 500;
	}
	.more, #lainnya { display: none; }
	nav a:hover { background: var(--hover); }
	nav a[aria-current] { color: var(--text); border-color: var(--brand); background: var(--brand-subtle); }
	nav a[aria-current] :global(svg) { fill: var(--brand); }
	.shell > main { grid-area: main; overflow: auto; min-height: 0; }
	.failure { padding: var(--space-4) var(--space-6) 0; }

	@media (max-width: 800px) {
		.shell {
			grid-template: 56px minmax(0, 1fr) auto / minmax(0, 1fr);
			grid-template-areas: 'top' 'main' 'nav';
		}
		nav { flex-direction: row; padding: 0; border-right: 0; border-top: 1px solid var(--border); }
		nav > .rest { display: none; }
		.more { display: flex; border-width: 0; background: none; cursor: pointer; }
		.more[aria-current] { color: var(--text); border-top-color: var(--brand); background: var(--brand-subtle); }
		#lainnya { inset: auto 0 57px auto; width: 240px; margin: 0; padding: var(--space-2) 0; border: 1px solid var(--border); background: var(--surface); }
		#lainnya:popover-open { display: block; }
		nav > a,
		.more {
			flex: 1;
			flex-direction: column;
			justify-content: center;
			gap: 2px;
			height: 56px;
			padding: 0;
			border-left: 0;
			border: solid transparent;
			border-width: 2px 0 0;
			font: 500 12px/1.5 var(--font-sans);
			color: var(--text-secondary);
		}
		header { grid-template-columns: 1fr auto; }
		.offline, .finder { display: none; }
	}
</style>
