import {
    JAHIA_LOG_MARKER_ENABLED,
    disableLogMarker,
    enableLogMarker,
    escapeGroovyString,
    logMarker
} from '../../../src/support/jahiaLog';

describe('jahiaLog marker escaping', () => {
    it('leaves a plain title unchanged', () => {
        expect(escapeGroovyString('creates a site')).to.equal('creates a site');
    });

    it('escapes a double quote, which would end the Groovy string', () => {
        expect(escapeGroovyString('purges older than "retentionInMonths"')).to.equal('purges older than \\"retentionInMonths\\"');
    });

    it('escapes a dollar sign, which would start a GString interpolation', () => {
        expect(escapeGroovyString('renders ${title} and $name')).to.equal('renders \\${title} and \\$name');
    });

    it('escapes a backslash before the characters it would otherwise escape', () => {
        expect(escapeGroovyString('path C:\\temp\\"x"')).to.equal('path C:\\\\temp\\\\\\"x\\"');
    });

    it('escapes line breaks, which a double-quoted Groovy string cannot hold', () => {
        expect(escapeGroovyString('first\r\nsecond')).to.equal('first\\r\\nsecond');
    });
});

describe('jahiaLog marker switch', () => {
    let calls: unknown[][];

    // No support file registers the real command here: this stub records each call
    Cypress.Commands.add('executeGroovy', (...args: unknown[]) => {
        calls.push(args);
    });

    beforeEach(() => {
        calls = [];
        Cypress.env(JAHIA_LOG_MARKER_ENABLED, undefined);
    });

    it('logs a marker when the env key is unset', () => {
        logMarker('unset');
        cy.then(() => {
            expect(calls).to.have.length(1);
            expect(calls[0][0]).to.equal('groovy/logger.groovy');
            expect(calls[0][1]).to.deep.equal({MESSAGE: 'unset'});
            expect(calls[0][3]).to.deep.equal({failOnError: false});
        });
    });

    it('logs no marker after disableLogMarker()', () => {
        disableLogMarker();
        logMarker('disabled');
        cy.then(() => expect(calls).to.have.length(0));
    });

    it('logs no marker when the env key is the string false, as set at launch', () => {
        Cypress.env(JAHIA_LOG_MARKER_ENABLED, 'false');
        logMarker('string false');
        cy.then(() => expect(calls).to.have.length(0));
    });

    it('logs markers again after enableLogMarker()', () => {
        disableLogMarker();
        enableLogMarker();
        logMarker('enabled');
        cy.then(() => expect(calls).to.have.length(1));
    });
});
