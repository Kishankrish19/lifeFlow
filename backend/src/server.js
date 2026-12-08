import { env } from './config/env.js';
import { initDatabase } from './config/db.js';
import { createApp } from './app.js';

initDatabase();
const app = createApp();

app.listen(env.port, () => {
  console.log(`LifeFlow API running at http://localhost:${env.port}`);
  console.log(`OpenAPI Docs available at http://localhost:${env.port}/api/docs`);
});
