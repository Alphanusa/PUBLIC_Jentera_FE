<script lang="ts">
	import { FitAddon } from '@xterm/addon-fit';
	import { WebglAddon } from '@xterm/addon-webgl';
	import { Terminal } from '@xterm/xterm';
	import '@xterm/xterm/css/xterm.css';

	type Size = { cols: number; rows: number };
	type Props = {
		/** Whether keystrokes go to the server. Observers can only look and scroll. */
		canType: boolean;
		/** The size of the remote terminal, which an observer follows instead of changing. */
		remote?: Size;
		label: string;
		oninput: (data: string) => void;
		onresize: (size: Size) => void;
	};
	let { canType, remote, label, oninput, onresize }: Props = $props();

	let term: Terminal | undefined = $state.raw();
	let fit: FitAddon | undefined;
	let replaying = 0;

	/**
	 * Replayed output may hold old terminal queries. xterm.js answers those as if typed, so
	 * nothing it produces while the replay is being parsed may reach the server.
	 */
	export function write(data: string | Uint8Array, replay = false) {
		if (!term) return;
		if (!replay) return term.write(data);
		replaying++;
		term.write(data, () => replaying--);
	}

	export function reset() {
		term?.reset();
	}

	/** Changes the size once everything written before it has been shown. */
	export function resize({ cols, rows }: Size) {
		term?.write('', () => term?.resize(cols, rows));
	}

	export function focus() {
		term?.focus();
	}

	function theme() {
		const css = getComputedStyle(document.documentElement);
		const token = (name: string) => css.getPropertyValue(`--${name}`).trim();
		return {
			background: token('bg'),
			foreground: token('text'),
			cursor: token('brand'),
			cursorAccent: token('bg'),
			selectionBackground: token('brand-subtle'),
			black: token('text-inverse'),
			red: token('danger'),
			green: token('success'),
			yellow: token('warning'),
			blue: token('info'),
			magenta: token('info'),
			cyan: token('brand'),
			white: token('text-secondary'),
			brightBlack: token('text-muted'),
			brightRed: token('danger'),
			brightGreen: token('success'),
			brightYellow: token('warning'),
			brightBlue: token('info'),
			brightMagenta: token('info'),
			brightCyan: token('brand-hover'),
			brightWhite: token('text')
		};
	}

	function mount(node: HTMLElement) {
		const instance = new Terminal({
			fontFamily: "'Kode Mono Variable', monospace",
			fontSize: 13,
			lineHeight: 1.4,
			scrollback: 10_000,
			theme: theme(),
			// Programs pick colors for a dark screen, and some of those pairs cannot be read on a light one.
			minimumContrastRatio: 4.5,
			// Links come from untrusted output, so they are never opened.
			linkHandler: { activate: () => {} }
		});
		fit = new FitAddon();
		instance.loadAddon(fit);
		instance.open(node);
		try {
			// Draws box characters itself, so borders in Codex and Claude Code connect.
			const webgl = new WebglAddon();
			webgl.onContextLoss(() => webgl.dispose());
			instance.loadAddon(webgl);
		} catch {
			// Without WebGL the DOM renderer stays in use.
		}
		instance.onData((data) => {
			if (canType && replaying === 0) oninput(data);
		});
		instance.onResize((size) => {
			if (canType) onresize(size);
		});
		term = instance;

		const sizes = new ResizeObserver(() => {
			if (canType) fit?.fit();
		});
		sizes.observe(node);
		const repaint = () => (instance.options.theme = theme());
		const mode = new MutationObserver(repaint);
		mode.observe(document.documentElement, { attributeFilter: ['data-theme'] });
		const system = matchMedia('(prefers-color-scheme: dark)');
		system.addEventListener('change', repaint);

		return () => {
			system.removeEventListener('change', repaint);
			mode.disconnect();
			sizes.disconnect();
			term = undefined;
			instance.dispose();
		};
	}

	$effect(() => {
		if (!term) return;
		term.options.disableStdin = !canType;
		term.options.cursorBlink = canType;
		if (canType) {
			fit?.fit();
			onresize({ cols: term.cols, rows: term.rows });
		} else if (remote) {
			term.resize(remote.cols, remote.rows);
		}
	});
</script>

<div class="terminal" role="region" aria-label={label} {@attach mount}></div>

<style>
	.terminal {
		flex: 1;
		min-height: 0;
		min-width: 0;
		overflow: auto;
		background: var(--bg);
	}
	/* FitAddon only leaves room for padding that is on this element. */
	.terminal > :global(.xterm) { padding: var(--space-3) var(--space-4); }
	/* xterm.js 6 scrolls another element, so this one only shows a black frame and an empty scrollbar. */
	.terminal :global(.xterm-viewport) { background: none; overflow: hidden; }
</style>
