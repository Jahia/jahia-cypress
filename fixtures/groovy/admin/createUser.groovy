import org.jahia.services.content.JCRCallback
import org.jahia.services.content.JCRSessionWrapper
import org.jahia.services.content.JCRTemplate
import org.jahia.services.usermanager.JahiaUserManagerService
import javax.jcr.RepositoryException

// @jahia/cypress replaces the token with the values of the call: userName, password, siteKey, properties
def params = __GROOVY_PARAMS__
if (!params.userName || !params.password) {
    throw new IllegalArgumentException("createUser.groovy needs userName and password, and got ${params.keySet()}")
}

JCRTemplate.getInstance().doExecuteWithSystemSession(new JCRCallback() {
    @Override
    Object doInJCR(JCRSessionWrapper session) throws RepositoryException {
        log.info("Create user : {}", params.userName)

        String siteKey = params.siteKey ?: null
        JahiaUserManagerService userManagerService = JahiaUserManagerService.getInstance()

        Properties properties = new Properties()
        params.properties?.each { property -> properties.setProperty(property.name as String, property.value as String) }

        userManagerService.createUser(params.userName as String, siteKey, params.password as String, properties, session)
        session.save()
        return null
    }
})
