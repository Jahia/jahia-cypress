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

export type AddMinimalPageOptions = Pick<AddPageOptions, 'parentPathOrId'> & Partial<Pick<AddPageOptions, 'name' | 'properties' | 'children' | 'mixins'>> & {
    /** Value of `j:templateName`. Defaults to `home`. */
    template?: string;
    /** Value of `jcr:title`, always stored in `language`. */
    title?: string;
    /** Language of the title and of the default text. Defaults to `en`. */
    language?: string;
    /** JCR name of the area list added under the page. */
    area?: string;
    /** Nodes added in the area, in the `InputJCRNode` shape. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    areaContent?: any [];
};

export type AddMinimalPageResult = {
    /** Identifier that Jahia gave to the page. */
    uuid: string;
    parentPathOrId: string;
    /** Undefined when the parent is given by its identifier. */
    path?: string;
    name: string;
    template: string;
    title: string;
    language: string;
    /** The caller's extra properties, without the derived `j:templateName` and `jcr:title`. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    properties: any [];
    mixins: string [];
    /** The caller's extra children, without the area. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    children: any [];
    area: {
        name: string;
        /** Undefined when the parent is given by its identifier. */
        path?: string;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        content: any [];
    };
};

/**
 * Add a `jnt:page` with an area of content under it. Only `parentPathOrId` is required: the other
 * defaults are listed in `docs/add-minimal-page.md`. Fails the test when Jahia does not create the page.
 *
 * @example
 * cy.login();
 * addMinimalPage({parentPathOrId: `/sites/${SITE_KEY}/home`}).then(page => {
 *     cy.visit(`/cms/render/default/${page.language}${page.path}.html`);
 *     cy.contains(page.area.content[0].properties[0].value);
 * });
 *
 * @param options the page to add, its area and the area content
 * @param apolloOptions options forwarded to `cy.apollo`
 * @returns the page, its area and the area content, with the values used to create them
 */
export const addMinimalPage = (options: AddMinimalPageOptions, apolloOptions: ApolloOptions = {}): Cypress.Chainable<AddMinimalPageResult> => {
    const {
        parentPathOrId,
        name = jfaker.internet.domainWord({safe: true}),
        template = 'home',
        title = jfaker.lorem.words({safe: true}),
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
        properties: [{name: 'text', type: 'STRING', value: jfaker.lorem.sentence({safe: true}), language: language}]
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
    }, apolloOptions).then(result => {
        // A failed mutation resolves here instead of failing: as an Error, as `errors`, or with errorPolicy 'ignore' as missing data
        const errors = result instanceof Error ? [result] : (result?.errors ?? []);
        const page = result?.data?.jcr?.addNode;
        const batch = page?.addChildrenBatch;
        if (errors.length > 0 || !batch || batch.length < children.length + 1 || batch.some(node => !node)) {
            const cause = errors.length > 0 ? errors.map(error => error.message).join('; ') : 'the mutation yielded no page or no area';
            throw new Error(`addMinimalPage: adding the page ${name} under ${parentPathOrId} failed: ${cause}`);
        }

        const path = parentPathOrId.startsWith('/') ? `${parentPathOrId}/${name}` : undefined;
        return {
            uuid: page.uuid,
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
