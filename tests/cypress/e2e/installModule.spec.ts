import '../../../src/support/apollo/apollo';
import {apolloClient} from '../../../src/support/apollo/apolloClient';
import '../../../src/support/provisioning/runProvisioningScript';
import {installAndStartModule, installModule} from '../../../src/support/provisioning/installModule';
import {uninstallModule} from '../../../src/support/provisioning/uninstallModule';
import {JAHIA_VERSION_ENV_VAR, cacheJahiaRelease, resolveJahiaRelease} from '../../../src/utils/JahiaPlatformHelper';

type ProvisioningParams = {script: unknown; files?: unknown[]};

let calls: ProvisioningParams[] = [];
let reportedRelease: string | null = null;
let graphqlQueries = 0;
// cy.apollo() yields a failed query as an Error instead of failing
let queryError: Error | null = null;

const moduleFile = 'assets/my-module-1.0.0.jar';
const moduleFiles = [{fileName: moduleFile, type: 'text/plain'}];

Cypress.Commands.add('apolloClient', apolloClient);

Cypress.Commands.add('apollo', (() => {
    graphqlQueries++;
    if (queryError) {
        return cy.wrap(queryError);
    }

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
        queryError = null;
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

    it('installs a module with installModule on a SNAPSHOT release of Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.3.0-SNAPSHOT');
        cy.installModule(moduleFile);
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{installModule: moduleFile}], files: moduleFiles}]);
        });
    });

    it('uninstalls a module with uninstallBundle before Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.2.0');
        cy.uninstallModule('my-module');
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{uninstallBundle: 'my-module'}]}]);
        });
    });

    it('uninstalls a module with uninstallModule from Jahia 8.2.3', () => {
        cacheJahiaRelease('8.2.3.0');
        cy.uninstallModule('my-module');
        cy.then(() => {
            expect(calls).to.deep.equal([{script: [{uninstallModule: 'my-module'}]}]);
        });
    });

    it('yields the response of the provisioning API on an install', () => {
        cacheJahiaRelease('8.2.3.0');
        cy.installAndStartModule(moduleFile).should('deep.equal', {status: 200});
    });

    it('yields the response of the provisioning API on an uninstall', () => {
        cacheJahiaRelease('8.2.3.0');
        cy.uninstallModule('my-module').should('deep.equal', {status: 200});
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

    it('uninstalls a module with uninstallModule when GraphQL reports a SNAPSHOT release of Jahia 8.2.3', () => {
        reportedRelease = '8.2.3.0-SNAPSHOT';
        cy.uninstallModule('my-module');
        cy.then(() => {
            expect(resolveJahiaRelease()).to.equal('8.2.3.0');
            expect(graphqlQueries).to.equal(1);
            expect(calls).to.deep.equal([{script: [{uninstallModule: 'my-module'}]}]);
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

    // The test waits for done(), so a command that does not fail times the test out
    it('fails with a clear error and uninstalls nothing when no Jahia release is known', done => {
        cy.on('fail', error => {
            expect(error.message).to.equal(`${JAHIA_VERSION_ENV_VAR} is not set and GraphQL reported no Jahia release: no provisioning key can be chosen for a module operation`);
            expect(calls).to.deep.equal([]);
            done();
            return false;
        });
        cy.uninstallModule('my-module');
    });

    it('keeps the Apollo client of the test current when it fetches the Jahia release', () => {
        reportedRelease = '8.2.3.0';
        cy.wrap('client of the test', {log: false}).as('currentApolloClient');
        cy.installModule(moduleFile);
        cy.get('@currentApolloClient').should('equal', 'client of the test');
    });

    it('fails with the error of the GraphQL query and sends nothing when the query fails', done => {
        queryError = new Error('Response not successful: Received status code 401');
        cy.on('fail', error => {
            expect(error.message).to.contain('Received status code 401');
            expect(calls).to.deep.equal([]);
            done();
            return false;
        });
        cy.installAndStartModule(moduleFile);
    });
});
