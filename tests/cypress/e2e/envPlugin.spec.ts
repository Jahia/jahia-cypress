import env from '../../../src/plugins/env';
import {describeSecret} from '../../../src/secrets';

describe('environment plugin', () => {
    const logged = (): string => (console.log as unknown as sinon.SinonStub).getCalls().map(call => call.args.join(' ')).join('\n');
    const pluginConfig = (): Cypress.PluginConfigOptions => ({env: {}} as Cypress.PluginConfigOptions);

    beforeEach(() => {
        cy.stub(console, 'log');
        cy.stub(console, 'warn');
        delete process.env.JAHIA_URL;
        delete process.env.SUPER_USER_PASSWORD;
    });

    it('describes a credential by its length, and an empty or a missing one as not set', () => {
        expect(describeSecret('s3cret')).to.equal('set, 6 characters');
        expect(describeSecret('')).to.equal('not set');
        expect(describeSecret(undefined)).to.equal('not set');
    });

    it('logs the length of the password of the environment and never its value', () => {
        process.env.JAHIA_URL = 'http://jahia:8080';
        process.env.SUPER_USER_PASSWORD = 'a-secret-value';

        const config = env(undefined, pluginConfig());

        expect(config.env.SUPER_USER_PASSWORD).to.equal('a-secret-value');
        expect(logged()).to.contain('SUPER_USER_PASSWORD = set, 14 characters');
        expect(logged()).not.to.contain('a-secret-value');
        expect(logged()).to.contain('JAHIA_URL = http://jahia:8080');
    });

    it('logs a password that the environment does not define as not set', () => {
        process.env.JAHIA_URL = 'http://jahia:8080';

        env(undefined, pluginConfig());

        expect(logged()).to.contain('SUPER_USER_PASSWORD = not set');
    });

    it('logs the length of the default password and never its value', () => {
        const config = env(undefined, pluginConfig());

        expect(logged()).to.contain(`SUPER_USER_PASSWORD = set, ${config.env.SUPER_USER_PASSWORD.length} characters`);
        expect(logged()).not.to.contain(config.env.SUPER_USER_PASSWORD);
    });
});
