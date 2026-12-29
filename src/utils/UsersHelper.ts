/**
 * Grants one or more roles to a principal on a target node.
 * @param {string} pathOrId JCR node path or identifier where roles are granted.
 * @param {Array<string>} roleNames Role names to grant.
 * @param {string} principalName Principal name (user or group) receiving roles.
 * @param {string} principalType Principal type expected by the mutation.
 * @returns {Cypress.Chainable} Cypress chainable for the GraphQL mutation request.
 */
export const grantRoles = (pathOrId: string, roleNames: Array<string>, principalName: string, principalType: string): Cypress.Chainable => {
    cy.log(`Grant role(s) ${roleNames} with principal type ${principalType} to ${principalName} on node ${pathOrId}`);
    return cy.apollo({
        variables: {
            pathOrId: pathOrId,
            roleNames: roleNames,
            principalName: principalName,
            principalType: principalType
        },
        mutationFile: 'graphql/jcr/mutation/grantRoles.graphql'
    });
};

/**
 * Revokes one or more roles from a principal on a target node.
 * @param {string} pathOrId JCR node path or identifier where roles are revoked.
 * @param {Array<string>} roleNames Role names to revoke.
 * @param {string} principalName Principal name (user or group) losing roles.
 * @param {string} principalType Principal type expected by the mutation.
 * @returns {Cypress.Chainable} Cypress chainable for the GraphQL mutation request.
 */
export const revokeRoles = (pathOrId: string, roleNames: Array<string>, principalName: string, principalType: string): Cypress.Chainable => {
    cy.log(`Revoke role(s) ${roleNames} with principal type ${principalType} to ${principalName} on node ${pathOrId}`);
    return cy.apollo({
        variables: {
            pathOrId: pathOrId,
            roleNames: roleNames,
            principalName: principalName,
            principalType: principalType
        },
        mutationFile: 'graphql/jcr/mutation/revokeRoles.graphql'
    });
};

const setAclInheritance = (path: string, inherit: boolean): Cypress.Chainable => {
    return cy.apollo({
        variables: {path: path},
        queryFile: 'graphql/jcr/query/getAclNode.graphql'
    }).then(result => {
        const variables = {pathOrId: path, inherit: String(inherit)};
        if (result?.data?.jcr?.nodeByPath?.children?.nodes?.length > 0) {
            return cy.apollo({variables, mutationFile: 'graphql/jcr/mutation/setAclInheritance.graphql'});
        }

        // A node without a j:acl child already inherits the ACL of its parent
        if (inherit) {
            return cy.wrap(result);
        }

        return cy.apollo({variables, mutationFile: 'graphql/jcr/mutation/createAclNode.graphql'});
    });
};

/**
 * Stops a node from inheriting the roles granted on its ancestors.
 * Only the roles granted on the node itself then apply to it and to its descendants.
 * @param {string} path JCR node path.
 * @returns {Cypress.Chainable} Cypress chainable for the GraphQL request.
 */
export const breakAclInheritance = (path: string): Cypress.Chainable => {
    cy.log(`Break ACL inheritance on node ${path}`);
    return setAclInheritance(path, false);
};

/**
 * Makes a node inherit the roles granted on its ancestors again.
 * @param {string} path JCR node path.
 * @returns {Cypress.Chainable} Cypress chainable for the GraphQL request.
 */
export const restoreAclInheritance = (path: string): Cypress.Chainable => {
    cy.log(`Restore ACL inheritance on node ${path}`);
    return setAclInheritance(path, true);
};

/**
 * Creates a Jahia user using the Groovy fixture. The test fails when the script fails or gives no result.
 * @param {string} userName Username of the user to create.
 * @param {string} password Password for the new user. Defaults to "password" when empty.
 * @param {{name: string, value: string}[]} properties Optional user properties to set on creation.
 * @param {string} siteKey Optional site key for site-scoped user creation.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
export const createUser = (userName: string, password: string, properties: {name: string, value: string}[] = [], siteKey = ''): Cypress.Chainable => {
    cy.log(`Creating ${siteKey === '' ? 'server-level ' : ('site-level:' + siteKey)} user with name ${userName}`);
    return cy.executeGroovy('groovy/admin/createUser.groovy', {
        userName,
        password: password || 'password',
        siteKey,
        properties
    });
};

/**
 * Retrieves the JCR path of a user.
 * @param {string} username Username to look up.
 * @param {string} siteKey Optional site key for site-scoped users.
 * @returns {Cypress.Chainable} Cypress chainable containing the GraphQL query response.
 */
export const getUserPath = (username: string, siteKey = ''): Cypress.Chainable => {
    cy.log(`Getting user path for ${username}`);
    return cy.apollo({
        variables: {
            siteKey,
            username
        },
        queryFile: 'graphql/jcr/query/getUserPath.graphql'
    }
    );
};

/**
 * Deletes a Jahia user using the Groovy fixture.
 * @param {string} userName Username of the user to delete.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
export const deleteUser = (userName: string): Cypress.Chainable => {
    cy.log(`Deleting user ${userName}`);
    return cy.executeGroovy('groovy/admin/deleteUser.groovy', {userName});
};

/**
 * Creates a Jahia users group using the Groovy fixture.
 * @param {string} groupName Group name to create.
 * @param {boolean} hidden Whether the group should be hidden.
 * @param {string} siteKey Optional site key for site-scoped group creation.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
export const createGroup = (groupName: string, hidden?: boolean, siteKey = ''): Cypress.Chainable => {
    cy.log(`Creating ${siteKey === '' ? 'server-level' : ('site-level:' + siteKey)} group ${groupName}`);
    return cy.executeGroovy('groovy/admin/userGroupHelper.groovy', {operation: 'create', groupName, hidden: Boolean(hidden), siteKey});
};

/**
 * Deletes a Jahia users group using the Groovy fixture.
 * @param {string} groupName Group name to delete.
 * @param {string} siteKey Optional site key for site-scoped group deletion.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
export const deleteGroup = (groupName: string, siteKey = ''): Cypress.Chainable => {
    cy.log(`Deleting ${siteKey === '' ? 'server-level' : ('site-level:' + siteKey)} group ${groupName}`);
    return cy.executeGroovy('groovy/admin/userGroupHelper.groovy', {operation: 'delete', groupName, siteKey});
};

/**
 * Adds an existing user to a group using the Groovy fixture.
 * @param {string} userName Username to add to the group.
 * @param {string} groupName Group receiving the user.
 * @param {string} siteKey Optional site key for site-scoped group membership.
 * @returns {Cypress.Chainable} Cypress chainable for the script result. The test fails when the script fails.
 */
export const addUserToGroup = (userName: string, groupName: string, siteKey = ''): Cypress.Chainable => {
    cy.log(`Add user ${userName} to ${siteKey === '' ? 'server-level' : ('site-level:' + siteKey)} group ${groupName}`);
    return cy.executeGroovy('groovy/admin/addUserToGroup.groovy', {userName, groupName, siteKey});
};
