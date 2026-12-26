import type { LogEntry } from './storage';
import { formatDistance, toKm, type DistanceUnit } from './units';

// Spreadsheets run cells that start with one of these characters as formulas.
const FORMULA_START = /^[=+\-@\t\r]/;
const ESCAPED_FORMULA_START = /^'(?=[=+\-@\t\r])/;

function escapeNote(note: string): string {
	const safe = FORMULA_START.test(note) ? `'${note}` : note;
	return `"${safe.replace(/"/g, '""')}"`;
}

/** Returns the date as YYYY-MM-DD, or null if it is not a real date. */
function toIsoDate(text: string): string | null {
	const iso = /^\d{4}-\d{2}-\d{2}$/.test(text);
	const parsed = new Date(iso ? `${text}T00:00:00Z` : text);
	if (Number.isNaN(parsed.getTime())) return null;
	// Rejects dates that JavaScript rolls over, such as February 30.
	if (iso) return parsed.toISOString().startsWith(text) ? text : null;

	const month = String(parsed.getMonth() + 1).padStart(2, '0');
	const day = String(parsed.getDate()).padStart(2, '0');
	return `${parsed.getFullYear()}-${month}-${day}`;
}

/**
 * Converts log entries to CSV format
 * @param logs - Array of log entries
 * @param unit - Unit to use for distance ('km' or 'miles')
 * @returns CSV string
 */
export function convertToCSV(logs: LogEntry[], unit: DistanceUnit = 'km'): string {
	// CSV Header
	const headers = ['Date', `Distance (${unit})`, 'Note'];
	const rows = [headers.join(',')];

	// Sort logs by date (oldest first)
	const sortedLogs = [...logs].sort((a, b) => a.date.localeCompare(b.date));

	// Add data rows
	for (const log of sortedLogs) {
		const distance = formatDistance(log.distance, unit, 2);
		const note = log.note ? escapeNote(log.note) : '';
		rows.push([log.date, distance, note].join(','));
	}

	return rows.join('\n');
}

/**
 * Triggers a download of the CSV file
 * @param csvContent - CSV string content
 * @param filename - Name of the file to download
 */
export function downloadCSV(csvContent: string, filename: string = 'journey-log.csv'): void {
	const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
	const link = document.createElement('a');
	const url = URL.createObjectURL(blob);

	link.setAttribute('href', url);
	link.setAttribute('download', filename);
	link.style.visibility = 'hidden';

	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);

	// Clean up the URL object
	URL.revokeObjectURL(url);
}

/**
 * Splits a CSV line into fields, handling quoted strings correctly.
 * Example: 'a,"b,c",d' -> ['a', 'b,c', 'd']
 */
function splitCSVLine(line: string): string[] {
	const result: string[] = [];
	let start = 0;
	let inQuotes = false;

	for (let i = 0; i < line.length; i++) {
		if (line[i] === '"') {
			inQuotes = !inQuotes;
		} else if (line[i] === ',' && !inQuotes) {
			result.push(stripQuotes(line.substring(start, i)));
			start = i + 1;
		}
	}
	result.push(stripQuotes(line.substring(start)));
	return result;
}

function stripQuotes(text: string): string {
	const trimmed = text.trim();
	if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
		// Remove surrounding quotes and unescape double quotes ("" -> ")
		return trimmed.slice(1, -1).replace(/""/g, '"');
	}
	return trimmed;
}

/**
 * Parses CSV content into LogEntry array.
 * Validates format and converts units if necessary.
 */
export function parseCSV(content: string): LogEntry[] {
	const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
	if (lines.length < 2) {
		throw new Error('CSV file is empty or missing headers');
	}

	const headerLine = lines[0].toLowerCase();
	const headers = splitCSVLine(headerLine);

	// Validate headers
	const dateIndex = headers.findIndex((h) => h.includes('date'));
	const distanceIndex = headers.findIndex((h) => h.includes('distance'));
	const noteIndex = headers.findIndex((h) => h.includes('note'));

	if (dateIndex === -1 || distanceIndex === -1) {
		throw new Error('Missing required columns: Date and Distance');
	}

	// Check for unit in distance header
	const unit: DistanceUnit = headers[distanceIndex].includes('miles') ? 'miles' : 'km';

	const logs: LogEntry[] = [];

	// Parse data rows
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i];
		const fields = splitCSVLine(line);

		if (fields.length < 2) continue; // Skip malformed lines

		const dateStr = fields[dateIndex];
		const distStr = fields[distanceIndex];
		const note = noteIndex !== -1 ? fields[noteIndex]?.replace(ESCAPED_FORMULA_START, '') : '';

		const date = toIsoDate(dateStr);
		if (!date) {
			throw new Error(`Invalid date on line ${i + 1}: ${dateStr}`);
		}

		const distance = parseFloat(distStr);
		if (!Number.isFinite(distance) || distance < 0) {
			throw new Error(`Invalid distance on line ${i + 1}: ${distStr}`);
		}

		logs.push({
			id: Date.now() + i, // Generate unique IDs
			date,
			distance: toKm(distance, unit),
			...(note ? { note } : {})
		});
	}

	return logs;
}
