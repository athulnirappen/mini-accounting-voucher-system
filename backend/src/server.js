import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(env.port, () => console.log(`[api] listening on :${env.port}`));
connectDb(env.mongoUri);
