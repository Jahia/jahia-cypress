import org.jahia.services.content.JCRTemplate
import org.jahia.services.usermanager.JahiaGroupManagerService
import org.jahia.services.usermanager.JahiaUserManagerService
import org.jahia.services.content.decorator.JCRGroupNode
import org.jahia.services.content.decorator.JCRUserNode

// @jahia/cypress replaces the token with the values of the call: userName, groupName, siteKey
def params = __GROOVY_PARAMS__
if (!params.userName || !params.groupName) {
    throw new IllegalArgumentException("addUserToGroup.groovy needs userName and groupName, and got ${params.keySet()}")
}

log.info("Add user {} to group {}", params.userName, params.groupName)
String siteKey = params.siteKey ?: null
JCRTemplate.getInstance().doExecuteWithSystemSession(session -> {
    JahiaUserManagerService userManagerService = JahiaUserManagerService.getInstance()
    JahiaGroupManagerService groupManagerService = JahiaGroupManagerService.getInstance()
    JCRGroupNode groupNode = groupManagerService.lookupGroup(siteKey, params.groupName as String, session)
    JCRUserNode userNode = userManagerService.lookupUser(params.userName as String)
    if (!groupNode.isMember(userNode)) {
        groupNode.addMember(userNode)
    }
    session.save()
})
