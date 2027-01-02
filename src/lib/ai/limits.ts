import { api, call, type AIAccount } from '#lib/api/client.ts';
import { live } from '#lib/live.svelte.ts';

const windows = { five_hour: '5 jam', seven_day: '7 hari' };

/** How much of one limit of an account is used, as its provider last said. */
export type Limit = {
	window: keyof typeof windows;
	/** Of a limit for one model only. */
	model?: string;
	label: string;
	/** In percent. Not known once the limit was reset after the last look. */
	used?: number;
	resets_at: string | null;
	high: boolean;
};

export function limitsOf(account: Pick<AIAccount, 'limits'>, now: number): Limit[] {
	if (!account.limits) return [];
	const groups = [{ name: undefined, ...account.limits }, ...(account.limits.models ?? [])];
	return groups.flatMap((group) =>
		(['five_hour', 'seven_day'] as const).flatMap((window) => {
			const limit = group[window];
			if (!limit) return [];
			const reset = limit.resets_at !== null && Date.parse(limit.resets_at) <= now;
			const used = reset ? undefined : Math.round(limit.used_percent);
			return [{
				window, model: group.name, label: group.name ? `${group.name}, ${windows[window]}` : windows[window],
				used, resets_at: reset ? null : limit.resets_at, high: (used ?? 0) >= 80
			}];
		})
	);
}

/** The limit that an account reaches first. */
export const tightest = (limits: Limit[]) => limits.toSorted((a, b) => (b.used ?? -1) - (a.used ?? -1)).find((l) => l.used !== undefined);

export const noLimits = (account: AIAccount) => (account.kind === 'api_key' ? 'Tidak ada limit langganan' : 'Belum diketahui');

/** Asks the programs on the servers again who is logged in and how much of the limits is used. */
export async function checkAccounts(accounts: AIAccount[]) {
	const answers = accounts.map((a) => call(api.POST('/v1/ai/accounts/{id}/check', { params: { path: { id: a.id } } })));
	for (const { data } of await Promise.all(answers)) live.put.account(data);
}

const old = 10 * 60_000;
/** Whether a server could tell more about the account than what was seen a while ago. */
export function isOld(account: Pick<AIAccount, 'servers'>, now: number): boolean {
	const reachable = account.servers.filter((s) => s.status !== 'disconnected');
	return reachable.length > 0 && reachable.every((s) => !s.checked_at || now - Date.parse(s.checked_at) > old);
}
