/** Input checks shared by the presets: a number that cannot be drawn honestly is rejected,
 *  never coerced into a drawing. Each helper throws a TypeError naming the field. */

/** `value` must be a finite number. */
export function finite(value: number, at: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`u-scene: ${at} must be a finite number`);
  }
}

/** `value` must be finite and greater than 0. */
export function positive(value: number, at: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || !(value > 0)) {
    throw new TypeError(`u-scene: ${at} must be a finite number greater than 0`);
  }
}

/** A handle's range: two finite numbers, min < max, inside `(0, limit]`. Returns the pair. */
export function handleRange(spec: { min: number; max: number }, limit: number, at: string): readonly [number, number] {
  positive(spec.min, `${at}.min`);
  positive(spec.max, `${at}.max`);
  if (!(spec.min < spec.max)) throw new RangeError(`u-scene: ${at} needs min < max`);
  if (spec.max > limit * (1 + 1e-9)) throw new RangeError(`u-scene: ${at}.max must not exceed ${limit}`);
  return [spec.min, spec.max];
}

/** `value` must be finite and at least 0. */
export function nonNegative(value: number, at: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || !(value >= 0)) {
    throw new TypeError(`u-scene: ${at} must be a finite number of at least 0`);
  }
}
