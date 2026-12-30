import { ApiError, messageOf } from './api/client';

/** Runs one request at a time and keeps what the screen needs: busy, error, and field errors. */
export class Action {
	busy = $state(false);
	error = $state<string>();
	code = $state<string>();
	fields = $state<Record<string, string>>({});

	async run(work: () => Promise<void>): Promise<boolean> {
		if (this.busy) return false;
		this.busy = true;
		this.error = this.code = undefined;
		this.fields = {};
		try {
			await work();
			return true;
		} catch (error) {
			this.error = messageOf(error);
			if (error instanceof ApiError) {
				this.code = error.code;
				this.fields = error.fields;
			}
			return false;
		} finally {
			this.busy = false;
		}
	}
}
