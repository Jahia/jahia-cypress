/**
 * Replaces each placeholder of a text with its value. The text is read once, so a value stays as it is,
 * even when it contains the name of a placeholder or a pattern of `String.replace` such as `$&`.
 *
 * Temporary: to be removed with the next major version, where the values of a script travel as Base64 JSON, see
 * https://github.com/Jahia/jahia-cypress/pull/317
 *
 * @param content - The text that contains the placeholders.
 * @param replacements - The value of each placeholder.
 * @returns The text with its placeholders replaced.
 */
export const replacePlaceholders = (content: string, replacements?: { [key: string]: string }): string => {
    const placeholders = Object.keys(replacements ?? {});
    if (placeholders.length === 0) {
        return content;
    }

    const pattern = new RegExp(placeholders.map(placeholder => Cypress._.escapeRegExp(placeholder)).join('|'), 'g');
    return content.replace(pattern, placeholder => String(replacements[placeholder]));
};
