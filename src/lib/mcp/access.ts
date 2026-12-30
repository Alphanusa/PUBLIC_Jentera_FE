import type { Connection, ConnectionAccessInput } from '../api/client';

export type Capability = ConnectionAccessInput['capabilities'][number];

/** The form behind both the consent page and "Ubah izin". */
export type AccessForm = {
	servers: 'all' | 'some';
	serverIds: Record<string, boolean>;
	/** One folder per line. Empty allows every folder. */
	folders: string;
	capabilities: Record<Capability, boolean>;
	accounts: 'all' | 'some';
	accountIds: Record<string, boolean>;
};

export const capabilityNames: Record<Capability, string> = { terminal: 'Terminal', files: 'File', agent: 'Codex dan Claude Code' };

/** Nothing is open until the user picks a server, so a quick press cannot give everything away. */
export function noAccess(): AccessForm {
	return {
		servers: 'some',
		serverIds: {},
		folders: '',
		capabilities: { terminal: true, files: true, agent: true },
		accounts: 'all',
		accountIds: {}
	};
}

const marks = (items: { id: string }[]) => Object.fromEntries(items.map((item) => [item.id, true]));

export function fromAccess(access: Connection['access']): AccessForm {
	const has = (capability: Capability) => access.capabilities.includes(capability);
	return {
		servers: access.all_servers ? 'all' : 'some',
		serverIds: marks(access.servers),
		folders: access.folders.join('\n'),
		capabilities: { terminal: has('terminal'), files: has('files'), agent: has('agent') },
		accounts: access.all_accounts ? 'all' : 'some',
		accountIds: marks(access.accounts)
	};
}

const picked = (marked: Record<string, boolean>) => Object.keys(marked).filter((id) => marked[id]);

export function toAccess(form: AccessForm): ConnectionAccessInput {
	const { terminal, files, agent } = form.capabilities;
	return {
		all_servers: form.servers === 'all',
		server_ids: form.servers === 'all' ? [] : picked(form.serverIds),
		folders: form.folders.split('\n').map((line) => line.trim()).filter(Boolean),
		// Agents run in a terminal, so one cannot be allowed without the other.
		capabilities: [...(terminal ? ['terminal' as const] : []), ...(files ? ['files' as const] : []), ...(terminal && agent ? ['agent' as const] : [])],
		all_accounts: form.accounts === 'all',
		account_ids: form.accounts === 'all' ? [] : picked(form.accountIds)
	};
}

/** What still has to be filled in, or undefined when the form can be sent. */
export function accessProblem(form: AccessForm): string | undefined {
	const access = toAccess(form);
	if (!access.all_servers && !access.server_ids.length) return 'Pilih minimal satu server';
	if (!access.capabilities.length) return 'Pilih minimal satu hal yang boleh dilakukan';
	if (access.folders.some((folder) => !folder.startsWith('/'))) return 'Setiap folder harus path lengkap, diawali /';
	if (access.folders.length > 20) return 'Paling banyak 20 folder';
	if (access.capabilities.includes('agent') && !access.all_accounts && !access.account_ids?.length) return 'Pilih minimal satu profil AI';
}
