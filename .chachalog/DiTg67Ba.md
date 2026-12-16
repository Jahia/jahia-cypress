---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": minor
---

Added `getJahiaRelease()` and `getModuleProvisioningKeys()`, which yield the running Jahia release and the provisioning keys that it supports. When no release is cached, the module commands, `startModule()` and `stopModule()` now read it from GraphQL, and they fail when GraphQL reports none.
