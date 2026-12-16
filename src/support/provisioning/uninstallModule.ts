/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-namespace */

// Load type definitions that come with Cypress module
/// <reference types="cypress" />

// Intentionally keep explicit path to avoid edge case errors in runtime
import {fetchModuleProvisioningKeys} from '../../utils/JahiaPlatformHelper';

declare global {
    namespace Cypress {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        interface Chainable<Subject> {
            uninstallModule(moduleSymbolicName: string): Chainable<Cypress.Response<any>>
        }
    }
}

export const uninstallModule = function (moduleSymbolicName: string): void {
    fetchModuleProvisioningKeys().then(keys => {
        cy.runProvisioningScript({
            script: {
                fileContent: '- ' + keys.uninstall + ': "' + moduleSymbolicName + '"\n',
                type: 'application/yaml'
            }
        });
    });
};
