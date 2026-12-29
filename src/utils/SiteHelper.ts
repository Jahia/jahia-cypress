import {JahiaServer} from '../support';

/**
 * Creates a site using the Groovy fixture. Does nothing when a site with this key exists. The test fails when an
 * earlier run left the site in the default workspace only: call `deleteSite` first, which removes it.
 * @param {string} siteKey Key of the site to create.
 * @param {object} config Template set, server name and default locale of the site, and its languages as a
 * comma-separated list. The server name defaults to `localhost`, and the languages to the locale.
 * @param {JahiaServer} jahiaServer Optional Jahia server that creates the site, such as a node of a cluster.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
// eslint-disable-next-line default-param-last
export const createSite = (siteKey: string, config: {languages?: string, templateSet: string, serverName?: string, locale: string} = {templateSet: 'dx-base-demo-templates', locale: 'en'}, jahiaServer?: JahiaServer): Cypress.Chainable => {
    return cy.executeGroovy('groovy/admin/createSite.groovy', {
        siteKey,
        templateSet: config.templateSet,
        serverName: config.serverName || 'localhost',
        locale: config.locale,
        languages: (config.languages || config.locale).split(',').map(language => language.trim())
    }, jahiaServer);
};

/**
 * Deletes a site using the Groovy fixture. Does nothing when no site has this key.
 * @param {string} siteKey Key of the site to delete.
 * @param {JahiaServer} jahiaServer Optional Jahia server that deletes the site, such as a node of a cluster.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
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

/**
 * Changes the server name of a site using the Groovy fixture. Does nothing when no site has this key.
 * @param {string} siteKey Key of the site to change.
 * @param {object} config The new server name of the site.
 * @param {JahiaServer} jahiaServer Optional Jahia server that changes the site, such as a node of a cluster.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
// eslint-disable-next-line default-param-last
export const editSite = (siteKey: string, config: {serverName: string} = {serverName: 'localhost'}, jahiaServer?: JahiaServer): Cypress.Chainable => {
    return cy.executeGroovy('groovy/admin/editSite.groovy', {siteKey, serverName: config.serverName}, jahiaServer);
};
