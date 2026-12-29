import {executeGroovy} from '../../../src/support/provisioning/executeGroovy';
import {runProvisioningScript} from '../../../src/support/provisioning/runProvisioningScript';
import {addUserToGroup, createGroup, createUser, deleteGroup, deleteUser} from '../../../src/utils/UsersHelper';

// Characters that a Groovy string or String.replaceAll treats as special
const nasty = 'p"a$s ${1+1} \\ $& $\' $$\nend';
const escaped = 'p\\"a\\$s \\${1+1} \\\\ \\$& \\$\' \\$\\$\\nend';

let scripts: string[];
let answer: string; // The body of the response of Jahia

Cypress.Commands.add('executeGroovy', executeGroovy);
Cypress.Commands.add('runProvisioningScript', runProvisioningScript);

Cypress.Commands.overwrite('fixture', ((originalFn: unknown, path: string) =>
    cy.readFile(`../fixtures/${path}`, 'utf8', {log: false})) as unknown as Cypress.CommandFnWithOriginalFn<'fixture'>);

// Keeps each script as Jahia receives it, and answers in its place
Cypress.Commands.overwrite('request', ((originalFn: unknown, request: {body: FormData}) =>
    cy.wrap((request.body.get('file') as File).text(), {log: false}).then((script: string) => {
        scripts.push(script);
        return {status: 200, body: new TextEncoder().encode(answer).buffer};
    })) as unknown as Cypress.CommandFnWithOriginalFn<'request'>);

describe('user and group helpers', () => {
    beforeEach(() => {
        scripts = [];
        answer = '[".installed"]';
    });

    it('createUser escapes the name, the password and the properties', () => {
        createUser(nasty, nasty, [{name: 'j:firstName', value: nasty}], 'site1');
        cy.then(() => {
            expect(scripts).to.have.length(1);
            expect(scripts[0]).to.contain(`userManagerService.createUser("${escaped}", siteKey, "${escaped}", properties, session)`);
            expect(scripts[0]).to.contain(`properties.setProperty("j:firstName", "${escaped}")`);
            expect(scripts[0]).to.contain('String siteKey = "site1"');
        });
    });

    it('createUser keeps plain values and the default password', () => {
        createUser('user1', '');
        cy.then(() => expect(scripts[0]).to.contain('userManagerService.createUser("user1", siteKey, "password", properties, session)'));
    });

    it('createUser keeps a value that contains the name of a placeholder', () => {
        createUser('uPASSWORD', 'pSITEKEYpUSER_PROPERTIESpUSERNAME', [{name: 'j:firstName', value: 'fSITEKEY'}], 'site1');
        cy.then(() => {
            expect(scripts[0]).to.contain('userManagerService.createUser("uPASSWORD", siteKey, "pSITEKEYpUSER_PROPERTIESpUSERNAME", properties, session)');
            expect(scripts[0]).to.contain('properties.setProperty("j:firstName", "fSITEKEY")');
            expect(scripts[0]).to.contain('String siteKey = "site1"');
        });
    });

    it('executeGroovy replaces a placeholder with special characters, and nothing without replacements', () => {
        cy.executeGroovy('groovy/logger.groovy', {'logger.info("MESSAGE")': 'done()'});
        cy.executeGroovy('groovy/logger.groovy', {});
        cy.readFile('../fixtures/groovy/logger.groovy').then((content: string) => {
            expect(scripts[0]).to.eq(content.split('logger.info("MESSAGE")').join('done()')).and.to.contain('done()');
            expect(scripts[1]).to.eq(content);
        });
    });

    Object.entries({
        'its script fails': '[".failed"]',
        'Jahia gives no result': '[]',
        'the answer of Jahia is not JSON': '<html></html>'
    }).forEach(([label, body]) => {
        it(`createUser fails the test when ${label}`, done => {
            answer = body;
            cy.on('fail', error => {
                expect(error.message).to.contain('createUser failed for the user user1');
                done();
            });
            createUser('user1', 'password');
            cy.then(() => done(new Error('createUser did not fail')));
        });
    });

    it('the other helpers escape the names', () => {
        deleteUser(nasty);
        createGroup(nasty);
        deleteGroup(nasty);
        addUserToGroup(nasty, nasty);
        cy.then(() => {
            expect(scripts).to.have.length(4);
            expect(scripts[0]).to.contain(`userManagerService.getUserPath("${escaped}")`);
            expect(scripts[1]).to.contain(`String groupName = "${escaped}"`);
            expect(scripts[2]).to.contain(`String groupName = "${escaped}"`);
            expect(scripts[3]).to.contain(`lookupUser("${escaped}")`);
            expect(scripts[3]).to.contain(`lookupGroup(siteKey, "${escaped}", session)`);
        });
    });
});
