import { api, ApiError, call, messageOf, raw, type Upload } from '../api/client';
import { join, parent } from './path';

export type UploadState = 'waiting' | 'sending' | 'retrying' | 'done' | 'exists' | 'failed';

/** How long to keep trying while Jentera or the server cannot be reached, in milliseconds. */
const patience = 10 * 60_000;

class Item {
	state = $state<UploadState>('waiting');
	sent = $state(0);
	error = $state<string>();
	remote?: Upload;
	overwrite = false;
	cancelled = false;
	readonly key = crypto.randomUUID();
	readonly path: string;

	constructor(
		readonly server: string,
		folder: string,
		readonly file: File
	) {
		this.path = join(folder, file.name);
	}

	get active() {
		return this.state === 'waiting' || this.state === 'sending' || this.state === 'retrying';
	}
}
export type UploadItem = Item;

let items = $state.raw<Item[]>([]);
let running = false;
const listeners = new Set<(server: string, folder: string) => void>();

const temporary = (error: unknown) =>
	error instanceof ApiError && (error.status === 0 || error.status >= 502 || error.code === 'server_not_connected');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function send(item: Item) {
	const { file } = item;
	if (!item.remote) {
		const params = { path: { id: item.server } };
		const body = { path: item.path, size: file.size, overwrite: item.overwrite };
		item.remote = (await call(api.POST('/v1/servers/{id}/uploads', { params, body }))).data;
	}
	const { id, chunk_size } = item.remote;
	const path = { id };
	while (item.sent < file.size && !item.cancelled) {
		const chunk = file.slice(item.sent, item.sent + chunk_size);
		try {
			const { data } = await call(
				api.PUT('/v1/uploads/{id}', { params: { path, query: { offset: item.sent } }, body: chunk as unknown as string, ...raw })
			);
			item.sent = data.received;
		} catch (error) {
			if (!(error instanceof ApiError) || error.code !== 'upload_offset') throw error;
			item.sent = (error.data as Upload).received;
		}
		item.state = 'sending';
	}
	if (!item.cancelled) await call(api.POST('/v1/uploads/{id}/complete', { params: { path } }));
}

async function run(item: Item) {
	item.state = 'sending';
	item.error = undefined;
	let failingSince = 0;
	let lastSent = item.sent;
	for (let pause = 1000; !item.cancelled; pause = Math.min(30_000, pause * 2)) {
		try {
			// An answer can get lost after its part arrived, so ask where to continue.
			if (item.remote && failingSince) {
				item.sent = (await call(api.GET('/v1/uploads/{id}', { params: { path: { id: item.remote.id } } }))).data.received;
			}
			await send(item);
			if (item.cancelled) return;
			item.state = 'done';
			for (const listener of listeners) listener(item.server, parent(item.path));
			return;
		} catch (error) {
			if (item.cancelled) return;
			if (item.sent > lastSent) {
				lastSent = item.sent;
				failingSince = 0;
				pause = 1000;
			}
			failingSince ||= Date.now();
			if (temporary(error) && Date.now() - failingSince < patience) {
				item.state = 'retrying';
				await wait(pause);
				continue;
			}
			item.state = error instanceof ApiError && error.code === 'file_exists' ? 'exists' : 'failed';
			item.error = messageOf(error);
			return;
		}
	}
}

/** One file at a time: the connection to a server is shared with its terminals. */
async function work() {
	if (running) return;
	running = true;
	for (let item; (item = items.find((i) => i.state === 'waiting')); ) await run(item);
	running = false;
}

async function discard(item: Item) {
	const { remote } = item;
	item.remote = undefined;
	item.sent = 0;
	// The backend also removes a silent upload by itself after an hour.
	if (remote) await call(api.DELETE('/v1/uploads/{id}', { params: { path: { id: remote.id } } })).catch(() => {});
}

/** Uploads live outside the page, so they continue while the user looks at something else. */
export const uploads = {
	get items() {
		return items;
	},
	get busy() {
		return items.some((item) => item.active);
	},
	add(server: string, folder: string, files: Iterable<File>) {
		items = [...items, ...[...files].map((file) => new Item(server, folder, file))];
		void work();
	},
	async retry(item: Item, overwrite = false) {
		await discard(item);
		item.overwrite = overwrite;
		item.state = 'waiting';
		void work();
	},
	remove(item: Item) {
		item.cancelled = true;
		items = items.filter((other) => other !== item);
		if (item.state !== 'done') void discard(item);
	},
	ondone(listener: (server: string, folder: string) => void) {
		listeners.add(listener);
		return () => void listeners.delete(listener);
	}
};
