/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-namespace */

// Load type definitions that come with Cypress module
/// <reference types="cypress" />

// Intentionally keep explicit path to avoid edge case errors in runtime
import {fetchModuleProvisioningKeys} from '../../utils/JahiaPlatformHelper';

declare global {
    namespace Cypress {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        interface Chainable<Subject> {
            installModule(moduleFile: string): Chainable<Cypress.Response<any>>;
            installAndStartModule(moduleFile: string): Chainable<Cypress.Response<any>>;
        }
    }
}

/**
 * Installs a module file through the provisioning API, with the key that the running Jahia release
 * understands.
 * @param {'install' | 'installAndStart'} operation - The install operation
 * @param {string} moduleFile - The module file, as a fixture path
 */
const installModuleFile = (operation: 'install' | 'installAndStart', moduleFile: string): void => {
    fetchModuleProvisioningKeys().then(keys => {
        cy.runProvisioningScript({
            script: [{[keys[operation]]: moduleFile}],
            files: [{
                fileName: moduleFile,
                type: 'text/plain'
            }]
        });
    });
};

export const installModule = function (moduleFile: string): void {
    installModuleFile('install', moduleFile);
};

export const installAndStartModule = function (moduleFile: string): void {
    installModuleFile('installAndStart', moduleFile);
};
