import {executeGroovy, GROOVY_PARAMS} from '../../../src/support/provisioning/executeGroovy';
import {replacePlaceholders} from '../../../src/support/provisioning/replacePlaceholders';
import {RunProvisioningScriptParams} from '../../../src/support/provisioning/runProvisioningScript';
import {addUserToGroup, createGroup, createUser, deleteGroup, deleteUser} from '../../../src/utils/UsersHelper';
import {createSite, deleteSite, editSite} from '../../../src/utils/SiteHelper';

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
    return replacePlaceholders(file.fileContent, file.replacements);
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

        it('keeps the text of a list, a boolean and null', () => {
            projectFixtures['groovy/legacy.groovy'] = 'LIST FLAG NOTHING';
            executeGroovy('groovy/legacy.groovy', {LIST: ['a', 'b'], FLAG: true, NOTHING: null}).then(() => {
                expect(sentScript(calls[0])).to.equal('a,b true null');
            });
        });

        [{name: 'an object', value: {a: 1}}, {name: 'a Set', value: new Set(['a'])}, {name: 'a list of objects', value: [{a: 1}]}].forEach(({name, value}) => {
            it(`fails the test and names the key when a value is ${name}`, done => {
                projectFixtures['groovy/legacy.groovy'] = 'log.info("CONFIG")';
                expectFailure(() => executeGroovy('groovy/legacy.groovy', {CONFIG: value}), 'groovy/legacy.groovy takes its values as text, and CONFIG is an object', done);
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

        it('fails the test when Jahia gives no result', done => {
            answer = undefined;
            expectFailure(() => executeGroovy('groovy/legacy.groovy'), 'Jahia gave no result for groovy/legacy.groovy', done);
        });

        it('names the script in the error with its full path, as jahia.log does', done => {
            expectFailure(() => executeGroovy('groovy/legacy.groovy'), '"Script groovy/legacy.groovy result: .failed"', done);
        });

        it('passes when the result of the script only contains .failed', () => {
            answer = 'import.failed=0';
            executeGroovy('groovy/legacy.groovy').should('equal', 'import.failed=0');
        });

        it('yields .failed when the caller expects the failure', () => {
            executeGroovy('groovy/legacy.groovy', null, null, {failOnError: false}).should('equal', '.failed');
        });
    });

    describe('the target server', () => {
        const node = {url: 'http://processing:8080', username: 'admin', password: 'node-password'};

        beforeEach(() => {
            projectFixtures['groovy/legacy.groovy'] = 'log.info("server")';
        });

        it('is the server of the tests by default', () => {
            executeGroovy('groovy/legacy.groovy', null, null).then(() => {
                expect(calls[0].jahiaServer.url).to.equal(Cypress.config().baseUrl);
                expect(calls[0].jahiaServer.username).to.equal('root');
            });
        });

        it('is the server of the call, for executeGroovy and the site helpers', () => {
            executeGroovy('groovy/legacy.groovy', null, node);
            createSite('site1', undefined, node);
            editSite('site1', undefined, node);
            deleteSite('site1', node).then(() => {
                expect(calls.map(call => call.jahiaServer)).to.deep.equal([node, node, node, node]);
            });
        });
    });

    describe('the helpers of the library', () => {
        afterEach(() => {
            calls.forEach(call => Object.keys(decodedParams(call)).forEach(key => {
                expect(call.files[0].fileContent, `${call.files[0].fileName} reads ${key}`).to.match(new RegExp(`params\\.${key}\\b`));
            }));
        });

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

        it('the user and group helpers pass booleans and names as they are, each to its script', () => {
            createGroup('group"$', true, 'site1');
            createGroup('group2');
            deleteGroup('group"$', 'site1');
            addUserToGroup('user"1', 'group"$');
            deleteUser('user"1').then(() => {
                expect(calls.map(call => call.files[0].fileName)).to.deep.equal([
                    'groovy/admin/userGroupHelper.groovy',
                    'groovy/admin/userGroupHelper.groovy',
                    'groovy/admin/userGroupHelper.groovy',
                    'groovy/admin/addUserToGroup.groovy',
                    'groovy/admin/deleteUser.groovy'
                ]);
                expect(calls.map(decodedParams)).to.deep.equal([
                    {operation: 'create', groupName: 'group"$', hidden: true, siteKey: 'site1'},
                    {operation: 'create', groupName: 'group2', hidden: false, siteKey: ''},
                    {operation: 'delete', groupName: 'group"$', siteKey: 'site1'},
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

        it('createSite names the server localhost when the config gives no server name', () => {
            createSite('site1', {templateSet: 'tpl', locale: 'fr'}).then(() => {
                expect(decodedParams(calls[0])).to.deep.equal(
                    {siteKey: 'site1', templateSet: 'tpl', serverName: 'localhost', locale: 'fr', languages: ['fr']});
            });
        });

        it('the site helpers pass their defaults and names, each to its script', () => {
            createSite('site1');
            editSite('site"$', {serverName: 'host"$'});
            editSite('site1');
            deleteSite('site"$').then(() => {
                expect(calls.map(call => call.files[0].fileName)).to.deep.equal([
                    'groovy/admin/createSite.groovy',
                    'groovy/admin/editSite.groovy',
                    'groovy/admin/editSite.groovy',
                    'groovy/admin/deleteSite.groovy'
                ]);
                expect(calls.map(decodedParams)).to.deep.equal([
                    {siteKey: 'site1', templateSet: 'dx-base-demo-templates', serverName: 'localhost', locale: 'en', languages: ['en']},
                    {siteKey: 'site"$', serverName: 'host"$'},
                    {siteKey: 'site1', serverName: 'localhost'},
                    {siteKey: 'site"$'}
                ]);
            });
        });

        it('fails when the script of the library fails', done => {
            answer = '.failed';
            expectFailure(() => deleteUser('user1'), 'groovy/admin/deleteUser.groovy failed on Jahia', done);
        });
    });
});
