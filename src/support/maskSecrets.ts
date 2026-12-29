const SECRET_PARTS = ['password', 'passwd', 'secret', 'credential', 'authorization', 'apikey', 'passphrase', 'privatekey', 'accesskey'];
const SECRET_SUFFIXES = ['token', 'tokens', 'pass', 'pwd', 'auth', 'jwt'];
const SECRET_NAMES = ['cookie', 'setcookie'];

export const MASK = '***';

/**
 * Tells whether a key names a secret, ignoring case, punctuation and a final `placeholder`, `value` or number
 * @param {string} key - the key to check, such as `userPassword` or `API_TOKEN`
 * @returns {boolean} true when the value of the key must not be shown
 */
export const isSecretKey = (key: string): boolean => {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(?:placeholder|value|\d)+$/, '');
    return SECRET_NAMES.includes(normalized) ||
        SECRET_PARTS.some(part => normalized.includes(part)) ||
        SECRET_SUFFIXES.some(suffix => normalized.endsWith(suffix));
};

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
    if (value === null || typeof value !== 'object') {
        return false;
    }

    const proto = Object.getPrototypeOf(value);
    // Cypress creates responses and fixtures in another window, which has its own Object.prototype
    return proto === null || Object.getPrototypeOf(proto) === null;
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
        // JCR properties are sent as {name, value} or {property, value}
        const holdsSecret = [value.name, value.property].some(name => typeof name === 'string' && isSecretKey(name));
        Object.entries(value).forEach(([key, item]) => {
            const isSecret = isSecretKey(key) || (holdsSecret && ['value', 'values'].includes(key));
            copy[key] = isSecret && item !== undefined && item !== null ? MASK : mask(item, seen);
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

/**
 * Replaces the value of each secret key by `***` in a YAML or JSON text.
 * A YAML value that spans several lines is not masked.
 * @param {string} text - the text to log
 * @returns {string} the masked text
 */
export const maskSecretsInText = (text: string): string => {
    try {
        const parsed = JSON.parse(text);
        if (parsed !== null && typeof parsed === 'object') {
            return JSON.stringify(maskSecrets(parsed), null, 2);
        }
    } catch {
        // Not JSON: mask it as YAML
    }

    const keyPattern = /(?<![\w.-])([\w.-]+)['"]?[ \t]*:[ \t]*/g;
    // A quoted value, or the rest of the line
    const valuePattern = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s'"][^\r\n]*)/;
    let masked = '';
    let end = 0;
    for (let match = keyPattern.exec(text); match; match = keyPattern.exec(text)) {
        const value = isSecretKey(match[1]) && valuePattern.exec(text.slice(keyPattern.lastIndex));
        if (value) {
            masked += text.slice(end, keyPattern.lastIndex) + MASK;
            end = keyPattern.lastIndex + value[0].length;
            keyPattern.lastIndex = end;
        }
    }

    return masked + text.slice(end);
};
