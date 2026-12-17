import pg from 'pg';
import { createApp } from './app';
import { loadConfig, loadDotEnv } from './config';
import { GeminiClient } from './llm/gemini';
import { PgRepo } from './repo/pgRepo';

loadDotEnv();
const config = loadConfig();

const useMock = config.USE_MOCK_LLM === 'true' || !config.GEMINI_API_KEY;
const llm = useMock ? null : new GeminiClient(config.GEMINI_API_KEY, config.GEMINI_MODEL);
console.log(useMock ? 'Agents: deterministic MOCK mode (set GEMINI_API_KEY to use Gemini)' : `Agents: ${llm!.name}`);

const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
const app = createApp({ repo: new PgRepo(pool), llm, config }, { frontendOrigin: config.FRONTEND_ORIGIN });

app.listen(config.BACKEND_PORT, () => console.log(`Backend listening on http://localhost:${config.BACKEND_PORT}`));
