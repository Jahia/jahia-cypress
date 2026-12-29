import '../../../src/support/apollo/apollo';
import {addPage, addMinimalPage} from '../../../src/utils/ContentHelper';
import {jfaker} from '../../../src/support/jfaker';
import {xssData} from '../../../src/injections/xss-data';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApolloCall = {mutationFile?: string, variables?: any, errorPolicy?: string};

let lastCall: ApolloCall | null = null;
const addedNode = {data: {jcr: {addNode: {uuid: 'page-uuid', addChildrenBatch: [{uuid: 'area-uuid'}]}}}};
let nextResult: unknown = addedNode;

Cypress.Commands.add('apollo', ((options: ApolloCall) => {
    lastCall = options;
    // The created page yields one node for each child sent
    const children = options.variables?.children ?? [];
    const result = nextResult === addedNode ?
        {data: {jcr: {addNode: {uuid: 'page-uuid', addChildrenBatch: children.map((_child, index) => ({uuid: `child-${index}`}))}}}} :
        nextResult;
    return cy.wrap(result, {log: false});
}) as Cypress.CommandFn<'apollo'>);

describe('ContentHelper addPage', () => {
    beforeEach(() => {
        lastCall = null;
    });

    it('adds a jnt:page under the given parent', () => {
        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple',
            title: 'My page',
            language: 'en'
        }).then(() => {
            expect(lastCall.mutationFile).to.equal('graphql/jcr/mutation/addNode.graphql');
            expect(lastCall.variables.parentPathOrId).to.equal('/sites/mySite/home');
            expect(lastCall.variables.name).to.equal('myPage');
            expect(lastCall.variables.primaryNodeType).to.equal('jnt:page');
        });
    });

    it('derives j:templateName and jcr:title in the given language', () => {
        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple',
            title: 'My page',
            language: 'en'
        }).then(() => {
            expect(lastCall.variables.properties).to.deep.equal([
                {name: 'j:templateName', type: 'STRING', value: 'simple'},
                {name: 'jcr:title', type: 'STRING', value: 'My page', language: 'en'}
            ]);
        });
    });

    it('imposes no page structure: children, mixins and properties reach addNode untouched', () => {
        const children = [{name: 'pagecontent', primaryNodeType: 'jnt:contentList'}];
        const mixins = ['jmix:sitemap'];
        const properties = [{name: 'jcr:title', type: 'STRING', value: 'Ma page', language: 'fr'}];

        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple',
            title: 'My page',
            language: 'en',
            children: children,
            mixins: mixins,
            properties: properties
        }).then(() => {
            expect(lastCall.variables.children).to.deep.equal(children);
            expect(lastCall.variables.mixins).to.deep.equal(mixins);
            expect(lastCall.variables.properties).to.deep.equal([
                {name: 'jcr:title', type: 'STRING', value: 'Ma page', language: 'fr'},
                {name: 'j:templateName', type: 'STRING', value: 'simple'},
                {name: 'jcr:title', type: 'STRING', value: 'My page', language: 'en'}
            ]);
        });
    });

    it('sets no jcr:title when no title is given', () => {
        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple'
        }).then(() => {
            expect(lastCall.variables.properties).to.deep.equal([
                {name: 'j:templateName', type: 'STRING', value: 'simple'}
            ]);
        });
    });

    it('sets an unlocalized jcr:title when a title is given without a language', () => {
        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple',
            title: 'My page'
        }).then(() => {
            expect(lastCall.variables.properties).to.deep.equal([
                {name: 'j:templateName', type: 'STRING', value: 'simple'},
                {name: 'jcr:title', type: 'STRING', value: 'My page'}
            ]);
        });
    });

    it('defaults children and mixins to empty arrays', () => {
        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple'
        }).then(() => {
            expect(lastCall.variables.children).to.deep.equal([]);
            expect(lastCall.variables.mixins).to.deep.equal([]);
        });
    });

    it('forwards apollo options', () => {
        return addPage({
            parentPathOrId: '/sites/mySite/home',
            name: 'myPage',
            template: 'simple'
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        }, {errorPolicy: 'ignore'} as any).then(() => {
            expect(lastCall.errorPolicy).to.equal('ignore');
        });
    });
});

describe('ContentHelper addMinimalPage', () => {
    const parent = '/sites/mySite/home';
    const page = {parentPathOrId: parent, name: 'myPage', template: 'simple', title: 'My page', language: 'en'};

    beforeEach(() => {
        lastCall = null;
        nextResult = addedNode;
    });

    afterEach(() => {
        jfaker.setDataType('faker');
    });

    it('adds the page the way addPage does', () => {
        return addMinimalPage(page).then(() => {
            expect(lastCall.mutationFile).to.equal('graphql/jcr/mutation/addNode.graphql');
            expect(lastCall.variables.parentPathOrId).to.equal(parent);
            expect(lastCall.variables.name).to.equal('myPage');
            expect(lastCall.variables.primaryNodeType).to.equal('jnt:page');
            expect(lastCall.variables.properties).to.deep.equal([
                {name: 'j:templateName', type: 'STRING', value: 'simple'},
                {name: 'jcr:title', type: 'STRING', value: 'My page', language: 'en'}
            ]);
        });
    });

    it('needs only the parent, and generates the name, title and text in en', () => {
        return addMinimalPage({parentPathOrId: parent}).then(added => {
            expect(added.name).to.be.a('string').and.not.be.empty;
            expect(added.title).to.be.a('string').and.not.be.empty;
            expect(lastCall.variables.name).to.equal(added.name);
            expect(lastCall.variables.properties).to.deep.equal([
                {name: 'j:templateName', type: 'STRING', value: 'home'},
                {name: 'jcr:title', type: 'STRING', value: added.title, language: 'en'}
            ]);
            expect(lastCall.variables.children[0].children[0].properties[0]).to.deep.include({name: 'text', type: 'STRING', language: 'en'});
            expect(lastCall.variables.mixins).to.deep.equal([]);
        });
    });

    it('generates a different name, title and text on each call', () => {
        return addMinimalPage({parentPathOrId: parent}).then(first =>
            addMinimalPage({parentPathOrId: parent}).then(second => {
                expect(second.name).not.to.equal(first.name);
                expect(second.title).not.to.equal(first.title);
                expect(second.area.content[0].properties[0].value).not.to.equal(first.area.content[0].properties[0].value);
            }));
    });

    it('keeps the name, the title and the text faker values in an injection run', () => {
        jfaker.setDataType('xss');

        return addMinimalPage({parentPathOrId: parent}).then(added => {
            const text = added.area.content[0].properties[0].value;
            expect(added.name).to.match(/^[a-z0-9-]+$/);
            expect(added.title).to.match(/^[A-Za-z ]+$/);
            expect(text).to.match(/^[A-Za-z .]+$/);
        });
    });

    it('stores a title the caller passes as it is', () => {
        const title = xssData[0];

        return addMinimalPage({parentPathOrId: parent, title: title}).then(added => {
            expect(added.title).to.equal(title);
            expect(lastCall.variables.properties).to.deep.include({name: 'jcr:title', type: 'STRING', value: title, language: 'en'});
        });
    });

    it('fails the test when Jahia rejects the mutation', done => {
        nextResult = {data: null, errors: [{message: 'Permission denied'}, {message: 'Constraint violated'}]};
        cy.once('fail', error => {
            expect(error.message).to.contain('adding the page myPage under /sites/mySite/home failed')
                .and.contain('Permission denied; Constraint violated');
            done();
        });

        addMinimalPage(page);
    });

    it('fails the test when cy.apollo yields a caught error', done => {
        nextResult = new Error('Network error');
        cy.once('fail', error => {
            expect(error.message).to.contain('failed').and.contain('Network error');
            done();
        });

        addMinimalPage({parentPathOrId: parent});
    });

    it('fails the test when errorPolicy ignore drops the errors of a failed mutation', done => {
        nextResult = {data: null};
        cy.once('fail', error => {
            expect(error.message).to.contain('failed: the mutation yielded no page or no area');
            done();
        });

        addMinimalPage({parentPathOrId: parent}, {errorPolicy: 'ignore'});
    });

    it('fails the test when errorPolicy ignore drops the errors of a failed child', done => {
        nextResult = {data: {jcr: {addNode: {uuid: 'page-uuid', addChildrenBatch: null}}}};
        cy.once('fail', error => {
            expect(error.message).to.contain('failed: the mutation yielded no page or no area');
            done();
        });

        addMinimalPage({parentPathOrId: parent}, {errorPolicy: 'ignore'});
    });

    it('fails the test when errorPolicy ignore yields a batch shorter than the nodes sent', done => {
        nextResult = {data: {jcr: {addNode: {uuid: 'page-uuid', addChildrenBatch: [{uuid: 'area-uuid'}]}}}};
        cy.once('fail', error => {
            expect(error.message).to.contain('failed: the mutation yielded no page or no area');
            done();
        });

        addMinimalPage({parentPathOrId: parent, children: [{name: 'sidebar', primaryNodeType: 'jnt:contentList'}]}, {errorPolicy: 'ignore'});
    });

    it('fails the test when errorPolicy ignore yields a partial batch', done => {
        nextResult = {data: {jcr: {addNode: {uuid: 'page-uuid', addChildrenBatch: [{uuid: 'area-uuid'}, null]}}}};
        cy.once('fail', error => {
            expect(error.message).to.contain('failed: the mutation yielded no page or no area');
            done();
        });

        addMinimalPage({parentPathOrId: parent, children: [{name: 'sidebar', primaryNodeType: 'jnt:contentList'}]}, {errorPolicy: 'ignore'});
    });

    it('fails the test when the result holds a page and errors', done => {
        nextResult = {...addedNode, errors: [{message: 'Constraint violated'}]};
        cy.once('fail', error => {
            expect(error.message).to.contain('failed: Constraint violated');
            done();
        });

        addMinimalPage({parentPathOrId: parent}, {errorPolicy: 'all'});
    });

    it('adds area-main with one generated jnt:text in the page language', () => {
        return addMinimalPage({...page, language: 'fr'}).then(() => {
            const [areaNode] = lastCall.variables.children;
            expect(areaNode.name).to.equal('area-main');
            expect(areaNode.primaryNodeType).to.equal('jnt:contentList');
            expect(areaNode.children).to.have.length(1);
            expect(areaNode.children[0]).to.deep.include({name: 'text', primaryNodeType: 'jnt:text'});
            const [textProperty] = areaNode.children[0].properties;
            expect(textProperty).to.deep.include({name: 'text', type: 'STRING', language: 'fr'});
            expect(textProperty.value).to.be.a('string').and.not.be.empty;
            expect(lastCall.variables.properties).to.deep.include({name: 'jcr:title', type: 'STRING', value: 'My page', language: 'fr'});
        });
    });

    it('generates the text in the area that only the area option names', () => {
        return addMinimalPage({parentPathOrId: parent, area: 'pagecontent'}).then(added => {
            expect(lastCall.variables.children[0].name).to.equal('pagecontent');
            expect(lastCall.variables.children[0].children[0].primaryNodeType).to.equal('jnt:text');
            expect(added.area.name).to.equal('pagecontent');
        });
    });

    it('names the area and fills it with the given content of any node type', () => {
        const areaContent = [
            {name: 'banner', primaryNodeType: 'jnt:bigText', properties: [{name: 'text', type: 'STRING', value: '<p>Bonjour</p>', language: 'fr'}]}
        ];

        return addMinimalPage({...page, area: 'pagecontent', areaContent: areaContent}).then(() => {
            expect(lastCall.variables.children).to.deep.equal([
                {name: 'pagecontent', primaryNodeType: 'jnt:contentList', children: areaContent}
            ]);
        });
    });

    it('adds an empty area when the area content is an empty array', () => {
        return addMinimalPage({...page, areaContent: []}).then(() => {
            expect(lastCall.variables.children).to.deep.equal([
                {name: 'area-main', primaryNodeType: 'jnt:contentList', children: []}
            ]);
        });
    });

    it('adds the other children after the area, and passes properties and mixins through', () => {
        const children = [{name: 'sidebar', primaryNodeType: 'jnt:contentList'}];
        const properties = [{name: 'jcr:title', type: 'STRING', value: 'Ma page', language: 'fr'}];

        return addMinimalPage({...page, children: children, properties: properties, mixins: ['jmix:sitemap']}).then(() => {
            expect(lastCall.variables.children.map(child => child.name)).to.deep.equal(['area-main', 'sidebar']);
            expect(lastCall.variables.mixins).to.deep.equal(['jmix:sitemap']);
            expect(lastCall.variables.properties[0]).to.deep.equal(properties[0]);
        });
    });

    it('yields every resolved value, the area and the generated text', () => {
        return addMinimalPage({parentPathOrId: parent}).then(added => {
            expect(added).to.deep.include({parentPathOrId: parent, template: 'home', language: 'en', properties: [], mixins: [], children: []});
            expect(added.name).to.equal(lastCall.variables.name);
            expect(added.area.name).to.equal('area-main');
            expect(added.area.content).to.deep.equal(lastCall.variables.children[0].children);
        });
    });

    it('yields the given values and content when the caller sets them', () => {
        const areaContent = [{name: 'banner', primaryNodeType: 'jnt:bigText', properties: []}];
        const children = [{name: 'sidebar', primaryNodeType: 'jnt:contentList'}];
        const properties = [{name: 'jcr:title', type: 'STRING', value: 'Ma page', language: 'fr'}];

        return addMinimalPage({...page, area: 'pagecontent', areaContent: areaContent, children: children, properties: properties, mixins: ['jmix:sitemap']}).then(added => {
            expect(added.properties).to.deep.equal(properties);
            expect(added).to.deep.include({parentPathOrId: parent, name: 'myPage', template: 'simple', title: 'My page', language: 'en'});
            expect(added.children).to.deep.equal(children);
            expect(added.mixins).to.deep.equal(['jmix:sitemap']);
            expect(added.area).to.deep.equal({name: 'pagecontent', path: '/sites/mySite/home/myPage/pagecontent', content: areaContent});
        });
    });

    it('yields the paths of the page and the area when the parent is a path', () => {
        return addMinimalPage({...page, area: 'pagecontent'}).then(added => {
            expect(added.path).to.equal('/sites/mySite/home/myPage');
            expect(added.area.path).to.equal('/sites/mySite/home/myPage/pagecontent');
        });
    });

    it('yields the uuid that Jahia gave to the page', () => {
        return addMinimalPage(page).then(added => {
            expect(added.uuid).to.equal('page-uuid');
        });
    });

    it('yields no path when the parent is an identifier', () => {
        return addMinimalPage({...page, parentPathOrId: 'a1b2c3d4-0000-4000-8000-000000000000'}).then(added => {
            expect(added.uuid).to.equal('page-uuid');
            expect(added.path).to.be.undefined;
            expect(added.area.path).to.be.undefined;
        });
    });

    it('forwards apollo options', () => {
        return addMinimalPage(page, {errorPolicy: 'ignore'}).then(() => {
            expect(lastCall.errorPolicy).to.equal('ignore');
        });
    });
});
