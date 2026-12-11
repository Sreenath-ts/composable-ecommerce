import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// A throwaway mongod per test file: never touches the local Mongo on MONGO_PORT.
export async function startTestDatabase(): Promise<MongoMemoryServer> {
  const server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri());
  return server;
}

export async function stopTestDatabase(server: MongoMemoryServer): Promise<void> {
  await mongoose.disconnect();
  await server.stop();
}
