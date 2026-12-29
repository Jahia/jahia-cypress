---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed `apolloClient`, `cy.apollo`, `runProvisioningScript`, `executeGroovy` and `Log.json` so that the Cypress command log shows `***` instead of the value of each variable, replacement, header or property whose name denotes a secret, such as `password` or `token`. The data that `cy.apollo` returns is still shown as it is.
