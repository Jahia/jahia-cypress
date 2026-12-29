---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": major
---

Changed `executeGroovy` to fail the test when a Groovy script fails. Pass `{failOnError: false}` where a test expects the failure.

Fixed the site functions for values that contain a quote or a `$`.

A project that runs the user, group or site scripts of `groovy/admin/` itself, or keeps a copy of them in its fixtures, must call the matching function instead and delete its copies. "Upgrading to 9.0.0" in the `executeGroovy` documentation gives the steps.
