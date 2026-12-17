/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-namespace */

// Load type definitions that come with Cypress module
/// <reference types="cypress" />

import {satisfies} from 'compare-versions';
// The utils index imports ../support, which loads this file: a direct import avoids the cycle
import {JAHIA_VERSION_ENV_VAR, getJahiaRelease} from '../../utils/JahiaPlatformHelper';

declare global {
    namespace Cypress {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        interface Chainable<Subject> {
            installModule(moduleFile: string): Chainable<Cypress.Response<any>>;
            installAndStartModule(moduleFile: string): Chainable<Cypress.Response<any>>;
            uninstallModule(moduleSymbolicName: string): Chainable<Cypress.Response<any>>;
        }
    }
}

/**
 * How waitForModuleState() polls a module.
 * activeExpected: true to wait for ACTIVE, false to wait for stopped.
 * label: used only in the timeout error message.
 * timeout: how long to poll before failing, in ms.
 * interval: time between two polls, in ms.
 * attempts: polls left.
 */
type ModuleStatePoll = {
    activeExpected: boolean;
    label: string;
    timeout: number;
    interval: number;
    attempts: number;
};

const BUNDLE_KEYS = {install: 'installBundle', installAndStart: 'installAndStartBundle', start: 'startBundle', stop: 'stopBundle', uninstall: 'uninstallBundle'} as const;
const MODULE_KEYS = {install: 'installModule', installAndStart: 'installAndStartModule', start: 'startModule', stop: 'stopModule', uninstall: 'uninstallModule'} as const;

export type ModuleProvisioningKeys = typeof BUNDLE_KEYS | typeof MODULE_KEYS;

/**
 * Polls the started modules until a module reaches the expected state, rather than trusting the
 * provisioning call: that call can return before the module finishes its transition. A module counts
 * as ACTIVE while the dashboard lists it with a version, and as stopped otherwise.
 * @param {string} moduleName - The module id to poll (e.g. 'request-safety-patch')
 * @param {ModuleStatePoll} poll - The expected state, the timeout, the interval and the polls left
 */
const waitForModuleState = (moduleName: string, poll: ModuleStatePoll): void => {
    getStartedModuleVersion(moduleName).then(version => {
        if ((typeof version === 'string') === poll.activeExpected) {
            return;
        }

        if (poll.attempts <= 1) {
            throw new Error(`${moduleName} never reported ${poll.label} within ${poll.timeout} ms`);
        }

        cy.wait(poll.interval, {log: false});
        waitForModuleState(moduleName, {...poll, attempts: poll.attempts - 1});
    });
};

/**
 * Builds the poll of a module state: every 500 ms, as many times as the timeout allows.
 * @param {boolean} activeExpected - True to wait for ACTIVE, false to wait for stopped
 * @param {number} timeout - How long to poll before failing, in ms
 * @returns {ModuleStatePoll} The poll
 */
const moduleStatePoll = (activeExpected: boolean, timeout: number): ModuleStatePoll => {
    const interval = 500;
    return {
        activeExpected,
        label: activeExpected ? 'ACTIVE' : 'STOPPED',
        timeout,
        interval,
        attempts: Math.max(1, Math.ceil(timeout / interval))
    };
};

/**
 * Extracts the module id from a module qualifier.
 * @param {string} moduleQualifier - '<id>/<version>', e.g. 'request-safety-patch/1.16.0'
 * @returns {string} The id: everything before the first slash
 */
const moduleIdOf = (moduleQualifier: string): string => moduleQualifier.split('/')[0];

/**
 * Yields the provisioning script keys of the running Jahia release: the cached release, or the one
 * that GraphQL reports.
 * @returns {Cypress.Chainable<ModuleProvisioningKeys>} The keys the running Jahia release understands
 * @throws {Error} When no Jahia release is cached and GraphQL reports none
 */
export const getModuleProvisioningKeys = (): Cypress.Chainable<ModuleProvisioningKeys> =>
    getJahiaRelease().then(release => {
        if (!release) {
            throw new Error(`${JAHIA_VERSION_ENV_VAR} is not set and GraphQL reported no Jahia release: no provisioning key can be chosen for a module operation`);
        }

        // Jahia 8.2.3.0 renamed each *Bundle key to *Module, and an older release ignores a *Module key without an error
        return satisfies(release, '<8.2.3') ? BUNDLE_KEYS : MODULE_KEYS;
    });

/**
 * Lists the started modules with their version, using the GraphQL dashboard API.
 * @returns {Cypress.Chainable} Resolves to the list of modules, each with its `id` and `version`
 */
export const getStartedModulesVersion = (): Cypress.Chainable => {
    return cy.apollo({
        fetchPolicy: 'no-cache',
        queryFile: 'graphql/jcr/query/getStartedModulesVersion.graphql'
    }).then(result => {
        return result?.data?.dashboard.modules;
    });
};

/**
 * Gets the version of a started module.
 * @param {string} moduleId - The module id, e.g. 'request-safety-patch'
 * @returns {Cypress.Chainable} Resolves to the `version` of the first module with that id, or undefined when none is listed
 */
export const getStartedModuleVersion = (moduleId: string): Cypress.Chainable => {
    return getStartedModulesVersion().then(modules => {
        return modules.find(module => module.id === moduleId)?.version;
    });
};

/**
 * Waits until a module is no longer ACTIVE, polling every 500 ms.
 * @param {string} moduleName - The module id, e.g. 'request-safety-patch'
 * @param {number} timeout - How long to wait before failing, in ms; 20 seconds by default
 */
export const waitForModuleStopped = (moduleName: string, timeout = 20000): void =>
    waitForModuleState(moduleName, moduleStatePoll(false, timeout));

/**
 * Waits until a module is ACTIVE, polling every 500 ms.
 * @param {string} moduleName - The module id, e.g. 'request-safety-patch'
 * @param {number} timeout - How long to wait before failing, in ms; 20 seconds by default
 */
export const waitForModuleActive = (moduleName: string, timeout = 20000): void =>
    waitForModuleState(moduleName, moduleStatePoll(true, timeout));

// The module file is a fixture path: cy.runProvisioningScript() reads it with cy.fixture()
const installModuleFile = (operation: 'install' | 'installAndStart', moduleFile: string): void => {
    getModuleProvisioningKeys().then(keys => {
        cy.runProvisioningScript({
            script: [{[keys[operation]]: moduleFile}],
            files: [{
                fileName: moduleFile,
                type: 'text/plain'
            }]
        });
    });
};

export const installModule = function (moduleFile: string): void {
    installModuleFile('install', moduleFile);
};

export const installAndStartModule = function (moduleFile: string): void {
    installModuleFile('installAndStart', moduleFile);
};

/**
 * Starts a module through the provisioning API — using whichever key the running Jahia release
 * understands — and does not return until the bundle is observably ACTIVE.
 * @param {string} moduleQualifier - '<symbolic-name>/<version>', e.g. 'request-safety-patch/1.16.0'
 */
export const startModule = (moduleQualifier: string): void => {
    getModuleProvisioningKeys().then(({start}) => {
        cy.runProvisioningScript({script: [{[start]: moduleQualifier}]});
        waitForModuleActive(moduleIdOf(moduleQualifier));
    });
};

/**
 * Stops a module through the provisioning API — using whichever key the running Jahia release
 * understands — and does not return until the bundle is observably STOPPED.
 * @param {string} moduleQualifier - '<symbolic-name>/<version>', e.g. 'request-safety-patch/1.16.0'
 */
export const stopModule = (moduleQualifier: string): void => {
    getModuleProvisioningKeys().then(({stop}) => {
        cy.runProvisioningScript({script: [{[stop]: moduleQualifier}]});
        waitForModuleStopped(moduleIdOf(moduleQualifier));
    });
};

export const uninstallModule = function (moduleSymbolicName: string): void {
    getModuleProvisioningKeys().then(keys => {
        cy.runProvisioningScript({script: [{[keys.uninstall]: moduleSymbolicName}]});
    });
};
