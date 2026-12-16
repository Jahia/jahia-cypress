/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-namespace */

// Load type definitions that come with Cypress module
/// <reference types="cypress" />

// The utils index imports ../support, which loads this file: a direct import avoids the cycle
import {getModuleProvisioningKeys} from '../../utils/JahiaPlatformHelper';

declare global {
    namespace Cypress {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        interface Chainable<Subject> {
            uninstallModule(moduleSymbolicName: string): Chainable<Cypress.Response<any>>
        }
    }
}

export const uninstallModule = function (moduleSymbolicName: string): void {
    getModuleProvisioningKeys().then(keys => {
        cy.runProvisioningScript({script: [{[keys.uninstall]: moduleSymbolicName}]});
    });
};
