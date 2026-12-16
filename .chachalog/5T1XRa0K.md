---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed `cy.apollo()` with a `queryFile` or a `mutationFile`, which ran on the current client instead of the client that `cy.apolloClient()` yielded to it.
