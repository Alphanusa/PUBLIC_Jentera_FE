import { ApiError } from './api/client';

/** Asks the desktop app around these screens for something that only it can do. */
export async function askApp<T = unknown>(method: string, address: string, body?: object): Promise<T> {
	let response: Response;
	try {
		response = await fetch(address, { method, body: body && JSON.stringify(body) });
	} catch {
		throw new ApiError(0, 'network', 'Aplikasi tidak menjawab. Tutup lalu buka lagi.');
	}
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new ApiError(response.status, data.error ?? 'unknown', data.message ?? 'Terjadi kesalahan di aplikasi.');
	return data;
}
