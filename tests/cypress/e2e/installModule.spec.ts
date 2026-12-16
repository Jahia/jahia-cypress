import '../../../src/support/apollo/apollo';
import '../../../src/support/provisioning/runProvisioningScript';
import {installAndStartModule, installModule} from '../../../src/support/provisioning/installModule';
import {uninstallModule} from '../../../src/support/provisioning/uninstallModule';
import {JAHIA_VERSION_ENV_VAR, cacheJahiaRelease, resolveJahiaRelease} from '../../../src/utils/JahiaPlatformHelper';

type ProvisioningParams = {script: unknown; files?: unknown[]};

// Every call that the stubbed provisioning API received
let calls: ProvisioningParams[] = [];
// The release that the stubbed GraphQL API reports, or null when it reports none
let reportedRelease: string | null = null;
// How many times the stubbed GraphQL API answered
let graphqlQueries = 0;

const moduleFile = 'assets/my-module-1.0.0.jar';
const moduleFiles = [{fileName: moduleFile, type: 'text/plain'}];

Cypress.Commands.add('apolloClient', (() => cy.wrap(null)) as Cypress.CommandFn<'apolloClient'>);

Cypress.Commands.add('apollo', (() => {
    graphqlQueries++;
    const version = reportedRelease ? {release: reportedRelease} : null;
    return cy.wrap({data: {admin: {jahia: {version}}}});
}) as Cypress.CommandFn<'apollo'>);

Cypress.Commands.add('runProvisioningScript', ((params: ProvisioningParams) => {
    calls.push(params);
    return cy.wrap({status: 200});
}) as Cypress.CommandFn<'runProvisioningScript'>);

Cypress.Commands.add('installModule', installModule);
Cypress.Commands.add('installAndStartModule', installAndStartModule);
Cypress.Commands.add('uninstallModule', uninstallModule);

describe('Module provisioning commands', () => {
    beforeEach(() => {
        calls = [];
        reportedRelease = null;
        graphqlQueries = 0;
        Cypress.env(JAHIA_VERSION_ENV_VAR, '');
    });

    it('installs and starts a module with installAndStartBundle before Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.2.0');
        cy.installAndStartModule(moduleFile);
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{installAndStartBundle: moduleFile}], files: moduleFiles}]);
        });
    });

    it('installs and starts a module with installAndStartModule from Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.3.0');
        cy.installAndStartModule(moduleFile);
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{installAndStartModule: moduleFile}], files: moduleFiles}]);
        });
    });

    it('installs a module with installBundle before Jahia 8.2.3', () => {
        cacheJahiaRelease('8.1.9.6');
        cy.installModule(moduleFile);
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{installBundle: moduleFile}], files: moduleFiles}]);
        });
    });

    it('installs a module with installModule on a SNAPSHOT release from Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.4.0-SNAPSHOT');
        cy.installModule(moduleFile);
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{installModule: moduleFile}], files: moduleFiles}]);
        });
    });

    it('uninstalls a module with uninstallBundle before Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.2.0');
        cy.uninstallModule('my-module');
        cy.then(() => {
            expect(calls).to.deep.equal([{script: {fileContent: '- uninstallBundle: "my-module"\n', type: 'application/yaml'}}]);
        });
    });

    it('uninstalls a module with uninstallModule from Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.3.0');
        cy.uninstallModule('my-module');
        cy.then(() => {
            expect(calls).to.deep.equal([{script: {fileContent: '- uninstallModule: "my-module"\n', type: 'application/yaml'}}]);
        });
    });

    it('yields the response of the provisioning API', () => {
        cacheJahiaRelease('8.2.3.0');
        cy.installAndStartModule(moduleFile).should('deep.equal', {status: 200});
    });

    it('fetches and caches the Jahia release when none is cached', () => {
        reportedRelease = '8.2.2.0';
        cy.installAndStartModule(moduleFile);
        cy.installModule(moduleFile);
        cy.then(() => {
            expect(resolveJahiaRelease()).to.equal('8.2.2.0');
            expect(graphqlQueries).to.equal(1);
            expect(calls.map(call => call.script)).to.deep.equal([[{installAndStartBundle: moduleFile}], [{installBundle: moduleFile}]]);
        });
    });

    // The test waits for done(), so a command that does not fail times the test out
    it('fails with a clear error and sends nothing when no Jahia release is known', done => {
        cy.on('fail', error => {
            expect(error.message).to.equal(`${JAHIA_VERSION_ENV_VAR} is not set and GraphQL reported no Jahia release: no provisioning key can be chosen for a module operation`);
            expect(calls).to.deep.equal([]);
            done();
            return false;
        });
        cy.installAndStartModule(moduleFile);
    });
});
