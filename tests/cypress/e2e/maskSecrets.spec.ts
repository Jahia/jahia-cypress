import gql from 'graphql-tag';
import {apollo} from '../../../src/support/apollo/apollo';
import {apolloClient} from '../../../src/support/apollo/apolloClient';
import {isSecretKey, MASK, maskSecrets} from '../../../src/support/maskSecrets';
import {executeGroovy} from '../../../src/support/provisioning/executeGroovy';
import {runProvisioningScript} from '../../../src/support/provisioning/runProvisioningScript';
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
});
