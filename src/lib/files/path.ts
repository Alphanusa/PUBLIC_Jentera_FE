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

/** "rwxr-xr-x" for 0o755. */
export function modeText(mode: number): string {
	return [6, 3, 0]
		.map((shift) => {
			const bits = (mode >> shift) & 7;
			return (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (bits & 1 ? 'x' : '-');
		})
		.join('');
}
