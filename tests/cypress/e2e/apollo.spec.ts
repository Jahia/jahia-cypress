import {apollo} from '../../../src/support/apollo/apollo';

Cypress.Commands.add('apollo', {prevSubject: 'optional'}, apollo);
Cypress.Commands.overwrite('fixture', (() => cy.wrap('query { name }', {log: false})) as Cypress.CommandFnWithOriginalFn<'fixture'>);

const client = (name: string) => ({query: () => Promise.resolve({data: {name}})});

describe('cy.apollo()', () => {
    it('runs a query file with the client that it receives as subject', () => {
        cy.wrap(client('current'), {log: false}).as('currentApolloClient');
        cy.wrap(client('subject'), {log: false})
            .apollo({queryFile: 'graphql/name.graphql'})
            .its('data.name')
            .should('equal', 'subject');
    });
});
