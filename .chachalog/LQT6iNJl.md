---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": major
---

Fixed `createUser` and the other user, group and site functions for names and passwords that contain a quote or a `$`. A Groovy script that fails now fails the test: pass `{failOnError: false}` to `executeGroovy` where a test expects the failure. A project that runs the scripts of `groovy/admin/` itself, or keeps a copy of them in its fixtures, calls the matching function instead and deletes its copies, as "Upgrading to 9.0.0" in the `executeGroovy` documentation explains.
