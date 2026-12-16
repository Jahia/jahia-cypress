---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": minor
---

Fixed the module install and uninstall commands, which Jahia releases before 8.2.3.0 ignored without an error. They now send the provisioning operation that the running Jahia release supports.
