import type { Connection, ConnectionAccessInput } from '../api/client';

export type Capability = ConnectionAccessInput['capabilities'][number];

/** The form behind both the consent page and "Ubah izin". */
export type AccessForm = {
	servers: 'all' | 'some';
	serverIds: Record<string, boolean>;
	folders: 'all' | 'some';
	/** The project folder of each server, also when it is changed later. */
	projectFolder: boolean;
	/** The others, one per line. */
	folderPaths: string;
	capabilities: Record<Capability, boolean>;
	accounts: 'all' | 'some';
	accountIds: Record<string, boolean>;
	mcps: 'all' | 'some';
	mcpIds: Record<string, boolean>;
	repos: 'all' | 'some';
	/** By OWNER/NAME, as GitHub calls them. */
	repoNames: Record<string, boolean>;
};

export const capabilityNames: Record<Capability, string> = { terminal: 'Terminal', files: 'File', agent: 'Codex dan Claude Code' };

/** Stands for the project folder of each server among the folders of an access. */
const projectFolder = 'project_folder';

/** Nothing is open until the user picks a server, so a quick press cannot give everything away. */
export function noAccess(): AccessForm {
	return {
		servers: 'some',
		serverIds: {},
		folders: 'some',
		projectFolder: true,
		folderPaths: '',
		capabilities: { terminal: true, files: true, agent: true },
		accounts: 'all',
		accountIds: {},
		mcps: 'some',
		mcpIds: {},
		repos: 'some',
		repoNames: {}
	};
}

const mark = (names: string[]) => Object.fromEntries(names.map((name) => [name, true]));
const marks = (items: { id: string }[]) => mark(items.map((item) => item.id));

export function fromAccess(access: Connection['access']): AccessForm {
	const has = (capability: Capability) => access.capabilities.includes(capability);
	return {
		servers: access.all_servers ? 'all' : 'some',
		serverIds: marks(access.servers),
		folders: access.folders.length ? 'some' : 'all',
		projectFolder: access.folders.includes(projectFolder),
		folderPaths: access.folders.filter((folder) => folder !== projectFolder).join('\n'),
		capabilities: { terminal: has('terminal'), files: has('files'), agent: has('agent') },
		accounts: access.all_accounts ? 'all' : 'some',
		accountIds: marks(access.accounts),
		mcps: access.all_mcps ? 'all' : 'some',
		// A Jentera that is older than this app does not send them.
		mcpIds: marks(access.mcps ?? []),
		repos: access.all_repos ? 'all' : 'some',
		repoNames: mark(access.repos ?? [])
	};
}

export const folderNames = (folders: string[]) => folders.map((folder) => (folder === projectFolder ? 'Folder project' : folder)).join(', ') || 'Semua folder';

export const mcpNames = (access: Connection['access']) => (access.all_mcps ? 'Semua MCP' : (access.mcps ?? []).map((m) => m.name).join(', ') || 'Tidak ada');

export const repoNames = (access: Connection['access']) => (access.all_repos ? 'Semua repo' : (access.repos ?? []).join(', ') || 'Tidak ada');

const paths = (form: AccessForm) => (form.folders === 'all' ? [] : form.folderPaths.split('\n').map((line) => line.trim()).filter(Boolean));

const picked = (marked: Record<string, boolean>) => Object.keys(marked).filter((id) => marked[id]);

export function toAccess(form: AccessForm): ConnectionAccessInput {
	const { terminal, files, agent } = form.capabilities;
	return {
		all_servers: form.servers === 'all',
		server_ids: form.servers === 'all' ? [] : picked(form.serverIds),
		folders: [...(form.folders === 'some' && form.projectFolder ? [projectFolder] : []), ...paths(form)],
		// Agents run in a terminal, so one cannot be allowed without the other.
		capabilities: [...(terminal ? ['terminal' as const] : []), ...(files ? ['files' as const] : []), ...(terminal && agent ? ['agent' as const] : [])],
		all_accounts: form.accounts === 'all',
		account_ids: form.accounts === 'all' ? [] : picked(form.accountIds),
		all_mcps: form.mcps === 'all',
		mcp_ids: form.mcps === 'all' ? [] : picked(form.mcpIds),
		all_repos: form.repos === 'all',
		repos: form.repos === 'all' ? [] : picked(form.repoNames)
	};
}

/** What still has to be filled in, or undefined when the form can be sent. */
export function accessProblem(form: AccessForm): string | undefined {
	const access = toAccess(form);
	if (!access.all_servers && !access.server_ids.length) return 'Pilih minimal satu server';
	if (!access.capabilities.length) return 'Pilih minimal satu hal yang boleh dilakukan';
	// Without any the access would be to all of them.
	if (form.folders === 'some' && !access.folders.length) return 'Pilih folder project atau isi minimal satu folder';
	if (paths(form).some((folder) => !folder.startsWith('/'))) return 'Setiap folder harus path lengkap, diawali /';
	if (access.folders.length > 20) return 'Paling banyak 20 folder';
	if (access.capabilities.includes('agent') && !access.all_accounts && !access.account_ids?.length) return 'Pilih minimal satu profil AI';
}
