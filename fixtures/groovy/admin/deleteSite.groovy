import org.jahia.services.sites.JahiaSitesService

// @jahia/cypress replaces the token with the values of the call: siteKey
def params = __GROOVY_PARAMS__
if (!params.siteKey) {
    throw new IllegalArgumentException("deleteSite.groovy needs siteKey, and got ${params.keySet()}")
}

JahiaSitesService sitesService = JahiaSitesService.getInstance();
if (sitesService.getSiteByKey(params.siteKey as String) != null) {
    sitesService.removeSite(sitesService.getSiteByKey(params.siteKey as String));
}
