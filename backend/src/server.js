import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { initModels } from './config/models.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(env.port, () => console.log(`[api] listening on :${env.port}`));

// Connect, then make sure every collection and index exists (cheap when nothing changed).
if (await connectDb(env.mongoUri)) {
  await initModels()
    .then(() => console.log('[db] collections and indexes in sync'))
    .catch((err) => console.error('[db] index sync failed:', err.message));
}
