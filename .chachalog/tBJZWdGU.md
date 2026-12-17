---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": minor
---

Fixed `cy.installModule()`, `cy.installAndStartModule()` and `cy.uninstallModule()`, which Jahia releases before 8.2.3.0 ignored without an error. They now send the provisioning operation that the running Jahia release supports, and the new `getJahiaRelease()` and `getModuleProvisioningKeys()` yield that release and its operations. When no release is cached, these commands, `startModule()` and `stopModule()` read it from GraphQL, and they fail when the query fails or reports no release. Also fixed `cy.apollo()`, which ran a `queryFile` or a `mutationFile` on the current client instead of the client that `cy.apolloClient()` yielded to it. `getJahiaVersion()` no longer replaces the current Apollo client of the test. It now fails with the error of a failed query, and so does the version check of `modSince.enable()`.
