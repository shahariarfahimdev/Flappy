import 'dotenv/config';
import { serveAgent } from '@looi/agent-sdk';
import { fileURLToPath } from 'node:url';
import { askFlappy } from './src/brain.mjs';
import { loadMemory, saveMemory } from './src/memory.mjs';

let busy = false;

const app = await serveAgent({
    directory: fileURLToPath(
        new URL('./agent-data/', import.meta.url)
    ),

    port: 8879,

    description: 'Flappy - Personal Intelligent AI Assistant',

    usageGuidance: 'Use Flappy for conversation, learning, planning and assistance.',

    listConversations: async () => [
        { id: 'default', title: 'Flappy' }
    ],

    execute: async ({ text, emit, signal }) => {
        if (busy) {
            emit({
                status: 'failed',
                text: 'Flappy is busy. Please try again shortly.'
            });
            return;
        }

        busy = true;

        try {
            signal.throwIfAborted();

            emit({
                status: 'running',
                text: 'Flappy is thinking...'
            });

            const history = loadMemory();
            const answer = await askFlappy(text, history, signal);

            signal.throwIfAborted();
            saveMemory(text, answer);

            return { body: answer };

        } catch (error) {
            console.error('AI error:', error.name);

            if (!signal.aborted) {
                emit({
                    status: 'failed',
                    text: 'Flappy could not complete the request.'
                });
            }
        } finally {
            busy = false;
        }
    }
});

console.log('');
console.log('========================================');
console.log('         FLAPPY 2.0 - ONLINE');
console.log('========================================');
console.log('AI Engine:', process.env.AI_PROVIDER);
console.log('Local Model:', process.env.OLLAMA_MODEL);
console.log('Memory:', process.env.MEMORY_ENABLED);
console.log('Server:', app.url);
console.log('Connection:', app.descriptor);
console.log('========================================');

const stop = async () => {
    await app.close();
    process.exit(0);
};

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
