let ids = $state<string[]>([]);

/** Open terminal tabs. A tab only shows a session: closing it leaves the terminal running. */
export const tabs = {
	get ids(): readonly string[] {
		return ids;
	},
	open(id: string) {
		if (!ids.includes(id)) ids.push(id);
	},
	/** Closes a tab and returns the neighbour to show instead, if any. */
	close(id: string): string | undefined {
		const at = ids.indexOf(id);
		if (at === -1) return ids.at(-1);
		ids.splice(at, 1);
		return ids[Math.min(at, ids.length - 1)];
	}
};
