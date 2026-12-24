import 'dotenv/config';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(
    new URL('../memory/', import.meta.url)
);

const file = fileURLToPath(
    new URL('../memory/conversations.json', import.meta.url)
);

fs.mkdirSync(directory, { recursive: true });

export function loadMemory() {
    if (process.env.MEMORY_ENABLED !== 'true') return [];
    if (!fs.existsSync(file)) return [];

    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function saveMemory(user, assistant) {
    if (process.env.MEMORY_ENABLED !== 'true') return;

    const history = loadMemory();

    history.push(
        { role: 'user', content: user },
        { role: 'assistant', content: assistant }
    );

    const limit = Number(process.env.MEMORY_LIMIT) || 50;

    fs.writeFileSync(
        file + '.tmp',
        JSON.stringify(history.slice(-limit), null, 2)
    );

    fs.renameSync(file + '.tmp', file);
}
