/** Cypress environment variable key used to store the current Jahia version. */
export const JAHIA_VERSION_ENV_VAR = 'CYPRESS_JAHIA_VERSION';

/**
 * Fetches the Jahia version using a GraphQL query.
 * @returns Cypress.Chainable that resolves to the Jahia version record (e.g., release: "8.0.0", ...).
 * @note In rare cases tests might override baseUrl (e.g. when Jahia is configured with custom context path,
 *       but spec want to use just a host, without the context path), e.g.:
 *       it('Crawl pages', {baseUrl: serverURL.origin}, () => { ... })
 *       In such case(s) this call will fail because the GraphQL endpoint will not be found at the root of the host.
 *       To prevent such failure, we ensure GraphQL client uses full Jahia url as configured in env variable.
 *       The query runs on a client of its own, so the current Apollo client of the test stays current.
 * @throws {Error} When the GraphQL query fails
 */
export const getJahiaVersion = (): Cypress.Chainable => {
    return cy.apolloClient({url: Cypress.env('JAHIA_URL') || Cypress.config().baseUrl}, {log: true, setCurrentApolloClient: false}).apollo({
        fetchPolicy: 'no-cache',
        queryFile: 'graphql/jcr/query/getJahiaVersion.graphql'
    }).then(result => {
        // A failed query resolves here as an Error instead of failing
        if (result instanceof Error) {
            throw new Error(`getJahiaVersion: the GraphQL query of the Jahia version failed: ${result.message}`);
        }

        return result?.data?.admin.jahia.version;
    });
};

/**
 * Stores a Jahia release, without the `-SNAPSHOT` suffix, in `Cypress.env(JAHIA_VERSION_ENV_VAR)`.
 * @param {string} release - The Jahia release, e.g. '8.2.3.0' or '8.2.4.0-SNAPSHOT'
 */
export const cacheJahiaRelease = (release: string): void => {
    Cypress.env(JAHIA_VERSION_ENV_VAR, release.replace('-SNAPSHOT', ''));
};

/**
 * Returns the cached Jahia release. Synchronous: it reads what cacheJahiaRelease() stored, so it is
 * valid in a test or a hook, not while the spec file loads. modSince.enable() caches it in a root before().
 * @returns {string | undefined} The Jahia release, e.g. '8.2.3.0', or undefined when none is cached
 */
export const resolveJahiaRelease = (): string | undefined => {
    const release = Cypress.env(JAHIA_VERSION_ENV_VAR);
    return typeof release === 'string' && release.trim() !== '' ? release : undefined;
};

/**
 * Yields the cached Jahia release, or fetches it from the GraphQL API and caches it without the
 * `-SNAPSHOT` suffix. Caches nothing when GraphQL reports no release: an empty cache skips every
 * gated test, while a placeholder release would run the ones gated on an upper bound such as '<8.2.4'.
 * @returns {Cypress.Chainable<string | undefined>} The release, e.g. '8.2.3.0', or undefined when GraphQL reports none
 * @throws {Error} When the GraphQL query fails
 */
export const ensureJahiaRelease = (): Cypress.Chainable<string | undefined> => {
    const cachedRelease = resolveJahiaRelease();
    if (cachedRelease) {
        return cy.wrap<string | undefined>(cachedRelease, {log: false});
    }

    return getJahiaVersion().then(version => {
        if (version?.release) {
            cacheJahiaRelease(version.release);
        }

        // Wrapped, because a then() callback that returns undefined yields the previous subject instead
        return cy.wrap<string | undefined>(resolveJahiaRelease(), {log: false});
    });
};
