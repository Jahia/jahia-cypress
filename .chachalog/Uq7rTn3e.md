---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed `createUser` and the other user and group functions for names, passwords and properties that contain a quote, a `$` or a `\`. `createUser` now fails the test when its script fails. A test that escapes these values itself must stop doing so.
