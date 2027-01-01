import { askApp } from '../app';
import { connection } from '../connection';

export type OutsideState = 'open' | 'saving' | 'saved' | 'retrying' | 'changed' | 'failed';
/** A file of a server that is open in an editor on this computer. The desktop app sends every save to the server. */
export type OutsideFile = {
	id: string;
	/** The id of the server, or `skill:` and the id of a skill. */
	server: string;
	path: string;
	state: OutsideState;
	/** Why the last save is not on the server, as a code and as a sentence. */
	code: string;
	error: string;
	saved_at: string | null;
};
type Answer = { editor: string; edits: OutsideFile[] };

let answer = $state.raw<Answer>({ editor: '', edits: [] });
let latest = 0;

async function ask(method: string, path = '', body?: object) {
	const current = ++latest;
	const data = await askApp<Answer>(method, `${connection.editor}${path}`, body);
	// An older answer must not undo what a newer one shows.
	if (current === latest) answer = data;
}

/** Files that are open in an editor on this computer, which only the desktop app can do. */
export const outside = {
	get available() {
		return !!connection.editor;
	},
	/** The name of the editor. */
	get editor() {
		return answer.editor || 'editor lain';
	},
	get files() {
		return answer.edits;
	},
	open: (server: string, path: string) => ask('POST', '', { server, path }),
	act: (file: OutsideFile, action: 'save' | 'overwrite' | 'reload') => ask('POST', `/${file.id}`, { action }),
	/** Deletes the copy here. Fails with `unsent` when the last change is not on the server, unless that may get lost. */
	finish: (file: OutsideFile, discard = false) => ask('DELETE', `/${file.id}${discard ? '?discard' : ''}`),
	/** Keeps `files` up to date until the returned function is called. */
	watch() {
		const look = () => void (document.hidden || ask('GET').catch(() => {}));
		look();
		const timer = setInterval(look, 1500);
		return () => clearInterval(timer);
	}
};
