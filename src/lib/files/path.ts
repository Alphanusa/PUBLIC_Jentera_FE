/** Paths on the server are absolute. A Windows path reaches Jentera with `/` too, as SFTP does. */
export function join(folder: string, name: string): string {
	return folder.endsWith('/') ? folder + name : `${folder}/${name}`;
}

export function parent(path: string): string {
	return path.slice(0, path.lastIndexOf('/')) || '/';
}

export function base(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

/** Every folder from the root down to `path`, for the breadcrumb. */
export function crumbs(path: string): { name: string; path: string }[] {
	const parts = path.split('/').filter(Boolean);
	return [
		{ name: '/', path: '/' },
		...parts.map((name, i) => ({ name, path: `/${parts.slice(0, i + 1).join('/')}` }))
	];
}

/** Why a file name cannot be used, or undefined when it can. */
export function nameProblem(name: string): string | undefined {
	if (!name) return 'Wajib diisi';
	if (name === '.' || name === '..') return 'Nama ini tidak bisa dipakai';
	if (name.includes('/') || name.includes('\0')) return 'Nama tidak boleh memuat /';
}

/** "rwxr-xr-x" for "0755". */
export function modeText(octal: string): string {
	const mode = parseInt(octal, 8);
	return [6, 3, 0]
		.map((shift) => {
			const bits = (mode >> shift) & 7;
			return (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (bits & 1 ? 'x' : '-');
		})
		.join('');
}

/** The address of a folder, or of a file inside it, in Jentera. */
export function fileHref(server: string, path = '', open?: string): string {
	return `/file?${new URLSearchParams({ server, ...(path && { path }), ...(open && { buka: open }) })}`;
}

/**
 * Text that an editor can hold and give back byte for byte, or undefined for anything else.
 * A text field only knows \n, so a file that mixes line endings cannot be edited safely.
 */
export function readText(bytes: ArrayBuffer): { text: string; eol: '\n' | '\r\n' | 'mixed' } | undefined {
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
	} catch {
		return;
	}
	if (text.includes('\0')) return;
	const windows = text.split('\r\n').length - 1;
	const all = text.split(/\r\n|\r|\n/).length - 1;
	const unix = text.split('\n').length - 1 - windows;
	const eol = all === unix ? '\n' : all === windows ? '\r\n' : 'mixed';
	return { text: text.replace(/\r\n?/g, '\n'), eol };
}

/** The bytes to save for text that `readText` gave out. */
export function writeText(text: string, eol: '\n' | '\r\n'): Blob {
	return new Blob([eol === '\n' ? text : text.replaceAll('\n', '\r\n')]);
}
