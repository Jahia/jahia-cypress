import {createServer} from 'http';
import {AddressInfo} from 'net';
import {defineConfig} from 'cypress';
import {registerGlobalVarsTasks} from '../src/plugins/globalVars';

// Answers any request as the provisioning API does, with the status of the `x-status` header
const startStubServer = (): Promise<string> => new Promise(resolve => {
    const server = createServer((request, response) => {
        request.resume();
        request.on('end', () => {
            response.writeHead(Number(request.headers['x-status'] ?? 200), {
                'content-type': 'application/json',
                'set-cookie': 'JSESSIONID=session-value'
            });
            response.end('["done"]');
        });
    });
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
});

export default defineConfig({
    reporter: 'cypress-multi-reporters',

    reporterOptions: {
        configFile: 'reporter-config.json'
    },

    e2e: {
        // No baseUrl needed for unit tests
        // Spec pattern for test files
        specPattern: 'cypress/e2e/**/*.spec.ts',
        // Support file
        supportFile: false,
        // Video and screenshot settings
        video: false,
        screenshotOnRunFailure: false,
        async setupNodeEvents(on, config) {
            registerGlobalVarsTasks(on);
            config.env.STUB_SERVER_URL = await startStubServer();
            return config;
        }
    }
});
