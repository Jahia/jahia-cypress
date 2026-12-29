import org.jahia.services.content.JCRTemplate
import org.jahia.services.sites.JahiaSitesService

// @jahia/cypress replaces the token with the values of the call: siteKey
def params = __GROOVY_PARAMS__
if (!params.siteKey) {
    throw new IllegalArgumentException("deleteSite.groovy needs siteKey, and got ${params.keySet()}")
}

String siteKey = params.siteKey as String
JahiaSitesService sitesService = JahiaSitesService.getInstance()
JCRTemplate.getInstance().doExecuteWithSystemSession({ session ->
    if (sitesService.siteExists(siteKey, session)) {
        sitesService.removeSite(sitesService.getSiteByKey(siteKey, session))
    }
    return null
})
