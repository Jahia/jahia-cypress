---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed the Cypress command log so it shows `***` instead of the values of variables and properties named as secrets. The Cypress plugin no longer prints the root password, and by default a failed provisioning call no longer lists its request headers.
