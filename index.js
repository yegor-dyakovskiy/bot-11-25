import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = dirname(fileURLToPath(import.meta.url));
// sharp/librsvg discovers fonts through fontconfig. Load the repository's font
// directory before importing sharp (through the bot's image handlers).
process.env.FONTCONFIG_FILE ??= resolve(projectRoot, 'variables', 'fonts.conf');

const [{ default: express }, { default: bot }] = await Promise.all([
    import('express'),
    import('./bot.js'),
]);

const app = express();
const port = Number(process.env.PORT) || 3000;
const renderUrl = (process.env.RENDER_EXTERNAL_URL || 'https://bot-11-25.onrender.com').replace(/\/$/, '');

app.get('/health', (_req, res) => res.status(200).send('ok'));
app.use(bot.webhookCallback('/webhook'));

await bot.telegram.setWebhook(`${renderUrl}/webhook`);
app.listen(port, () => {
    console.log(`Server listening on port ${port}; webhook: ${renderUrl}/webhook`);
});
