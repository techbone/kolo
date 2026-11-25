/**
 * Money is stored and compared as integer micro-Pi ("units").
 * Pi uses 7 decimal places (Stellar), so 1 Pi = 10_000_000 units.
 * Never do arithmetic on Pi as floats.
 */
export const UNITS_PER_PI = 10_000_000;
const DECIMALS = 7;

/** Parse a decimal Pi string ("0.01", "12", "3.1415926") into integer units without float math. */
export function piToUnits(pi: string): number {
  const s = pi.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Invalid Pi amount: "${pi}"`);
  const [whole, frac = ""] = s.split(".");
  if (frac.length > DECIMALS) throw new Error(`Pi amounts have at most ${DECIMALS} decimals: "${pi}"`);
  const units = Number(whole) * UNITS_PER_PI + Number(frac.padEnd(DECIMALS, "0"));
  if (!Number.isSafeInteger(units)) throw new Error(`Pi amount out of range: "${pi}"`);
  return units;
}

/**
 * Convert an amount reported by the Pi Platform API (a JSON number) into units.
 * The API's float is rounded to the nearest unit; 7 decimals fit comfortably in a double.
 */
export function apiAmountToUnits(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`Invalid API amount: ${amount}`);
  return Math.round(amount * UNITS_PER_PI);
}

/** Units → the number the Pi SDK's createPayment expects. */
export function unitsToSdkAmount(units: number): number {
  return Number(unitsToPi(units));
}

/** Units → canonical decimal string with trailing zeros trimmed ("0.01", "12"). */
export function unitsToPi(units: number): string {
  if (!Number.isSafeInteger(units) || units < 0) throw new Error(`Invalid units: ${units}`);
  const whole = Math.floor(units / UNITS_PER_PI);
  const frac = String(units % UNITS_PER_PI).padStart(DECIMALS, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}
