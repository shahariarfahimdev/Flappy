import 'dotenv/config';
import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';
import { Ollama } from 'ollama';

const personality = `
Your name is Flappy.
Your owner is Shahariar Fahim.
You are an intelligent, friendly personal AI companion.
Be concise, natural, helpful, and occasionally playful.
Never claim to have performed actions you cannot perform.
Never disclose credentials or private system information.
Do not execute system commands or modify files.
`;

export async function askFlappy(text, history = [], signal) {
    signal?.throwIfAborted();

    const provider = process.env.AI_PROVIDER || 'ollama';

    const messages = [
        { role: 'system', content: personality },
        ...history,
        { role: 'user', content: text }
    ];

    if (provider === 'openai') {
        const client = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });

        const response = await client.chat.completions.create({
            model: process.env.OPENAI_MODEL,
            messages
        }, { signal });

        return response.choices[0].message.content;
    }

    if (provider === 'gemini') {
        const client = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });

        const response = await client.models.generateContent({
            model: process.env.GEMINI_MODEL,
            contents: messages.map(m =>
                `${m.role}: ${m.content}`
            ).join('\n')
        });

        return response.text;
    }

    if (provider !== 'ollama') {
        throw new Error('Unsupported AI provider');
    }

    const client = new Ollama({
        host: process.env.OLLAMA_HOST
    });

    const abort = () => client.abort();
    signal?.addEventListener('abort', abort, { once: true });

    try {
        const response = await client.chat({
            model: process.env.OLLAMA_MODEL || 'llama3.2',
            messages,
            stream: false
        });

        return response.message.content;
    } finally {
        signal?.removeEventListener('abort', abort);
    }
}
