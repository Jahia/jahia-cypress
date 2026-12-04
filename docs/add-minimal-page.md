# addMinimalPage

`addMinimalPage` adds a `jnt:page` with an area of content under it in one call: the smallest page a
test can render and assert on. Only the parent is required. Every other value has a default, and
the generated ones come from [`jfaker`](./jfaker.md), so two runs never create the same page and an
injection run puts its payloads into the title and the text.

It yields every value it used, the generated ones included, so a test reads the name, the title or
the text back instead of building them itself.

## Usage

```typescript
import {addMinimalPage, createSite, deleteSite, jfaker} from '@jahia/cypress';

const SITE_KEY = jfaker.internet.domainWord({safe: true});

before(() => createSite(SITE_KEY, {templateSet: 'templates-web-blue', locale: 'en', serverName: 'localhost'}));
after(() => deleteSite(SITE_KEY));

it('renders the page text', () => {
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
| `template`       | `simple`                                                                                        |
| `title`          | `jfaker.lorem.words()`, stored in `language`                                                    |
| `language`       | `en`                                                                                            |
| `area`           | `area-main`, created as a `jnt:contentList`                                                     |
| `areaContent`    | One `jnt:text` named `text`, whose text is `jfaker.lorem.sentence()` in `language`              |
| `properties`     | None. Extra page properties, such as a title in a second language.                              |
| `children`       | None. Extra nodes, added under the page after the area.                                         |
| `mixins`         | None. Mixins applied to the page.                                                               |

`area` and `areaContent` default independently: pass `area` alone and the generated text goes in the
area it names. `areaContent: []` adds an empty area.

## Result

The command yields an `AddMinimalPageResult`:

```typescript
{
    parentPathOrId: '/sites/mySite/home',
    path: '/sites/mySite/home/grim-backbone',
    name: 'grim-backbone',
    template: 'simple',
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
is given by path. With a parent given by its identifier, both are `undefined`. The default text is
at `` `${page.area.path}/text` ``.

The result holds the values sent to Jahia, not values read back. With an `errorPolicy` that lets a
failed mutation through, it describes a page that may not exist.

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

- The name keeps its faker form in an injection run (`safe: true`), because it goes in the path of
  the page. The title and the text take the payload, so an assertion on them in such a run may need
  [`jfaker.escape()`](./jfaker.md#escapestr-string-string).
- A generated name is not guaranteed unique. A test that adds many pages under one parent can pass
  `name` itself.
