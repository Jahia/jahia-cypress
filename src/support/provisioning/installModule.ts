/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-namespace */

// Load type definitions that come with Cypress module
/// <reference types="cypress" />

// The utils index imports ../support, which loads this file: a direct import avoids the cycle
import {getModuleProvisioningKeys} from '../../utils/JahiaPlatformHelper';

declare global {
    namespace Cypress {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        interface Chainable<Subject> {
            installModule(moduleFile: string): Chainable<Cypress.Response<any>>;
            installAndStartModule(moduleFile: string): Chainable<Cypress.Response<any>>;
        }
    }
}

// The module file is a fixture path: cy.runProvisioningScript() reads it with cy.fixture()
const installModuleFile = (operation: 'install' | 'installAndStart', moduleFile: string): void => {
    getModuleProvisioningKeys().then(keys => {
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
