/**
 * Says whether a credential has a value, and its length, so that its value never reaches a log.
 * @param {unknown} value - The credential
 * @returns {string} "set, N characters" or "not set"
 */
export const describeSecret = (value: unknown): string => (value ? `set, ${String(value).length} characters` : 'not set');
