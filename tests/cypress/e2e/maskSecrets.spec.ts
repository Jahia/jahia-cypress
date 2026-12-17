import gql from 'graphql-tag';
import {apollo} from '../../../src/support/apollo/apollo';
import {apolloClient} from '../../../src/support/apollo/apolloClient';
import {isSecretKey, MASK, maskSecrets} from '../../../src/support/maskSecrets';

Cypress.Commands.add('apollo', {prevSubject: 'optional'}, apollo);

// Key names observed in the Cypress tests of Jahia repositories
const secretKeys = [
    'password', 'PASSWORD', 'pass', 'userPassword', 'rootPassword', 'ROOT_PASSWORD', 'SUPER_USER_PASSWORD',
    'jCustomerPassword', 'fullPassword', 'PASSWORD_PLACEHOLDER', 'passwd', 'pwd',
    'token', 'apiToken', 'jahiaApiToken', 'viewerToken', 'toolAccessToken', 'cloudActionsToken',
    'confirmationToken', 'expiredToken', 'disabledToken', 'noViewToken', 'UNKNOWN_TOKEN',
    'secret', 'SECRET_VALUE', 'credentials', 'Authorization', 'authorization', 'gateBasicAuth', 'auth',
    'apiKey', 'API_KEY', 'x-api-key'
];
const visibleKeys = [
    'tokenName', 'TOKEN_NAME', 'TOKEN_LABEL', 'tokenState', 'TOKENID_PLACEHOLDER',
    'authenticated', 'authentication', 'siteKey', 'username', 'url', 'TOKEN_KEY', 'otpauthUri'
];

const logOf = (log: sinon.SinonSpy, name: string) => log.getCalls()
    .map(call => call.args[0])
    .find(options => options?.name === name);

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
