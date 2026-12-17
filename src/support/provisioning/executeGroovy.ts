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
    /** Fails the test when Jahia answers `.failed` for the script. Defaults to `true`. */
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

const fileName = (scriptFile: string): string => scriptFile.substring(scriptFile.lastIndexOf('/') + 1);

// Base64 has no character that a Groovy string treats as special, so no value can change the script
const encodeParams = (params: GroovyReplacements): string => {
    const base64 = Cypress.Buffer.from(JSON.stringify(params), 'utf8').toString('base64');
    return `new groovy.json.JsonSlurper().parseText(new String('${base64}'.decodeBase64(), 'UTF-8'))`;
};

const toText = (replacements: GroovyReplacements): { [key: string]: string } =>
    Object.fromEntries(Object.entries(replacements).map(([key, value]) => [key, String(value)]));

const masked = (replacements: GroovyReplacements): GroovyReplacements =>
    Object.fromEntries(Object.entries(replacements).map(([key, value]) => [key, /password/i.test(key) ? '***' : value]));

const replaceAll = (content: string, replacements: { [key: string]: string }): string =>
    Object.keys(replacements).reduce((text, key) => text.replaceAll(key, replacements[key]), content);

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

    const replacementsLabel = Object.keys(replacements).length > 0 ? ` — ${JSON.stringify(masked(replacements))}` : '';

    const logger = Cypress.log({
        autoEnd: false,
        name: 'executeGroovy',
        displayName: 'groovy',
        message: `${scriptFile}${replacementsLabel}`,
        consoleProps: () => ({
            Script: scriptFile,
            'Script Content': scriptContent ?? '(loading...)',
            Replacements: masked(replacements),
            Server: jahiaServer.url,
            Duration: duration === undefined ? 'pending' : `${duration}ms`,
            Result: result
        })
    });

    return cy.fixture(scriptFile, 'utf-8').then((content: string) => {
        const fileReplacements = content.includes(GROOVY_PARAMS) ?
            {[GROOVY_PARAMS]: encodeParams(replacements)} :
            toText(replacements);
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
        const hasFailed = typeof result === 'string' && result.includes('.failed');
        logger.set('message', `${hasFailed ? '❌ ' : '✅ '}${scriptFile}${replacementsLabel}`);
        if (hasFailed && failOnError) {
            const error = new Error(`${scriptFile} failed on Jahia: jahia.log gives the error before "Script ` +
                `${fileName(scriptFile)} result: .failed". Pass {failOnError: false} to executeGroovy when the failure is expected.`);
            logger.error(error);
            throw error;
        }

        logger.end();
        return result;
    });
};
