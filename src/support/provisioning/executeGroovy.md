# executeGroovy

This commands execute a groovy script from fixtures folder

> It's using the runProvisioningScript command to execute a single groovy script

## Syntax

### Usage

```
cy.executeGroovy('script.groovy')
cy.executeGroovy('script.groovy', null, {url: 'http://jahia-processing.jahia.net:8080', username: 'root', password: 'root1234'})
```

### Arguments

#### &gt; script (`string`)

The name of the script file, in fixtures folder

#### &gt; replacements (`object`)

The values of the script. A script that reads `__GROOVY_PARAMS__` receives them as one object, of any JSON type, and
no character of a value can break the script: see [Passing values safely](#passing-values-safely). Any other script has
each key replaced with the text of its value, and fails the test when a value is an object.

#### &gt; jahiaServer (`JahiaServer`)

A Jahia server can be specified if there is a need to use something other than default. This is useful when using Jahia in cluster, if there is a need to redirect a provisioning script to a specific Jahia server (for example a processig node).

- url: (`string`) : The url of the server (for example: http://processing.jahia.net:8080)
- username: (`string`) : Root user
- password: (`string`) : Password for the root user

#### &gt; options (`ExecuteGroovyOptions`)

- failOnError: (`boolean`, default `true`) : Fails the test when Jahia answers `.failed`, or no result, for the script.
  Pass `false` when the test expects the script to fail, or polls the script until it succeeds.

### Yields

The groovy script result (set with `setResult()` within groovy code)

Call `setResult()` last: Jahia answers the value that it set even when the script then throws, so the test does not fail.

## Examples

Will execute the `script.groovy` from fixtures folder and log the result :

```
cy.executeGroovy("script.groovy").then(result => { console.log(result) })
```

Expects the script to fail:

```
cy.executeGroovy('compare.groovy', {LABEL: 'before'}, undefined, {failOnError: false}).should('eq', '.failed')
```

## Passing values safely

A script that reads its values with `__GROOVY_PARAMS__` takes them as one JSON object, encoded in Base64. No character
of a value, such as `"`, `'`, `$` or `\`, can then break the script or run as Groovy code. Write the token once, without
quotes:

```groovy
def params = __GROOVY_PARAMS__

log.info("Find site {} for {}", params.siteKey, params.userName)
```

```
cy.executeGroovy('groovy/findSite.groovy', {siteKey, userName})
```

`executeGroovy` finds the token in the script, and sends the values in this form by itself. A value keeps its JSON type
in the script: text, number, boolean, list or object. A script without the token has each key replaced with the text of
its value, which a `"` or a `$` of the value can break: use the token for any value that a test generates, such as a
name, a password or the data of `jfaker`.

## Upgrading to 9.0.0

- `executeGroovy` fails the test when a script fails. Pass `{failOnError: false}` where a test expects a failure, or
  polls a script with `cy.waitUntil` until it succeeds.
- `createSite` fails the test when an earlier run left the site in the default workspace only, and `jahia.log`
  shows `site already exists`. Call `deleteSite` first, which removes such a site.
- `createSite` names the server `localhost` when the call gives no `serverName`. The name was the text `undefined`.
- `abortAllWorkflows` and `validateAllWorkflows` fail the test when their script fails. Their scripts do not change.
- The user, group and site scripts of `groovy/admin/` read `__GROOVY_PARAMS__`, and the helpers that run them pass
  their values as an object: `createUser`, `deleteUser`, `createGroup`, `deleteGroup`, `addUserToGroup`, `createSite`,
  `editSite` and `deleteSite`. A project that calls one of these scripts with `executeGroovy` calls the helper instead.
  The user and group helpers always run on the default server. To run one of their scripts on another server, keep
  `executeGroovy` and pass the new names of the values, such as
  `cy.executeGroovy('groovy/admin/createUser.groovy', {userName, password}, jahiaServer)`. Pass `hidden` as a boolean
  and `languages` as a list: the scripts refuse a text.
- A copy of one of these scripts in the fixtures of a project, at the same path, replaces the script of the library,
  and no longer gets its values: `deleteUser`, `editSite` and `deleteSite` then do nothing, and the other helpers fail.
  Delete the copies, or make them read `__GROOVY_PARAMS__`.
- These helpers yield the result of their script, and fail the test when the script fails.

## Rules

### Requirements

- `cy.executeGroovy()` requires being chained off of `cy`.

### Assertions

### Timeouts

## Command Log

When clicking on `groovy` within the command log, the console outputs the following:

- **Script**: The name of the Groovy script file executed.
- **Script Content**: The script as Jahia receives it, its values encoded when it reads `__GROOVY_PARAMS__`.
- **Replacements**: The values of the script, if any.
- **Server**: The Jahia server URL targeted.
- **Duration**: Elapsed time from invocation to completion.
- **Result**: The first operation result returned by the provisioning API.