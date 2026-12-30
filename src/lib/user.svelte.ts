import { goto } from '$app/navigation';
import { page } from '$app/state';
import { api, ApiError, call, handleDenied, type Me } from './api/client';
import { connection } from './connection';
import { allows, type Permission } from './permissions';

let me = $state.raw<Me>();

export const user = {
	get me() {
		return me;
	},
	/** The Lokal workspace of the desktop app: one user, who never signs in or out. */
	get local() {
		return !!me?.local;
	},
	/** Shapes the screen only. The backend checks every request again. */
	can(permission: Permission): boolean {
		return !!me && allows(me.permissions, permission);
	}
};

/** Reads the user again. False means they are signed out, so nothing should be retried. */
export async function refreshUser(): Promise<boolean> {
	try {
		me = (await call(api.GET('/v1/auth/me'))).data;
		return true;
	} catch (error) {
		if (error instanceof ApiError && error.status === 401) return false;
		throw error;
	}
}

/** For sockets: keep retrying while Jentera is unreachable, stop once signed out. */
export function stillSignedIn(): Promise<boolean> {
	return refreshUser().catch(() => true);
}

export function signIn(returnTo: string) {
	connection.leave(`/v1/auth/login?${new URLSearchParams({ return_to: returnTo })}`);
}

export async function signOut() {
	const { data } = await call(api.POST('/v1/auth/logout'));
	if (data.logout_url) connection.leave(data.logout_url);
	else location.assign('/masuk');
}

export function toSignIn() {
	me = undefined;
	if (page.url.pathname === '/masuk') return;
	const back = page.url.pathname + page.url.search;
	void goto(`/masuk?${new URLSearchParams({ return_to: back })}`, { replace: true });
}

handleDenied((code) => {
	if (code === 'unauthenticated') toSignIn();
	else void stillSignedIn();
});
