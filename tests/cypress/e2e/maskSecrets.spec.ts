import {ApolloClient} from '@apollo/client/core';
import gql from 'graphql-tag';
import {apollo} from '../../../src/support/apollo/apollo';
import {apolloClient} from '../../../src/support/apollo/apolloClient';
import {isSecretKey, MASK, maskSecrets, maskSecretsInText} from '../../../src/support/maskSecrets';
import {executeGroovy} from '../../../src/support/provisioning/executeGroovy';
import {runProvisioningScript, RunProvisioningScriptParams} from '../../../src/support/provisioning/runProvisioningScript';
import {Log} from '../../../src/utils/Logger';

Cypress.Commands.add('apollo', {prevSubject: 'optional'}, apollo);
Cypress.Commands.add('executeGroovy', executeGroovy);
Cypress.Commands.add('runProvisioningScript', runProvisioningScript);

// Key names observed in the Cypress tests of Jahia repositories
const secretKeys = [
    'password', 'PASSWORD', 'pass', 'userPassword', 'rootPassword', 'ROOT_PASSWORD', 'SUPER_USER_PASSWORD',
    'jCustomerPassword', 'fullPassword', 'PASSWORD_PLACEHOLDER', 'passwd', 'pwd',
    'token', 'apiToken', 'jahiaApiToken', 'viewerToken', 'toolAccessToken', 'cloudActionsToken',
    'confirmationToken', 'expiredToken', 'disabledToken', 'noViewToken', 'UNKNOWN_TOKEN',
    'secret', 'SECRET_VALUE', 'credentials', 'Authorization', 'authorization', 'gateBasicAuth', 'auth',
    'apiKey', 'API_KEY', 'x-api-key',
    'tokens', 'apiTokens', 'TOKEN_PLACEHOLDER', '$TOKEN$', '{{token}}', 'API.TOKEN', 'cookie', 'Set-Cookie'
];
const visibleKeys = [
    'tokenName', 'TOKEN_NAME', 'TOKEN_LABEL', 'tokenState', 'TOKENID_PLACEHOLDER',
    'authenticated', 'authentication', 'siteKey', 'username', 'url', 'TOKEN_KEY', 'otpauthUri',
    'useCookie', 'cookieName', 'PLACEHOLDER'
];

const logOf = (log: sinon.SinonSpy, name: string) => log.getCalls()
    .map(call => call.args[0])
    .find(options => options?.name === name);

// Lists the paths of the strings that contain the text, class instances included
const pathsOf = (value: unknown, text: string, path = '', seen = new Set<unknown>()): string[] => {
    if (typeof value === 'string') {
        return value.includes(text) ? [path] : [];
    }

    if (value === null || typeof value !== 'object' || seen.has(value)) {
        return [];
    }

    seen.add(value);
    return Object.entries(value).flatMap(([key, item]) => pathsOf(item, text, `${path}/${key}`, seen));
};

const server = () => ({url: Cypress.env('STUB_SERVER_URL'), username: 'root', password: 'server-value'});
const serverAuth = btoa('root:server-value');

describe('maskSecrets', () => {
    secretKeys.forEach(key => {
        it(`masks the key ${key}`, () => {
            expect(isSecretKey(key)).to.equal(true);
            expect(maskSecrets({[key]: 'value'})).to.deep.equal({[key]: MASK});
        });
    });

    visibleKeys.forEach(key => {
        it(`shows the key ${key}`, () => {
            expect(isSecretKey(key)).to.equal(false);
            expect(maskSecrets({[key]: 'value'})).to.deep.equal({[key]: 'value'});
        });
    });

    it('masks secrets at any depth, in objects and arrays', () => {
        const value = {
            user: {name: 'jdoe', password: 'p1'},
            users: [{name: 'a', password: 'p2'}, {name: 'b', apiToken: 't1'}],
            'Request Headers': {authorization: 'Basic abc', accept: 'application/json'}
        };

        expect(maskSecrets(value)).to.deep.equal({
            user: {name: 'jdoe', password: MASK},
            users: [{name: 'a', password: MASK}, {name: 'b', apiToken: MASK}],
            'Request Headers': {authorization: MASK, accept: 'application/json'}
        });
    });

    it('masks a whole object under a secret key, and leaves null and undefined as they are', () => {
        expect(maskSecrets({auth: {user: 'root', pass: 'p'}, password: null, token: undefined}))
            .to.deep.equal({auth: MASK, password: null, token: undefined});
    });

    it('does not change its input', () => {
        const value = {password: 'p', nested: {token: 't'}};
        maskSecrets(value);
        expect(value).to.deep.equal({password: 'p', nested: {token: 't'}});
    });

    it('returns values that are not plain objects as they are', () => {
        class Client {
            password = 'p';
        }

        const client = new Client();
        expect(maskSecrets(client)).to.equal(client);
        expect(maskSecrets('password')).to.equal('password');
        expect(maskSecrets(42)).to.equal(42);
        expect(maskSecrets(null)).to.equal(null);
        expect(maskSecrets(undefined)).to.equal(undefined);
    });

    it('masks an object that Cypress creates in another window', () => {
        cy.fixture('maskSecrets.json').then(value => {
            expect(Object.getPrototypeOf(value)).to.not.equal(Object.prototype);
            expect(maskSecrets(value)).to.deep.equal({user: 'jdoe', password: MASK});
        });
    });

    it('masks the value of a secret that a name or a property gives', () => {
        expect(maskSecrets({property: 'j:password', value: 'p', language: 'en'}))
            .to.deep.equal({property: 'j:password', value: MASK, language: 'en'});
        expect(maskSecrets([{name: 'apiTokens', values: ['t1', 't2']}, {name: 'j:email', value: 'a@b.c'}, {name: 'token', value: null}]))
            .to.deep.equal([{name: 'apiTokens', values: MASK}, {name: 'j:email', value: 'a@b.c'}, {name: 'token', value: null}]);
    });

    it('masks a long text quickly', () => {
        const fields = Array.from({length: 20000}, (_, i) => `"field${i}":${i}`).join(',');
        const start = Date.now();
        expect(maskSecretsInText(`{${fields},"password":"p"}`).endsWith(`"password":${MASK}}`)).to.equal(true);
        const encoded = 'a'.repeat(200000);
        expect(maskSecretsInText(encoded) === encoded).to.equal(true);
        expect(Date.now() - start).to.be.lessThan(2000);
    });

    it('copies a cyclic value', () => {
        const value: { password: string, self?: unknown } = {password: 'p'};
        value.self = value;
        const masked = maskSecrets(value);
        expect(masked.password).to.equal(MASK);
        expect(masked.self).to.equal(masked);
    });
});

describe('Commands that log secrets', () => {
    it('apolloClient masks the password of its Config', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        cy.then(() => apolloClient({username: 'jdoe', password: 's3cret'}, {log: true, setCurrentApolloClient: false}));
        cy.then(() => {
            const config = logOf(log, 'apolloClient').consoleProps().Config;
            expect(config).to.deep.equal({username: 'jdoe', password: MASK});
        });
    });

    it('apolloClient masks the token of its Config', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        cy.then(() => apolloClient({token: 's3cret'}, {log: true, setCurrentApolloClient: false}));
        cy.then(() => {
            expect(logOf(log, 'apolloClient').consoleProps().Config).to.deep.equal({token: MASK});
        });
    });

    it('apolloClient shows no credentials in any console prop', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        cy.then(() => apolloClient({...server(), url: 'http://jahia.test'}, {log: true, setCurrentApolloClient: false}));
        cy.then(() => {
            const props = logOf(log, 'apolloClient').consoleProps();
            expect(pathsOf(props, serverAuth)).to.deep.equal([]);
            expect(pathsOf(props, 'server-value')).to.deep.equal([]);
            expect(props.Yielded).to.contain('http://jahia.test');
        });
    });

    [200, 201].forEach(status => {
        it(`runProvisioningScript shows no credentials when the server answers ${status}`, () => {
            const log = cy.spy(Cypress, 'log').log(false);
            cy.runProvisioningScript({
                script: [{installBundle: 'my-bundle'}],
                jahiaServer: server(),
                requestOptions: {headers: {'x-status': `${status}`}}
            });
            cy.then(() => {
                const props = logOf(log, 'runProvisioningScript').consoleProps();
                expect(props['HTTP Status']).to.contain(`${status}`);
                expect(props.Response.requestHeaders.authorization).to.equal(MASK);
                expect(pathsOf(props, serverAuth)).to.deep.equal([]);
                expect(pathsOf(props, 'session-value')).to.deep.equal([]);
            });
        });
    });

    it('runProvisioningScript shows its script and files with no replaced secret', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        const replacements = {USERNAME: 'jdoe', PASSWORD: 'replaced-value'};
        cy.runProvisioningScript({
            script: {fileContent: '- createUser: "USERNAME/PASSWORD"', type: 'application/yaml', replacements},
            files: [{fileName: 'maskSecrets.groovy', type: 'text/plain', encoding: 'utf-8', replacements}],
            jahiaServer: server()
        });
        cy.then(() => {
            const options = logOf(log, 'runProvisioningScript');
            expect(options.message).to.not.contain('replaced-value');
            const props = options.consoleProps();
            expect(props.Script.replacements).to.deep.equal({USERNAME: 'jdoe', PASSWORD: MASK});
            expect(pathsOf(props, 'replaced-value')).to.deep.equal([]);
        });
    });

    [
        {title: 'YAML', text: '- editConfiguration: "org.x"\n  properties:\n    user: jdoe\n    password: text, value # note\n    apiToken: "text, value"'},
        {title: 'flow YAML', text: '- createUser: {user: jdoe, password: text, value}'},
        {title: 'JSON', text: '[{"createUser":"jdoe","password":"text, value","token":"a\\"text, value"}]'},
        {title: 'a first operation', text: '- password: "text, value"\n  user: jdoe'}
    ].forEach(({title, text}) => {
        it(`runProvisioningScript masks the secrets written in a script as ${title}`, () => {
            const log = cy.spy(Cypress, 'log').log(false);
            cy.runProvisioningScript({script: {fileContent: text, type: 'text/plain'}, jahiaServer: server()});
            cy.then(() => {
                const options = logOf(log, 'runProvisioningScript');
                const props = options.consoleProps();
                expect(options.message).to.not.contain('text, value');
                expect(props.Script.fileContent).to.contain('jdoe').and.contain(MASK);
                expect(pathsOf(props, 'text, value')).to.deep.equal([]);
            });
        });
    });

    it('runProvisioningScript masks a secret in its Operations', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        cy.runProvisioningScript({script: [{password: 'operation-value', createUser: 'jdoe'}, {installBundle: 'my-bundle'}], jahiaServer: server()});
        cy.then(() => {
            const props = logOf(log, 'runProvisioningScript').consoleProps();
            expect(props.Operations).to.deep.equal([`password: ${MASK}`, 'installBundle: my-bundle']);
            expect(pathsOf(props, 'operation-value')).to.deep.equal([]);
        });
    });

    it('runProvisioningScript sends the real replacements', () => {
        const append = cy.spy(FormData.prototype, 'append').log(false);
        cy.runProvisioningScript({
            script: {fileContent: '- createUser: "PASSWORD"', type: 'application/yaml', encoding: 'utf-8', replacements: {PASSWORD: 'replaced-value'}},
            jahiaServer: server()
        });
        cy.then(() => (append.firstCall.args[1] as unknown as Blob).text()).should('equal', '- createUser: "replaced-value"');
    });

    it('executeGroovy shows no replaced secret in its label and its console props', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        cy.executeGroovy('maskSecrets.groovy', {USERNAME: 'jdoe', PASSWORD: 'replaced-value'}, server());
        cy.then(() => {
            const options = logOf(log, 'executeGroovy');
            const props = options.consoleProps();
            expect(options.message).to.not.contain('replaced-value');
            expect(props['Script Content'].trim()).to.equal(`createUser("jdoe", "${MASK}")`);
            expect(pathsOf(props, 'replaced-value')).to.deep.equal([]);
        });
    });

    it('executeGroovy sends the real replacements', () => {
        const append = cy.spy(FormData.prototype, 'append').log(false);
        cy.executeGroovy('maskSecrets.groovy', {USERNAME: 'jdoe', PASSWORD: 'replaced-value'}, server());
        cy.then(() => {
            const file = append.getCalls().find(call => call.args[0] === 'file');
            return (file.args[1] as unknown as Blob).text();
        }).should('contain', 'createUser("jdoe", "replaced-value")');
    });

    it('executeGroovy masks the secrets of its Result', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        Cypress.Commands.overwrite('runProvisioningScript', (() => cy.wrap([{user: 'jdoe', apiToken: 'result-value'}], {log: false})) as Cypress.CommandFnWithOriginalFn<'runProvisioningScript'>);
        cy.executeGroovy('maskSecrets.groovy').should('deep.equal', {user: 'jdoe', apiToken: 'result-value'});
        cy.then(() => {
            Cypress.Commands.overwrite('runProvisioningScript', ((_original: unknown, params: RunProvisioningScriptParams) =>
                runProvisioningScript(params)) as unknown as Cypress.CommandFnWithOriginalFn<'runProvisioningScript'>);
            expect(logOf(log, 'executeGroovy').consoleProps().Result).to.deep.equal({user: 'jdoe', apiToken: MASK});
        });
    });

    it('apolloClient sends the real credentials', () => {
        cy.intercept('POST', '**/modules/graphql', {body: {data: {ok: true}}}).as('graphql');
        cy.then(() => apolloClient({...server(), url: window.location.origin}, {log: false, setCurrentApolloClient: false}))
            .then(client => (client as unknown as ApolloClient<unknown>).query({query: gql`query { ok }`}));
        cy.wait('@graphql').its('request.headers.authorization').should('equal', `Basic ${serverAuth}`);
    });

    it('Log.json masks the secrets of a class instance', () => {
        class User {
            name = 'jdoe';
            password = 'json-value';
        }

        const log = cy.spy(Cypress, 'log').log(false);
        Log.json(Log.LEVEL.INFO, {user: new User()} as unknown as string);
        cy.then(() => {
            const {message} = logOf(log, 'ptf-info');
            expect(message).to.contain('jdoe').and.contain(MASK).and.not.contain('json-value');
        });
    });

    it('Log.json masks the secrets of its object', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        Log.json(Log.LEVEL.INFO, {user: 'jdoe', password: 'json-value'} as unknown as string);
        cy.then(() => {
            const {message} = logOf(log, 'ptf-info');
            expect(message).to.contain('jdoe').and.contain(MASK).and.not.contain('json-value');
        });
    });

    it('cy.apollo masks the secret variables in its label and its Variables', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        const client = {mutate: () => Promise.resolve({data: {ok: true}})};
        cy.wrap(client, {log: false}).apollo({
            mutation: gql`mutation setPassword($user: String, $password: String) { ok }`,
            variables: {user: 'jdoe', password: 's3cret'}
        });
        cy.then(() => {
            const options = logOf(log, 'apollo');
            expect(options.message).to.contain(`"password":"${MASK}"`).and.not.contain('s3cret');
            expect(options.consoleProps().Variables).to.deep.equal({user: 'jdoe', password: MASK});
        });
    });

    it('cy.apollo masks the secrets of its result, and still sends and yields the real values', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        const result = {data: {user: 'jdoe', createToken: 'result-value'}, errors: [{message: 'partial', extensions: {token: 'result-value'}}]};
        const mutate = cy.stub().log(false).resolves(result);
        cy.wrap({mutate}, {log: false}).apollo({
            mutation: gql`mutation createToken($password: String) { createToken }`,
            variables: {password: 'variable-value'}
        }).should('equal', result);
        cy.then(() => {
            expect(mutate.firstCall.args[0].variables).to.deep.equal({password: 'variable-value'});
            const props = logOf(log, 'apollo').consoleProps();
            expect(props.Data).to.deep.equal({user: 'jdoe', createToken: MASK});
            expect(props.Errors[0].message).to.equal('partial');
            expect(pathsOf(props, 'result-value')).to.deep.equal([]);
        });
    });
});
