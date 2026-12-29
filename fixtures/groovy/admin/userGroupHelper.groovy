import org.jahia.services.content.JCRCallback
import org.jahia.services.content.JCRSessionWrapper
import org.jahia.services.content.JCRTemplate
import org.jahia.services.usermanager.JahiaGroupManagerService
import org.jahia.services.usermanager.JahiaUserManagerService
import javax.jcr.RepositoryException

// @jahia/cypress replaces the token with the values of the call: operation, groupName, siteKey, hidden
def params = __GROOVY_PARAMS__
if (!(params.operation in ['create', 'delete']) || !params.groupName) {
    throw new IllegalArgumentException("userGroupHelper.groovy needs operation (create or delete) and groupName, and got ${params}")
}
if (params.hidden != null && !(params.hidden instanceof Boolean)) {
    throw new IllegalArgumentException("userGroupHelper.groovy needs hidden as a boolean, and got ${params.hidden}")
}

JahiaGroupManagerService groupManagerService = JahiaGroupManagerService.getInstance();

JCRTemplate.getInstance().doExecuteWithSystemSession(session -> {
    String operation = params.operation
    String groupName = params.groupName
    String siteKey = params.siteKey ?: null
    boolean hidden = params.hidden == true
    log.info("{} : {}", operation, groupName)
    switch (operation) {
        case "create":
            groupManagerService.createGroup(siteKey, groupName, null, hidden,  session)
            break;
        case "delete":
            def group = groupManagerService.lookupGroup(siteKey, groupName);
            if (group != null) {
                groupManagerService.deleteGroup(group.getPath(), session)
            }
            break;
    }
    session.save()
    return null
})
