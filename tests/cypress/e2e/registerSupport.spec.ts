import {registerSupport} from '../../../src/support/registerSupport';
import {disableLogMarker} from '../../../src/support/jahiaLog';
import {JAHIA_VERSION_ENV_VAR} from '../../../src/utils/JahiaPlatformHelper';

type ProvisioningParams = {script: unknown; files?: unknown[]};

let calls: ProvisioningParams[] = [];

const moduleFile = 'assets/my-module-1.0.0.jar';

// The log markers run a Groovy script on Jahia, and no Jahia runs here
disableLogMarker();
Cypress.env(JAHIA_VERSION_ENV_VAR, '');
registerSupport();

// Only the GraphQL response and the provisioning API are stubbed: every other command is the one that a consumer registers
Cypress.Commands.overwrite('apollo', (() => cy.wrap({data: {admin: {jahia: {version: {release: '8.2.2.0'}}}}})) as Cypress.CommandFnWithOriginalFn<'apollo'>);

Cypress.Commands.overwrite('runProvisioningScript', ((_original: unknown, params: ProvisioningParams) => {
    calls.push(params);
    return cy.wrap({status: 200});
}) as Cypress.CommandFnWithOriginalFn<'runProvisioningScript'>);

describe('Module provisioning commands registered by registerSupport()', () => {
    beforeEach(() => {
        calls = [];
    });

    it('installs and starts a module with installAndStartBundle on Jahia 8.2.2', () => {
        cy.installAndStartModule(moduleFile);
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{installAndStartBundle: moduleFile}], files: [{fileName: moduleFile, type: 'text/plain'}]}]);
        });
    });
});
