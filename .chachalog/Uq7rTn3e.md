---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed `createUser` silently creating no user when a name or a password contains a quote, a `$` or a `\`.

The other user and group functions accept these characters too, so tests must no longer escape them. `createUser` now fails the test when its script fails or gives no result.
