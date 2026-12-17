import org.jahia.services.content.JCRTemplate
import org.jahia.services.sites.JahiaSitesService

JahiaSitesService sitesService = JahiaSitesService.getInstance()
JCRTemplate.getInstance().doExecuteWithSystemSession({ session ->
    if (sitesService.siteExists("SITEKEY", session)) {
        sitesService.removeSite(sitesService.getSiteByKey("SITEKEY", session))
    }
    return null
})
