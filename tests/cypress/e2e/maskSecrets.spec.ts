import {ApolloClient} from '@apollo/client/core';
import gql from 'graphql-tag';
import {apollo} from '../../../src/support/apollo/apollo';
import {apolloClient} from '../../../src/support/apollo/apolloClient';
import {isSecretKey, MASK, maskSecrets, maskSecretsInText} from '../../../src/support/maskSecrets';
import {executeGroovy} from '../../../src/support/provisioning/executeGroovy';
import {runProvisioningScript, RunProvisioningScriptParams} from '../../../src/support/provisioning/runProvisioningScript';
import env from '../../../src/plugins/env';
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
    'tokens', 'apiTokens', 'TOKEN_PLACEHOLDER', '$TOKEN$', '{{token}}', 'API.TOKEN', 'cookie', 'Set-Cookie',
    'dbPass', 'userPwd', 'userPasswd', 'Proxy-Authorization',
    'TOKEN_VALUE', 'TOKEN_1', 'password2', 'passphrase', 'privateKey', 'AWS_ACCESS_KEY_ID', 'jwt', 'userJwt'
];
const visibleKeys = [
    'tokenName', 'TOKEN_NAME', 'TOKEN_LABEL', 'tokenState', 'TOKENID_PLACEHOLDER',
    'authenticated', 'authentication', 'siteKey', 'username', 'url', 'TOKEN_KEY', 'otpauthUri',
    'useCookie', 'cookieName', 'PLACEHOLDER', 'value', 'values', '1'
];

const logOf = (log: sinon.SinonSpy, name: string) => log.getCalls()
    .map(call => call.args[0])
    .find(options => options?.name === name);

const finalLabelOf = (log: sinon.SinonSpy, name: string): string =>
    log.returnValues[log.getCalls().findIndex(call => call.args[0]?.name === name)].get('message');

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

    it('masks a value of any type under a secret key', () => {
        expect(maskSecrets({password: ['a'], token: 42, secret: '', pass: {a: 1}}))
            .to.deep.equal({password: MASK, token: MASK, secret: MASK, pass: MASK});
    });

    it('masks an object with no prototype, and copies an array that contains itself', () => {
        const bare = Object.assign(Object.create(null), {password: 'p'});
        expect(maskSecrets(bare).password).to.equal(MASK);
        const list: unknown[] = [{password: 'p'}];
        list.push(list);
        const masked = maskSecrets(list);
        expect(masked[0]).to.deep.equal({password: MASK});
        expect(masked[1]).to.equal(masked);
    });

    [
        {text: 'tokens: ["t-1", "t]2"]\nuser: jdoe', masked: `tokens: ${MASK}\nuser: jdoe`},
        {text: 'credentials: {login: a, code: b}\nuser: jdoe', masked: `credentials: ${MASK}\nuser: jdoe`},
        {text: 'password: \'it\'\'s\'\nuser: jdoe', masked: `password: ${MASK}\nuser: jdoe`},
        {text: '{"a":{"token":1,"user":"jdoe"},"tokens":["t"]}', masked: JSON.stringify({a: {token: MASK, user: 'jdoe'}, tokens: MASK}, null, 2)}
    ].forEach(({text, masked}) => {
        it(`masks the text ${text}`, () => {
            expect(maskSecretsInText(text)).to.equal(masked);
        });
    });

    it('masks a long text quickly', () => {
        const fields = Array.from({length: 20000}, (_, i) => `"field${i}":${i}`).join(',');
        const start = Date.now();
        expect(maskSecretsInText(`- {${fields},"password":"p"}`).endsWith(`"password":${MASK}}`)).to.equal(true);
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
            expect(props.Replacements).to.deep.equal([`maskSecrets.groovy: {"USERNAME":"jdoe","PASSWORD":"${MASK}"}`]);
            expect(finalLabelOf(log, 'runProvisioningScript')).to.contain('✅').and.not.contain('replaced-value');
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
                expect(finalLabelOf(log, 'runProvisioningScript')).to.contain('✅').and.not.contain('text, value');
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
            expect(finalLabelOf(log, 'executeGroovy')).to.contain('✅').and.contain(MASK).and.not.contain('replaced-value');
            expect(props['Script Content'].trim()).to.equal(`createUser("jdoe", "${MASK}")`);
            expect(pathsOf(props, 'replaced-value')).to.deep.equal([]);
        });
    });

    [undefined, null].forEach(replacements => {
        it(`executeGroovy shows the script as it is with ${replacements} replacements`, () => {
            const log = cy.spy(Cypress, 'log').log(false);
            cy.executeGroovy('maskSecrets.groovy', replacements, server());
            cy.then(() => {
                const props = logOf(log, 'executeGroovy').consoleProps();
                expect(props['Script Content'].trim()).to.equal('createUser("USERNAME", "PASSWORD")');
                expect(props.Replacements).to.deep.equal({});
            });
        });
    });

    it('runProvisioningScript fails with the status and the answer, and no credentials', done => {
        const log = cy.spy(Cypress, 'log').log(false);
        cy.on('fail', error => {
            try {
                expect(error.message).to.contain('401').and.contain('/modules/api/provisioning').and.contain('done');
                expect(error.message).to.not.contain(serverAuth).and.not.contain('session-value');
                expect(finalLabelOf(log, 'runProvisioningScript')).to.contain('❌');
                done();
            } catch (e) {
                done(e);
            }
        });
        cy.runProvisioningScript({script: [{installBundle: 'my-bundle'}], jahiaServer: server(), requestOptions: {headers: {'x-status': '401'}}});
    });

    it('runProvisioningScript yields a failed response when the caller asks for it', () => {
        cy.runProvisioningScript({
            script: [{installBundle: 'my-bundle'}],
            jahiaServer: server(),
            requestOptions: {headers: {'x-status': '500'}, failOnStatusCode: false}
        }).its('status').should('equal', 500);
    });

    it('the env plugin does not print the password', () => {
        const print = cy.spy(console, 'log').log(false);
        const earlier = {...process.env};
        Object.assign(process.env, {JAHIA_URL: 'http://jahia.test', SUPER_USER_PASSWORD: 'env-value'});
        const config = env(null, {env: {}} as Cypress.PluginConfigOptions);
        process.env = earlier;
        expect(config.env.SUPER_USER_PASSWORD).to.equal('env-value');
        expect(print.getCalls().map(call => call.args.join(' '))).to.include(`SUPER_USER_PASSWORD = ${MASK}`);
        expect(pathsOf(print.getCalls().map(call => call.args), 'env-value')).to.deep.equal([]);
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
        Log.json(Log.LEVEL.INFO, {user: new User()});
        cy.then(() => {
            const {message} = logOf(log, 'ptf-info');
            expect(message).to.contain('jdoe').and.contain(MASK).and.not.contain('json-value');
        });
    });

    it('Log.json masks the secrets of its object', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        Log.json(Log.LEVEL.INFO, {user: 'jdoe', password: 'json-value'});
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
            expect(finalLabelOf(log, 'apollo')).to.contain('✅').and.contain(`"password":"${MASK}"`);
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

    it('cy.apollo masks the secrets of an error, and still yields the error', () => {
        const log = cy.spy(Cypress, 'log').log(false);
        const error = Object.assign(new Error('refused'), {
            graphQLErrors: [{message: 'partial', extensions: {token: 'error-value'}}],
            networkError: Object.assign(new Error('network'), {result: {password: 'error-value'}})
        });
        cy.wrap({mutate: () => Promise.reject(error)}, {log: false}).apollo({mutation: gql`mutation { ok }`}).should('equal', error);
        cy.then(() => {
            const props = logOf(log, 'apollo').consoleProps();
            expect(props.Yielded.message).to.equal('refused');
            expect(props.Yielded.networkError).to.deep.equal({message: 'network', result: {password: MASK}});
            expect(pathsOf(props, 'error-value')).to.deep.equal([]);
        });
    });
});
