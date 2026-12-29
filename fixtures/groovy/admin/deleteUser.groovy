import org.jahia.services.content.JCRCallback
import org.jahia.services.content.JCRSessionWrapper
import org.jahia.services.content.JCRTemplate
import org.jahia.services.usermanager.JahiaUserManagerService
import javax.jcr.RepositoryException

// @jahia/cypress replaces the token with the values of the call: userName
def params = __GROOVY_PARAMS__
if (!params.userName) {
    throw new IllegalArgumentException("deleteUser.groovy needs userName, and got ${params.keySet()}")
}

JCRTemplate.getInstance().doExecuteWithSystemSession(new JCRCallback() {
    @Override
    Object doInJCR(JCRSessionWrapper session) throws RepositoryException {
        log.info("Delete user : {}", params.userName)

        JahiaUserManagerService userManagerService = JahiaUserManagerService.getInstance()
        def user = userManagerService.getUserPath(params.userName as String)
        if (user) {
            userManagerService.deleteUser(user, session)
            session.save()
        } else {
            log.warn("User {} cannot be deleted. User not found", params.userName)
        }
        return null
    }
})
