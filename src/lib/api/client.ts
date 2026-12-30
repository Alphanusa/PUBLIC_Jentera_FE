import createClient from 'openapi-fetch';
import { connection } from '../connection';
import type { components, paths } from './schema';

type Schemas = components['schemas'];
export type Me = Schemas['MeResponse']['data'];
export type Server = Schemas['Server'];
export type HostKey = Schemas['HostKey'];
export type Enrollment = Schemas['EnrollmentCommand'];
export type Session = Schemas['Session'];
export type Approval = Schemas['Approval'];
export type ApprovalRule = Schemas['ApprovalRule'];
export type AuditEvent = Schemas['AuditEvent'];
export type SudoConfirmation = Schemas['SudoConfirmation'];
export type Environment = Schemas['Environment'];

export class ApiError extends Error {
	constructor(
		readonly status: number,
		/** The fixed code from the backend, or `network` when no answer arrived. */
		readonly code: string,
		message: string,
		readonly fields: Record<string, string> = {},
		readonly data?: unknown
	) {
		super(message);
	}
}

/** Called on `401`, and on `403 forbidden` because the user's permissions may have changed. */
let onDenied: (code: 'unauthenticated' | 'forbidden') => void = () => {};
export function handleDenied(handler: typeof onDenied) {
	onDenied = handler;
}

let clockOffset = 0;
/** Current time on Jentera's clock, so expiry is right even when the browser's clock is not. */
export function serverNow(): number {
	return Date.now() + clockOffset;
}

export const api = createClient<paths>({ baseUrl: connection.address });
api.use({
	onResponse({ response }) {
		const date = Date.parse(response.headers.get('date') ?? '');
		// The header has whole seconds; smaller differences are only rounding and latency.
		if (!Number.isNaN(date)) {
			const offset = date - Date.now();
			clockOffset = Math.abs(offset) > 2000 ? offset : 0;
		}
	}
});

const rules: Record<string, string> = {
	required: 'Wajib diisi',
	max: 'Terlalu panjang atau terlalu besar',
	min: 'Terlalu pendek atau terlalu kecil'
};

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Returns the answer body, or throws an ApiError with a message fit for the screen. */
export async function call<T>(request: Promise<Result<T>>): Promise<T> {
	let result: Result<T>;
	try {
		result = await request;
	} catch {
		throw new ApiError(0, 'network', 'Jentera tidak bisa dihubungi. Cek koneksimu, lalu coba lagi.');
	}
	if (result.response.ok && result.data !== undefined) return result.data;

	const body = (typeof result.error === 'object' && result.error ? result.error : {}) as Partial<
		Schemas['Error']
	>;
	const { status } = result.response;
	const code = body.error ?? 'unknown';
	if (status === 401) onDenied('unauthenticated');
	else if (code === 'forbidden') onDenied('forbidden');
	let message = body.message ?? `Jentera menjawab dengan error ${status}.`;
	if (body.request_id) message += ` ID permintaan: ${body.request_id}`;
	throw new ApiError(
		status,
		code,
		message,
		Object.fromEntries((body.errors ?? []).map((e) => [e.field, rules[e.rule] ?? 'Isian tidak valid'])),
		body.data
	);
}

export function messageOf(error: unknown): string {
	return error instanceof ApiError ? error.message : 'Terjadi kesalahan di aplikasi. Muat ulang halaman.';
}
