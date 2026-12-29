import org.jahia.api.Constants
import org.jahia.services.content.JCRTemplate
import org.jahia.services.content.decorator.JCRSiteNode
import org.jahia.services.sites.JahiaSite
import org.jahia.services.sites.JahiaSitesService
import org.jahia.services.sites.SiteCreationInfo
import org.jahia.services.usermanager.JahiaUserManagerService

// @jahia/cypress replaces the token with the values of the call: siteKey, serverName, templateSet, locale, languages
def params = __GROOVY_PARAMS__
if (!params.siteKey || !params.serverName || !params.templateSet || !params.locale) {
    throw new IllegalArgumentException("createSite.groovy needs siteKey, serverName, templateSet and locale, and got ${params.keySet()}")
}
if (params.languages != null && !(params.languages instanceof List)) {
    throw new IllegalArgumentException("createSite.groovy needs languages as a list, and got ${params.languages}")
}

String siteKey = params.siteKey
JahiaSitesService sitesService = JahiaSitesService.getInstance();
if (sitesService.getSiteByKey(siteKey) == null) {
    JahiaSite site = sitesService.addSite(SiteCreationInfo.builder().
            siteKey(siteKey).
            serverName(params.serverName as String).
            title(siteKey).
            templateSet(params.templateSet as String).
            locale(params.locale as String).build())

    JCRTemplate.instance.doExecuteWithSystemSessionAsUser(JahiaUserManagerService.instance.lookupUser("root").jahiaUser,
            Constants.EDIT_WORKSPACE, Locale.ENGLISH, jcrsession -> {
        JCRSiteNode siteByKey = sitesService.getSiteByKey(siteKey, jcrsession)
        siteByKey.setLanguages((params.languages ?: [params.locale]).collect { it as String } as Set<String>)
        jcrsession.save()
        return null
    })
}
