import { goto } from '$app/navigation';
import { api, call } from '../api/client';
import { live } from '../live.svelte';

/** Opens an ordinary SSH terminal on a server and goes to it. */
export async function openTerminal(options: {
	server_id: string;
	name?: string;
	purpose?: string;
	working_directory?: string;
}) {
	const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
	const { data } = await call(
		api.POST('/v1/sessions', { body: { ...options, name: options.name || `Terminal ${time}` } })
	);
	live.put.session(data);
	await goto(`/sesi/${data.id}`);
}
