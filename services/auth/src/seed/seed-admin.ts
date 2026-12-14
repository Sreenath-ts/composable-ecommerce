import { fileURLToPath } from 'node:url';
import { loadAdminSeedConfig } from '@composable/config';
import mongoose from 'mongoose';
import { UserModel } from '../models/user.model.js';
import { hashPassword } from '../services/passwords.js';

process.loadEnvFile(fileURLToPath(new URL('../../../../.env', import.meta.url)));

// Creates the admin, or promotes an existing account with that email. Re-running it resets the password.
async function main(): Promise<void> {
  const config = loadAdminSeedConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  try {
    const passwordHash = await hashPassword(config.ADMIN_SEED_PASSWORD);
    await UserModel.updateOne(
      { email: config.ADMIN_SEED_EMAIL },
      { $set: { role: 'admin', passwordHash } },
      { upsert: true },
    );
    console.info(`admin ready: ${config.ADMIN_SEED_EMAIL}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('admin seed failed', error);
  process.exitCode = 1;
});
