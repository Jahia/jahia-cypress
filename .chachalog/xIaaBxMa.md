---
# Allowed version bumps: patch, minor, major
"@jahia/cypress": minor
---

Added `addMinimalPage` to create a page with an area of content in one call. Only the parent is required: the name, title and text come from `jfaker`, the template defaults to `simple`, the language to `en` and the area to `area-main`, with one text node. It yields the page, its area and the area content, generated values included.
