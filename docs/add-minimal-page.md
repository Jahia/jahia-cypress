# addMinimalPage

`addMinimalPage` adds a `jnt:page` with an area of content under it in one call: the smallest page a
test can render and assert on. Only the parent is required. The generated values come from
[`jfaker`](./jfaker.md) with `safe: true`, so two runs are very unlikely to create the same page,
and an injection run leaves them plain faker values.

It yields every value it used, the generated ones included, and the identifier of the page, so a
test reads the name, the title or the text back instead of building them itself.

## Usage

```typescript
import {addMinimalPage, createSite, deleteSite, jfaker} from '@jahia/cypress';

const SITE_KEY = jfaker.internet.domainWord({safe: true});

// The default template set of createSite, dx-base-demo-templates, displays area-main
before(() => createSite(SITE_KEY));
after(() => deleteSite(SITE_KEY));

it('renders the page text', () => {
    cy.login();
    addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`}).then(page => {
        cy.visit(`/cms/render/default/${page.language}${page.path}.html`);
        cy.contains(page.area.content[0].properties[0].value);
    });
});
```

## Options

`addMinimalPage(options, apolloOptions?)`. `apolloOptions` is forwarded to `cy.apollo`.

| Option           | Default                                                                                         |
|------------------|-------------------------------------------------------------------------------------------------|
| `parentPathOrId` | Required: the path or the identifier of the parent node.                                        |
| `name`           | `jfaker.internet.domainWord({safe: true})`                                                      |
| `template`       | `home`                                                                                          |
| `title`          | `jfaker.lorem.words({safe: true})`, stored in `language`                                        |
| `language`       | `en`                                                                                            |
| `area`           | `area-main`, created as a `jnt:contentList`                                                     |
| `areaContent`    | One `jnt:text` named `text`, whose text is `jfaker.lorem.sentence({safe: true})` in `language`  |
| `properties`     | None. Extra page properties, such as a title in a second language.                              |
| `children`       | None. Extra nodes, added under the page after the area.                                         |
| `mixins`         | None. Mixins applied to the page.                                                               |

`area` and `areaContent` default independently: pass `area` alone and the generated text goes in the
area it names. `areaContent: []` adds an empty area.

## Template sets

The default `home` template and `area-main` area are what the local `addSimplePage` wrappers of
jahia-ee, client-cache-control and site-settings-seo create. The page shows the text only when its
template displays the area, and that depends on the template set of the site:

| Template set of the site                                | Area its `home` template displays | Pass                    |
|---------------------------------------------------------|-----------------------------------|-------------------------|
| `dx-base-demo-templates` (Digitall, `createSite` default) | `area-main`                       | nothing                 |
| `templates-system`, `qa-simpleTemplatesSet`             | `pagecontent`                     | `area: 'pagecontent'`   |
| `templates-web-blue`                                    | `maincontent`                     | `area: 'maincontent'`   |

`dx-base-demo-templates` comes with the Digitall modules, which the Jahia image ships. A test that only
reads the content by its path, and never displays the page, keeps the default on any template set. A
test template set that names its templates otherwise takes `template`, such as `template: 'simple'`.

## Result

The command yields an `AddMinimalPageResult`:

```typescript
{
    uuid: '0f6a3c1e-5b7d-4e0a-9c55-2f1d8b7e4a90',
    parentPathOrId: '/sites/mySite/home',
    path: '/sites/mySite/home/grim-backbone',
    name: 'grim-backbone',
    template: 'home',
    title: 'tempora vero ultio',
    language: 'en',
    properties: [],
    mixins: [],
    children: [],
    area: {
        name: 'area-main',
        path: '/sites/mySite/home/grim-backbone/area-main',
        content: [{
            name: 'text',
            primaryNodeType: 'jnt:text',
            properties: [{name: 'text', type: 'STRING', value: 'Thermae cilicium caveo.', language: 'en'}]
        }]
    }
}
```

`path` and `area.path` are built from the parent and the names, so they are set only when the parent
is given by path. The default text is at `` `${page.area.path}/text` ``.

The template and the title are set through `template` and `title`, never through `properties`,
because the command sends its own `j:templateName` and `jcr:title`.

`uuid` is the identifier that Jahia gave to the page. It is set for a parent given by path or by
identifier, so a test can reference the page, such as in the `j:node` of a `jnt:nodeLink`.

The other values are the ones sent to Jahia, not values read back. `properties` and `children` are the
caller's extra ones: they hold neither the `j:templateName` and `jcr:title` that the command derives
nor the area.

When Jahia does not create the page, the command fails the test whatever the `errorPolicy`. Its
message names the error of the mutation when the policy keeps it, which `ignore` does not. The page, the area and the content are one mutation: when a child fails, Jahia
keeps no page. A test that expects Jahia to refuse a page calls `addPage` and reads its result: with
the default `errorPolicy` it yields the caught `Error`, so the test asserts its `message`, and it
yields `errors` only with `errorPolicy: 'all'`.

## Examples

Another language: the title and the default text are stored in `fr`.

```typescript
addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`, language: 'fr'});
```

The generated text in another area:

```typescript
addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`, area: 'pagecontent'});
```

Your own content, of any node type:

```typescript
addMinimalPage({
    parentPathOrId: `/sites/${SITE_KEY}/home`,
    areaContent: [{
        name: 'intro',
        primaryNodeType: 'jnt:bigText',
        properties: [{name: 'text', type: 'STRING', value: `<p>${jfaker.lorem.paragraph()}</p>`, language: 'en'}]
    }]
});
```

A second title language, a mixin and an extra list:

```typescript
addMinimalPage({
    parentPathOrId: `/sites/${SITE_KEY}/home`,
    properties: [{name: 'jcr:title', type: 'STRING', value: jfaker.lorem.words(), language: 'fr'}],
    mixins: ['jmix:sitemap'],
    children: [{name: 'sidebar', primaryNodeType: 'jnt:contentList'}]
});
```

A subpage under a generated page:

```typescript
addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`}).then(parent =>
    addMinimalPage({parentPathOrId: parent.path})
);
```

## When to use addPage instead

`addPage` is the low-level command that `addMinimalPage` builds on. It sets no defaults and adds no
structure of its own: the caller describes the whole tree under the page in `children`. Use it to
build a complex page, such as several areas, nested lists or content that references other nodes.
Use `addMinimalPage` when a test only needs a page that renders some content.

## Notes

- The generated values stay plain faker values in an injection run, because the page is the setup of
  a test, not its subject. A test that wants a payload in the page passes it, such as
  `title: jfaker.lorem.words()`, and the command stores every value it is given as it is.
- The assertion of a value you pass is yours. `cy.contains` collapses each run of whitespace in the
  page text to one space, and not in the value, so a value with such runs needs the same treatment,
  such as `cy.contains(value.replace(/\s+/g, ' ').trim())`. A rich-text value, such as the one of a
  `jnt:bigText`, may be filtered when Jahia saves it, so the page may not display it raw.
- A test that adds many pages under one parent can pass `name` itself.
