// How many steps an elephant took. PLACEHOLDER: replace `estimateSteps` with the
// real step logic when it is ready. Nothing else in the app does this conversion.
//
// Steps are worked out when data is read, never stored, so changing this file
// corrects the past as well. The raw GPS fixes stay in `telemetry_points`.

/**
 * Average stride of a walking Asian elephant, in metres. Stride length grows
 * with speed, 2.0 × speed^0.33 (Hutchinson et al. 2006, J Exp Biol 209:3812,
 * table 3): 1.6 m at 0.5 m/s, 2.0 m at 1 m/s.
 *
 * One stride is a full cycle of one foot, so this counts one step per stride.
 * A sensor that feels both front feet would count about twice as many.
 */
export const STRIDE_METRES = 1.8;

/** Steps in one clock hour, from the metres walked in it. */
export const estimateSteps = (metres: number): number => Math.round(metres / STRIDE_METRES);
