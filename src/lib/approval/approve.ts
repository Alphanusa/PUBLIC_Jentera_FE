import { api, ApiError, call, type Approval } from '../api/client';
import { connection } from '../connection';

/** The address to verify at, when the backend asks for a fresh confirmation in Logto. */
export function confirmationUrl(error: unknown): string | undefined {
	if (!(error instanceof ApiError) || error.code !== 'confirmation_required') return;
	const url = (error.data as { confirmation_url?: unknown } | undefined)?.confirmation_url;
	if (typeof url !== 'string' || !/^https?:\/\//.test(url)) return;
	return url;
}

/**
 * Approves a request. Resolves to undefined when the browser is on its way to Logto: the backend
 * then approves by itself after the verification and returns the user to /izin.
 */
export async function approve(id: string, always: boolean): Promise<Approval | undefined> {
	try {
		const body = { always, return_to: '/izin' };
		return (await call(api.POST('/v1/approvals/{id}/approve', { params: { path: { id } }, body }))).data;
	} catch (error) {
		const url = confirmationUrl(error);
		if (!url) throw error;
		connection.leave(url);
	}
}

export async function deny(id: string): Promise<Approval> {
	return (await call(api.POST('/v1/approvals/{id}/deny', { params: { path: { id } } }))).data;
}

/** All sessions share one OS user, so the session is a hint and never proof. */
export function sessionLabel(approval: Approval): string {
	return approval.session_check === 'match' ? 'Sesi' : 'Mengaku dari sesi';
}

/** Results the backend adds to the address after a confirmation. */
export const confirmationResults: Record<string, string> = {
	confirmation_failed: 'Verifikasi gagal. Coba lagi.',
	confirmation_cancelled: 'Verifikasi dibatalkan.',
	confirmation_expired: 'Waktu verifikasi habis. Coba lagi.',
	confirmation_unsupported: 'Logto tidak mendukung verifikasi ulang ini. Cek versi dan pengaturan Logto.',
	already_decided: 'Permintaan ini sudah dijawab lebih dulu.',
	sudo_held: 'Izin sudo server ini sedang ditahan karena pemeriksaan keamanan file tidak lolos.',
	forbidden: 'Akunmu tidak punya izin untuk tindakan ini.',
	provider_unavailable: 'Logto tidak bisa dihubungi. Coba lagi sebentar lagi.'
};
