export const periods = [
	{ value: '1', label: 'Hari ini' },
	{ value: '7', label: '7 hari terakhir' },
	{ value: '30', label: '30 hari terakhir' },
	{ value: '', label: 'Semua waktu' }
];

/** The start of the day in the user's own time zone, `days` days counting today. */
export function since(days: string): string | undefined {
	if (!days) return undefined;
	const date = new Date();
	date.setHours(0, 0, 0, 0);
	date.setDate(date.getDate() - (Number(days) - 1));
	return date.toISOString();
}
