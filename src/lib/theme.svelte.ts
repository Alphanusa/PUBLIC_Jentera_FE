export type Mode = 'system' | 'light' | 'dark';
const key = 'jentera:mode';

function saved(): Mode {
	const value = document.documentElement.dataset.theme;
	return value === 'light' || value === 'dark' ? value : 'system';
}

let mode = $state<Mode>(saved());

function show(next: Mode) {
	mode = next;
	if (next === 'system') delete document.documentElement.dataset.theme;
	else document.documentElement.dataset.theme = next;
}

// Another tab, or another workspace in the desktop app, changed it.
addEventListener('storage', (event) => {
	if (event.key === key || event.key === null) show(event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system');
});

export const theme = {
	get mode() {
		return mode;
	},
	set mode(next: Mode) {
		show(next);
		try {
			if (next === 'system') localStorage.removeItem(key);
			else localStorage.setItem(key, next);
		} catch {
			// Storage can be blocked; the choice then lasts until the page is closed.
		}
	}
};
