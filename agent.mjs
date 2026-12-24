import { serveAgent } from '@looi/agent-sdk';
import { resolve } from 'node:path';

const app = await serveAgent({
    directory: resolve('./agent-data'),
    port: 8879,

    description: 'Flappy - Personal Intelligent Assistant',

    usageGuidance: 'Ask Flappy for assistance, information, and conversation.',

    listConversations: async () => [
        {
            id: 'default',
            title: 'Flappy'
        }
    ],

    execute: async ({ text, emit, signal }) => {
        signal.throwIfAborted();

        console.log('Received:', text);

        emit({
            status: 'running',
            text: 'Flappy is processing your request.'
        });

        return {
            body: `Hello Fahim! Flappy is connected successfully. You said: ${text}`
        };
    }
});

console.log('');
console.log('========================================');
console.log('       FLAPPY V1.0 - ONLINE');
console.log('========================================');
console.log('Status: Running');
console.log('Server:', app.url);
console.log('Connection file:', app.descriptor);
console.log('Press Ctrl+C to stop.');
console.log('========================================');

process.once('SIGINT', async () => {
    await app.close();
    process.exit(0);
});

