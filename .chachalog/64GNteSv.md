---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed `getJahiaVersion()`, which replaced the current Apollo client of the test and returned no version when its GraphQL query failed. It now fails with the error of the query, and so does the version check of `modSince.enable()`.
