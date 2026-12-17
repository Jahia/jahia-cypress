---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": minor
---

Fixed `cy.installModule()`, `cy.installAndStartModule()` and `cy.uninstallModule()` on Jahia releases before 8.2.3.0. They now send the operation that the running release supports, and the new `getJahiaRelease()` and `getModuleProvisioningKeys()` yield that release and its operations. A spec that calls `registerSupport()` now fails when the query of the Jahia version fails, where it skipped its version-gated tests before, so check `JAHIA_URL` and `SUPER_USER_PASSWORD` on such a failure. Also fixed `cy.apollo()`, which ran a `queryFile` or a `mutationFile` on the current client instead of the client that it was given.
