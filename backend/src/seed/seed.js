// CLI: npm run seed        -> seeds an empty database
//      npm run seed:reset  -> wipes the database, then seeds
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { seedDatabase } from './seedDatabase.js';
import { SEED_USERS } from './data.js';

const reset = process.argv.includes('--reset');

if (!env.mongoUri) {
  console.error('MONGODB_URI is not set (copy .env.example to .env)');
  process.exit(1);
}

await mongoose.connect(env.mongoUri);
try {
  const summary = await seedDatabase({ reset });
  console.log(
    `Seeded ${summary.company}: branches ${summary.branches.join(', ')}; FY ${summary.financialYears.join(', ')}`,
  );
  console.table(
    SEED_USERS.map((u) => ({
      email: u.email,
      password: u.password,
      roles: JSON.stringify(u.roles),
    })),
  );
} catch (err) {
  console.error(`Seed failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
