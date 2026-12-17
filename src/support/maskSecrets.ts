const SECRET_PARTS = ['password', 'passwd', 'secret', 'credential', 'authorization', 'apikey'];
const SECRET_SUFFIXES = ['token', 'pass', 'pwd', 'auth'];

export const MASK = '***';

/**
 * Tells whether a key names a secret, ignoring case, `_` and `-`
 * @param {string} key - the key to check, such as `userPassword` or `API_TOKEN`
 * @returns {boolean} true when the value of the key must not be shown
 */
export const isSecretKey = (key: string): boolean => {
    const normalized = key.toLowerCase().replace(/[-_]/g, '');
    return SECRET_PARTS.some(part => normalized.includes(part)) ||
        SECRET_SUFFIXES.some(suffix => normalized.endsWith(suffix));
};

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
    if (value === null || typeof value !== 'object') {
        return false;
    }

    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};

const mask = (value: unknown, seen: WeakMap<object, unknown>): unknown => {
    if (Array.isArray(value)) {
        if (seen.has(value)) {
            return seen.get(value);
        }

        const copy: unknown[] = [];
        seen.set(value, copy);
        value.forEach(item => copy.push(mask(item, seen)));
        return copy;
    }

    if (isPlainObject(value)) {
        if (seen.has(value)) {
            return seen.get(value);
        }

        const copy: Record<string, unknown> = {};
        seen.set(value, copy);
        Object.entries(value).forEach(([key, item]) => {
            copy[key] = isSecretKey(key) && item !== undefined && item !== null ? MASK : mask(item, seen);
        });
        return copy;
    }

    return value;
};

/**
 * Copies a value for the Cypress log, with the value of each secret key replaced by `***`, at any depth.
 * Only arrays and plain objects are copied; class instances and other values are returned as they are.
 * The input is not changed.
 * @param {T} value - the value to log
 * @returns {T} the masked copy
 */
export const maskSecrets = <T>(value: T): T => mask(value, new WeakMap()) as T;
