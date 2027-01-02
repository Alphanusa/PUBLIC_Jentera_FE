import type { Server } from '../api/client';

export type ServerForm = {
	name: string;
	host: string;
	port: string;
	username: string;
	/** What the server is for. The AI reads it. */
	description: string;
	/** Where AI puts its work. Only for a server that exists; a computer has its own setting. */
	projectFolder?: string;
	/** How many heavy commands may run at once, empty for any number. Only for a server that exists, and not for Windows. */
	heavyLimit?: string;
};

export const blank: ServerForm = {
	name: '',
	host: '',
	port: '22',
	username: 'jentera',
	description: ''
};

export function fromServer(server: Server): ServerForm {
	return {
		name: server.name,
		host: server.host,
		port: String(server.port),
		username: server.username,
		description: server.description,
		projectFolder: server.agent ? undefined : server.project_folder,
		heavyLimit: server.platform === 'windows' ? undefined : String(server.heavy_limit || '')
	};
}

/** Checks what the browser can know. The backend validates everything again. */
export function check(form: ServerForm, computer = false): Record<string, string> {
	const errors: Record<string, string> = {};
	if (!form.name.trim()) errors.name = 'Wajib diisi';
	if (!/^\d*$/.test(form.heavyLimit?.trim() ?? '') || Number(form.heavyLimit) > 20) errors.heavyLimit = 'Isi 1 sampai 20, atau kosongkan';
	// A PC reaches out to Jentera itself, so it has no address to fill in.
	if (computer) return errors;
	const host = form.host.trim();
	if (!host) errors.host = 'Wajib diisi';
	else if (/[\s/@]/.test(host)) errors.host = 'Isi alamatnya saja, tanpa user atau http://';
	if (!/^\d+$/.test(form.port) || +form.port < 1 || +form.port > 65535) errors.port = 'Isi 1 sampai 65535';
	if (form.projectFolder?.trim() && !/^~?\//.test(form.projectFolder.trim())) errors.projectFolder = 'Path lengkap, diawali / atau ~/';
	if (form.username === 'root') errors.username = 'Jangan pakai root';
	else if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(form.username))
		errors.username = 'Huruf kecil, angka, - atau _, diawali huruf';
	return errors;
}
