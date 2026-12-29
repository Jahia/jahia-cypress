---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed `createUser` silently creating no user when a name or a password contains a quote, a `$` or a `\`.

The other user and group functions accept these characters too. `createUser` now fails the test when its script fails or gives no result. A test that escapes the values of these functions itself must stop doing so. `executeGroovy` and `runProvisioningScript` now insert each value exactly as given, so `$$` stays `$$`.
