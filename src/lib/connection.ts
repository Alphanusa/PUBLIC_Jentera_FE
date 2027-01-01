/**
 * The only place that knows where Jentera runs and how to reach it. The web app talks to the
 * origin that served it. The desktop app replaces this file to reach a chosen Jentera server or
 * its own local engine. Screens keep using the same API contract.
 */
export const connection = {
	/** Base address of the API, which the paths in the contract are added to. */
	address: '/',

	socket(path: string): WebSocket {
		const url = resolve(path);
		url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
		return new WebSocket(url);
	},

	/** The full address of a path, for people to copy into another program. */
	url: (path: string) => resolve(path).href,

	/** Saves an answer of the API as a file, without leaving the page when it fails. */
	download(path: string) {
		const link = document.createElement('a');
		link.href = resolve(path).href;
		link.download = '';
		link.click();
	},

	/**
	 * Where the desktop app opens files of servers in an editor on this computer, or undefined in
	 * a browser, which cannot do that.
	 */
	get editor() {
		return document.querySelector<HTMLMetaElement>('meta[name="jentera-editor"]')?.content;
	},

	/** Leaves the app for a page of the backend or of Logto, which later returns the user here. */
	leave(target: string) {
		location.assign(resolve(target));
	}
};

function resolve(target: string): URL {
	return new URL(target, new URL(connection.address, location.href));
}
