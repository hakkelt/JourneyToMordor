export type DistanceUnit = 'km' | 'miles';

export const KM_TO_MILES = 0.621371;
export const MILES_TO_KM = 1.60934;

/** Converts a distance stored in km to the unit shown to the user. */
export function fromKm(km: number, unit: DistanceUnit): number {
	return unit === 'miles' ? km * KM_TO_MILES : km;
}

/** Converts a distance entered in the user's unit to km. */
export function toKm(distance: number, unit: DistanceUnit): number {
	return unit === 'miles' ? distance * MILES_TO_KM : distance;
}

export function formatDistance(km: number, unit: DistanceUnit, digits = 1): string {
	return fromKm(km, unit).toFixed(digits);
}
