import {JahiaServer} from '../support';

// eslint-disable-next-line default-param-last
export const createSite = (siteKey: string, config: {languages?: string, templateSet: string, serverName: string, locale: string} = {templateSet: 'dx-base-demo-templates', serverName: 'localhost', locale: 'en'}, jahiaServer?: JahiaServer): Cypress.Chainable => {
    return cy.executeGroovy('groovy/admin/createSite.groovy', {
        siteKey,
        templateSet: config.templateSet,
        serverName: config.serverName,
        locale: config.locale,
        languages: (config.languages || config.locale).split(',').map(language => language.trim())
    }, jahiaServer);
};

export const deleteSite = (siteKey: string, jahiaServer?: JahiaServer): Cypress.Chainable => {
    return cy.executeGroovy('groovy/admin/deleteSite.groovy', {siteKey}, jahiaServer);
};

export const enableModule = (moduleName: string, siteKey: string, jahiaServer?: JahiaServer): void => {
    cy.runProvisioningScript({
        script: {
            fileContent: '- enable: "' + moduleName + '"\n  site: "' + siteKey + '"',
            type: 'application/yaml'
        },
        jahiaServer
    });
};

export const disableModule = (moduleName: string, siteKey: string): void => {
    cy.apollo({
        mutationFile: 'graphql/jcr/mutation/disableModule.graphql',
        variables: {moduleName, pathOrId: `/sites/${siteKey}`}
    });
};

// eslint-disable-next-line default-param-last
export const editSite = (siteKey: string, config: {serverName: string} = {serverName: 'localhost'}, jahiaServer?: JahiaServer): Cypress.Chainable => {
    return cy.executeGroovy('groovy/admin/editSite.groovy', {siteKey, serverName: config.serverName}, jahiaServer);
};
