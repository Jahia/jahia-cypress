import {executeGroovy, GROOVY_PARAMS} from '../../../src/support/provisioning/executeGroovy';
import {RunProvisioningScriptParams} from '../../../src/support/provisioning/runProvisioningScript';
import {addUserToGroup, createGroup, createUser, deleteUser} from '../../../src/utils/UsersHelper';
import {createSite} from '../../../src/utils/SiteHelper';

// Characters that a Groovy string, a replacement or a log treats as special
const nasty = 'p"a\'s$s ${System.exit(1)} \\ __GROOVY_PARAMS__ SITEKEY\né日本';

let calls: RunProvisioningScriptParams[] = [];
let answer: string;
let projectFixtures: {[path: string]: string} = {};

Cypress.Commands.add('executeGroovy', executeGroovy);

Cypress.Commands.add('runProvisioningScript', ((params: RunProvisioningScriptParams) => {
    calls.push(params);
    return cy.wrap([answer], {log: false});
}) as Cypress.CommandFn<'runProvisioningScript'>);

// A script of the project wins over the script of the library at the same path, as the fixture override of the library does
Cypress.Commands.overwrite('fixture', ((originalFn: (...args: unknown[]) => Cypress.Chainable, path: string, ...args: unknown[]) => {
    if (projectFixtures[path] !== undefined) {
        return cy.wrap(projectFixtures[path], {log: false});
    }

    if (path.startsWith('groovy/')) {
        return cy.readFile(`../fixtures/${path}`, 'utf8', {log: false});
    }

    return originalFn(path, ...args);
}) as Cypress.CommandFnWithOriginalFn<'fixture'>);

/** The script as Jahia receives it: the file with its replacements applied. */
const sentScript = (call: RunProvisioningScriptParams): string => {
    const file = call.files[0];
    return Object.keys(file.replacements).reduce((text, key) => text.replaceAll(key, file.replacements[key]), file.fileContent);
};

/** The values that the script decodes from its Base64 JSON. */
const decodedParams = (call: RunProvisioningScriptParams): Record<string, unknown> => {
    const base64 = call.files[0].replacements[GROOVY_PARAMS].match(/'([A-Za-z0-9+/=]*)'\.decodeBase64\(\)/)[1];
    return JSON.parse(Cypress.Buffer.from(base64, 'base64').toString('utf8'));
};

/** Runs the commands, and checks the message of the error that fails them. */
const expectFailure = (run: () => void, message: string, done: Mocha.Done): void => {
    cy.on('fail', error => {
        expect(error.message).to.contain(message);
        done();
        return false;
    });
    run();
};

describe('Groovy scripts of executeGroovy', () => {
    beforeEach(() => {
        calls = [];
        answer = '.installed';
        projectFixtures = {};
    });

    describe('a script that reads __GROOVY_PARAMS__', () => {
        beforeEach(() => {
            projectFixtures['groovy/params.groovy'] = `def params = ${GROOVY_PARAMS}\nlog.info("{}", params.name)`;
        });

        it('sends the values as Base64 JSON, and no character of a value reaches the script', () => {
            const values = {name: nasty, count: 3, enabled: true, list: ['a"', '$b'], map: {key: '\'c'}};
            executeGroovy('groovy/params.groovy', values).then(() => {
                expect(calls).to.have.length(1);
                expect(decodedParams(calls[0])).to.deep.equal(values);
                const script = sentScript(calls[0]);
                expect(script).to.match(/^def params = new groovy\.json\.JsonSlurper\(\)\.parseText\(new String\('[A-Za-z0-9+/=]+'\.decodeBase64\(\), 'UTF-8'\)\)\n/);
                expect(script).not.to.contain('p"a');
                expect(script).not.to.contain('SITEKEY');
            });
        });

        it('sends an empty object when the call passes no values', () => {
            executeGroovy('groovy/params.groovy', null).then(() => {
                expect(decodedParams(calls[0])).to.deep.equal({});
            });
        });
    });

    describe('a script that does not read __GROOVY_PARAMS__', () => {
        it('replaces each key with its text, as before', () => {
            projectFixtures['groovy/legacy.groovy'] = 'log.info("NAME is AGE")';
            executeGroovy('groovy/legacy.groovy', {NAME: 'John', AGE: 42}).then(() => {
                expect(calls[0].files[0].replacements).to.deep.equal({NAME: 'John', AGE: '42'});
                expect(sentScript(calls[0])).to.equal('log.info("John is 42")');
            });
        });
    });

    describe('failOnError', () => {
        beforeEach(() => {
            projectFixtures['groovy/legacy.groovy'] = 'throw new Exception()';
            answer = '.failed';
        });

        it('fails the test when Jahia answers .failed', done => {
            expectFailure(() => executeGroovy('groovy/legacy.groovy'), 'groovy/legacy.groovy failed on Jahia', done);
        });

        it('yields .failed when the caller expects the failure', () => {
            executeGroovy('groovy/legacy.groovy', null, null, {failOnError: false}).should('equal', '.failed');
        });
    });

    describe('the helpers of the library', () => {
        it('createUser passes every value as it is, properties included', () => {
            const properties = [{name: 'j:firstName', value: nasty}];
            createUser('user"$1', nasty, properties, 'site\'1').then(() => {
                expect(calls[0].files[0].fileName).to.equal('groovy/admin/createUser.groovy');
                expect(decodedParams(calls[0])).to.deep.equal({userName: 'user"$1', password: nasty, siteKey: 'site\'1', properties});
            });
        });

        it('createUser keeps the default password', () => {
            createUser('user1', '').then(() => {
                expect(decodedParams(calls[0])).to.deep.equal({userName: 'user1', password: 'password', siteKey: '', properties: []});
            });
        });

        it('createGroup and addUserToGroup pass booleans and names as they are', () => {
            createGroup('group"$', true, 'site1');
            addUserToGroup('user"1', 'group"$');
            deleteUser('user"1').then(() => {
                expect(calls.map(decodedParams)).to.deep.equal([
                    {operation: 'create', groupName: 'group"$', hidden: true, siteKey: 'site1'},
                    {userName: 'user"1', groupName: 'group"$', siteKey: ''},
                    {userName: 'user"1'}
                ]);
            });
        });

        it('createSite passes the languages as a list', () => {
            createSite('site"1', {templateSet: 'tpl', serverName: 'host$', locale: 'en', languages: 'en, fr ,de'}).then(() => {
                expect(decodedParams(calls[0])).to.deep.equal(
                    {siteKey: 'site"1', templateSet: 'tpl', serverName: 'host$', locale: 'en', languages: ['en', 'fr', 'de']});
            });
        });

        it('fails when the script of the library fails', done => {
            answer = '.failed';
            expectFailure(() => deleteUser('user1'), 'groovy/admin/deleteUser.groovy failed on Jahia', done);
        });
    });
});
