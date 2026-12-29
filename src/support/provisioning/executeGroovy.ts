/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-namespace */

// Load type definitions that come with Cypress module
/// <reference types="cypress" />

import {JahiaServer} from './runProvisioningScript';

/**
 * The values of a Groovy script. A script that reads `__GROOVY_PARAMS__` takes values of any JSON type; any other
 * script takes text, which replaces each key in the script.
 */
export type GroovyReplacements = { [key: string]: unknown };

export type ExecuteGroovyOptions = {
    /** Fails the test when Jahia answers `.failed`, or no result, for the script. Defaults to `true`. */
    failOnError?: boolean;
};

declare global {
    namespace Cypress {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        interface Chainable<Subject> {
            executeGroovy(scriptFile: string, replacements?: GroovyReplacements, jahiaServer?: JahiaServer, options?: ExecuteGroovyOptions): Chainable<any>
        }
    }
}

/** The placeholder of a script that reads its values as one object: `def params = __GROOVY_PARAMS__` */
export const GROOVY_PARAMS = '__GROOVY_PARAMS__';

const serverDefaults: JahiaServer = {
    url: Cypress.config().baseUrl,
    username: 'root',
    password: Cypress.env('SUPER_USER_PASSWORD')
};

/**
 * Turns the values of a script into the Groovy expression that replaces `__GROOVY_PARAMS__`. The values travel as
 * JSON encoded in Base64, which has no character that a Groovy string treats as special, so no value can change the
 * script.
 * @param params - The values, of any JSON type.
 * @returns A Groovy expression that evaluates to the values, as a map.
 */
const encodeParams = (params: GroovyReplacements): string => {
    const base64 = Cypress.Buffer.from(JSON.stringify(params), 'utf8').toString('base64');
    return `new groovy.json.JsonSlurper().parseText(new String('${base64}'.decodeBase64(), 'UTF-8'))`;
};

/**
 * Turns each value into text, for a script that does not read `__GROOVY_PARAMS__` and has each key replaced as is.
 * @param scriptFile - The path of the script, for the error.
 * @param replacements - The values, keyed by the placeholder that each one replaces.
 * @returns The same keys, each with the text of its value.
 * @throws When a value is an object, whose text would be `[object Object]`.
 */
const toText = (scriptFile: string, replacements: GroovyReplacements): { [key: string]: string } =>
    Object.fromEntries(Object.entries(replacements).map(([key, value]) => {
        const text = String(value);
        if (typeof value === 'object' && text.includes('[object ')) {
            throw new Error(`${scriptFile} takes its values as text, and ${key} is an object. Read the values of the script with ${GROOVY_PARAMS} to pass an object.`);
        }

        return [key, text];
    }));

/**
 * Applies the replacements to a script, as `runProvisioningScript` does before it sends the script, to show the
 * script that Jahia receives in the console of the command.
 * @param content - The text of the script.
 * @param replacements - The text of each placeholder.
 * @returns The script with each placeholder replaced.
 */
const replaceAll = (content: string, replacements: { [key: string]: string }): string =>
    Object.keys(replacements).reduce((text, key) => text.replaceAll(key, replacements[key]), content);

/**
 * Runs a Groovy script of the fixtures on Jahia, through the provisioning API.
 *
 * A script that contains `__GROOVY_PARAMS__` gets its values as one object (`def params = __GROOVY_PARAMS__`), which
 * no character of a value can break. Any other script has each key of `replacements` replaced with the text of its
 * value.
 * @param scriptFile - The path of the script in the fixtures folder.
 * @param replacementsOrNull - The values of the script; `null` or nothing for none.
 * @param jahiaServerOrNull - The Jahia server that runs the script; the server of the tests by default.
 * @param options - `failOnError` (default `true`) fails the test when Jahia answers `.failed`, or no result.
 * @returns The result of the script, such as `.installed`, or `.failed` when `failOnError` is `false`.
 */
export const executeGroovy = function (
    scriptFile: string,
    replacementsOrNull?: GroovyReplacements | null,
    jahiaServerOrNull?: JahiaServer | null,
    options?: ExecuteGroovyOptions | null
): Cypress.Chainable<any> {
    let result: any;
    let duration: number;
    let scriptContent: string;
    const startTime = Date.now();
    // Callers pass null as well as undefined, as the documentation of executeGroovy does
    const replacements = replacementsOrNull ?? {};
    const jahiaServer = jahiaServerOrNull ?? serverDefaults;
    const failOnError = options?.failOnError ?? true;

    const replacementsLabel = Object.keys(replacements).length > 0 ? ` — ${JSON.stringify(replacements)}` : '';

    const logger = Cypress.log({
        autoEnd: false,
        name: 'executeGroovy',
        displayName: 'groovy',
        message: `${scriptFile}${replacementsLabel}`,
        consoleProps: () => ({
            Script: scriptFile,
            'Script Content': scriptContent ?? '(loading...)',
            Replacements: replacements,
            Server: jahiaServer.url,
            Duration: duration === undefined ? 'pending' : `${duration}ms`,
            Result: result
        })
    });

    return cy.fixture(scriptFile, 'utf-8').then((content: string) => {
        // The token picks the format of the values: a script that reads it gets them as one encoded object, and any
        // other script keeps its own placeholders, replaced with text as before
        const fileReplacements = content.includes(GROOVY_PARAMS) ?
            {[GROOVY_PARAMS]: encodeParams(replacements)} :
            toText(scriptFile, replacements);
        scriptContent = replaceAll(content, fileReplacements);

        return cy.runProvisioningScript({
            script: {
                fileContent: '- executeScript: "' + scriptFile + '"',
                type: 'application/yaml'
            },
            files: [{
                fileName: scriptFile,
                fileContent: content,
                replacements: fileReplacements,
                type: 'text/plain',
                encoding: 'utf-8'
            }],
            jahiaServer,
            options: {log: false}
        });
    }).then(r => {
        result = (r as any)?.[0];
        duration = Date.now() - startTime;
        const hasNoResult = typeof result !== 'string';
        const hasFailed = hasNoResult || result === '.failed';
        logger.set('message', `${hasFailed ? '❌ ' : '✅ '}${scriptFile}${replacementsLabel}`);
        if (hasFailed && failOnError) {
            const reason = hasNoResult ?
                `Jahia gave no result for ${scriptFile}: see jahia.log.` :
                `${scriptFile} failed on Jahia: jahia.log gives the error before "Script ${scriptFile} result: .failed".`;
            const error = new Error(`${reason} Pass {failOnError: false} to executeGroovy when the failure is expected.`);
            logger.error(error);
            throw error;
        }

        logger.end();
        return result;
    });
};
