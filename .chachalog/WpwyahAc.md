---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": patch
---

Fixed deleteSite so that it also removes a site that exists in the default workspace but not in live, instead of skipping it silently
