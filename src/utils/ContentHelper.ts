import {ApolloOptions} from '../support';
import {jfaker} from '../support/jfaker';
import {addNode} from './JCRHelper';

export type AddPageOptions = {
    /** Path or identifier of the node the page is added under. */
    parentPathOrId: string;
    /** JCR name of the page node — the last segment of its path. */
    name: string;
    /** Value of `j:templateName`. Required: `jnt:page` declares it mandatory. */
    template: string;
    /** Value of `jcr:title`. Set without `language`, it is stored unlocalized and read back in every language. */
    title?: string;
    /** Language of `title`. */
    language?: string;
    /** Extra properties, set alongside the ones this helper derives. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    properties?: any [];
    /** Nodes added under the page, in `addNode`'s `InputJCRNode` shape. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    children?: any [];
    /** Mixins applied to the page node. */
    mixins?: string [];
};

/**
 * Add a `jnt:page`, deriving `j:templateName` from `template` and `jcr:title` from
 * `title`/`language`. Everything else — `properties`, `children`, `mixins` — reaches `addNode`
 * untouched: the helper imposes no page structure, so a caller that needs an area, a text node
 * or a second title language passes it in.
 *
 * @param options the page to add
 * @param apolloOptions options forwarded to `cy.apollo`
 * @returns the `addNode` mutation result
 */
export const addPage = (options: AddPageOptions, apolloOptions: ApolloOptions = {}): Cypress.Chainable => {
    const {parentPathOrId, name, template, title, language, properties = [], children = [], mixins = []} = options;

    const pageProperties = [...properties, {name: 'j:templateName', type: 'STRING', value: template}];
    if (title !== undefined) {
        const titleProperty: Record<string, string> = {name: 'jcr:title', type: 'STRING', value: title};
        if (language !== undefined) {
            titleProperty.language = language;
        }

        pageProperties.push(titleProperty);
    }

    return addNode({
        parentPathOrId: parentPathOrId,
        name: name,
        primaryNodeType: 'jnt:page',
        properties: pageProperties,
        children: children,
        mixins: mixins
    }, apolloOptions);
};

export type AddMinimalPageOptions = Pick<AddPageOptions, 'parentPathOrId'> & Partial<Omit<AddPageOptions, 'parentPathOrId'>> & {
    /** JCR name of the area list added under the page. Defaults to `area-main`. */
    area?: string;
    /**
     * Nodes added in the area, in `addNode`'s `InputJCRNode` shape. Defaults to one `jnt:text` named
     * `text`, whose text is a `jfaker` sentence in `language`.
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    areaContent?: any [];
};

/** The page that `addMinimalPage` added, with every value it used, generated ones included. */
export type AddMinimalPageResult = {
    parentPathOrId: string;
    /** `${parentPathOrId}/${name}`, or undefined when the parent is given by its identifier. */
    path?: string;
    name: string;
    template: string;
    title: string;
    language: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    properties: any [];
    mixins: string [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    children: any [];
    area: {
        name: string;
        /** `${path}/${name}` of the area, or undefined when `path` is. */
        path?: string;
        /** The nodes put in the area, as sent: the default text, or the caller's `areaContent`. */
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        content: any [];
    };
};

/**
 * Add a `jnt:page` with an area of content under it, the structure a test needs to render a page.
 * Only `parentPathOrId` is required, and every other option has a default:
 * - `name`: `jfaker.internet.domainWord({safe: true})`
 * - `template`: `simple`
 * - `title`: `jfaker.lorem.words()`, in `language`
 * - `language`: `en`
 * - `area`: `area-main`, a `jnt:contentList`
 * - `areaContent`: one `jnt:text` named `text`, whose text is `jfaker.lorem.sentence()` in `language`
 * - `properties`, `children`, `mixins`: none
 *
 * `children` are added under the page after the area. The values yielded are the ones sent, so with an
 * `errorPolicy` that lets a failed mutation through they describe a page that may not exist.
 *
 * @example
 * addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`}).then(page => {
 *     cy.visit(`/cms/render/default/${page.language}${page.path}.html`);
 *     cy.contains(page.area.content[0].properties[0].value);
 * });
 *
 * @example
 * addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`, area: 'pagecontent', areaContent: [
 *     {name: 'intro', primaryNodeType: 'jnt:bigText',
 *      properties: [{name: 'text', type: 'STRING', value: `<p>${jfaker.lorem.paragraph()}</p>`, language: 'en'}]}
 * ]});
 *
 * @param options the page to add, its area and the area content
 * @param apolloOptions options forwarded to `cy.apollo`
 * @returns the page, its area and the area content, with the values used to create them
 */
export const addMinimalPage = (options: AddMinimalPageOptions, apolloOptions: ApolloOptions = {}): Cypress.Chainable<AddMinimalPageResult> => {
    const {
        parentPathOrId,
        name = jfaker.internet.domainWord({safe: true}),
        template = 'simple',
        title = jfaker.lorem.words(),
        language = 'en',
        area = 'area-main',
        areaContent,
        properties = [],
        children = [],
        mixins = []
    } = options;

    const content = areaContent ?? [{
        name: 'text',
        primaryNodeType: 'jnt:text',
        properties: [{name: 'text', type: 'STRING', value: jfaker.lorem.sentence(), language: language}]
    }];

    return addPage({
        parentPathOrId: parentPathOrId,
        name: name,
        template: template,
        title: title,
        language: language,
        properties: properties,
        mixins: mixins,
        children: [{name: area, primaryNodeType: 'jnt:contentList', children: content}, ...children]
    }, apolloOptions).then(() => {
        const path = parentPathOrId.startsWith('/') ? `${parentPathOrId}/${name}` : undefined;
        return {
            parentPathOrId: parentPathOrId,
            path: path,
            name: name,
            template: template,
            title: title,
            language: language,
            properties: properties,
            mixins: mixins,
            children: children,
            area: {name: area, path: path && `${path}/${area}`, content: content}
        };
    });
};
