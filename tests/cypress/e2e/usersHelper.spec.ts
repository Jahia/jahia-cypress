import {executeGroovy} from '../../../src/support/provisioning/executeGroovy';
import {runProvisioningScript} from '../../../src/support/provisioning/runProvisioningScript';
import {addUserToGroup, createGroup, createUser, deleteGroup, deleteUser} from '../../../src/utils/UsersHelper';

// Characters that a Groovy string or String.replaceAll treats as special
const nasty = 'p"a$s ${1+1} \\ $& $\' $$\nend';

let scripts: string[];
let answer: string; // The body of the response of Jahia

Cypress.Commands.add('executeGroovy', executeGroovy);
Cypress.Commands.add('runProvisioningScript', runProvisioningScript);

Cypress.Commands.overwrite('fixture', ((originalFn: unknown, path: string) =>
    cy.readFile(`../fixtures/${path}`, 'utf8', {log: false})) as unknown as Cypress.CommandFnWithOriginalFn<'fixture'>);

Cypress.Commands.overwrite('request', ((originalFn: unknown, request: {body: FormData}) =>
    cy.wrap((request.body.get('file') as File).text(), {log: false}).then((script: string) => {
        scripts.push(script);
        return {status: 200, body: new TextEncoder().encode(answer).buffer};
    })) as unknown as Cypress.CommandFnWithOriginalFn<'request'>);

/** The values that Jahia decodes from the script it receives. */
const sentValues = (script: string): unknown => {
    const base64 = script.match(/new String\('([A-Za-z0-9+/=]+)'\.decodeBase64\(\), 'UTF-8'\)/)[1];
    return JSON.parse(Cypress.Buffer.from(base64, 'base64').toString('utf8'));
};

describe('user and group helpers', () => {
    beforeEach(() => {
        scripts = [];
        answer = '[".installed"]';
    });

    it('createUser sends the name, the password and the properties encoded', () => {
        createUser(nasty, nasty, [{name: nasty, value: nasty}], 'site1');
        cy.then(() => {
            expect(scripts).to.have.length(1);
            expect(sentValues(scripts[0])).to.deep.equal({userName: nasty, password: nasty, siteKey: 'site1', properties: [{name: nasty, value: nasty}]});
            expect(scripts[0]).not.to.contain('p"a').and.not.to.contain('__GROOVY_PARAMS__');
        });
    });

    it('executeGroovy keeps a value that contains the name of a placeholder', () => {
        cy.executeGroovy('groovy/logger.groovy', {MESSAGE: 'a logger b', logger: 'MESSAGE'});
        cy.then(() => expect(scripts[0]).to.contain('MESSAGE.info("a logger b")'));
    });

    it('executeGroovy converts the number that a JavaScript test passes', () => {
        cy.executeGroovy('groovy/logger.groovy', {MESSAGE: 42});
        cy.then(() => expect(scripts[0]).to.contain('logger.info("42")'));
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
        'its script fails': {body: '[".failed"]', message: 'groovy/admin/createUser.groovy failed on Jahia'},
        'Jahia gives no result': {body: '[]', message: 'Jahia gave no result for groovy/admin/createUser.groovy'},
        'the answer of Jahia is not JSON': {body: '<html></html>', message: 'Jahia gave no result for groovy/admin/createUser.groovy'}
    }).forEach(([label, {body, message}]) => {
        it(`createUser fails the test when ${label}`, done => {
            answer = body;
            cy.on('fail', error => {
                expect(error.message).to.contain(message);
                done();
            });
            createUser('user1', 'password');
            cy.then(() => done(new Error('createUser did not fail')));
        });
    });

    it('the other helpers send the names encoded', () => {
        deleteUser(nasty);
        createGroup(nasty, true, 'site1');
        deleteGroup(nasty, 'site1');
        addUserToGroup(nasty, nasty, 'site1');
        cy.then(() => {
            expect(scripts.map(sentValues)).to.deep.equal([
                {userName: nasty},
                {operation: 'create', groupName: nasty, hidden: true, siteKey: 'site1'},
                {operation: 'delete', groupName: nasty, siteKey: 'site1'},
                {userName: nasty, groupName: nasty, siteKey: 'site1'}
            ]);
        });
    });
});
