import org.jahia.api.Constants
import org.jahia.services.content.JCRTemplate
import org.jahia.services.content.decorator.JCRSiteNode
import org.jahia.services.sites.JahiaSitesService
import org.jahia.services.usermanager.JahiaUserManagerService

// @jahia/cypress replaces the token with the values of the call: siteKey, serverName
def params = __GROOVY_PARAMS__
if (!params.siteKey || !params.serverName) {
    throw new IllegalArgumentException("editSite.groovy needs siteKey and serverName, and got ${params.keySet()}")
}

String siteKey = params.siteKey
JahiaSitesService sitesService = JahiaSitesService.getInstance();
if (sitesService.getSiteByKey(siteKey) != null) {

    JCRTemplate.instance.doExecuteWithSystemSessionAsUser(JahiaUserManagerService.instance.lookupUser("root").jahiaUser,
            Constants.EDIT_WORKSPACE, Locale.ENGLISH, jcrsession -> {
        JCRSiteNode siteByKey = sitesService.getSiteByKey(siteKey, jcrsession)
        siteByKey.setServerName(params.serverName as String)
        jcrsession.save()
        return null
    })
}
