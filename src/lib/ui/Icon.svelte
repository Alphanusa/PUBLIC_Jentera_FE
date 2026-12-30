<script lang="ts">
	import { icons, type IconName } from './icons';

	let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<!-- The markup comes from the icon package at build time, never from data. -->
<span aria-hidden="true" style:width="{size}px" style:height="{size}px">{@html icons[name]}</span>

<style>
	span {
		display: inline-flex;
		flex: none;
	}
	span :global(svg) {
		width: 100%;
		height: 100%;
		fill: currentColor;
	}
</style>
