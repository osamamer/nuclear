import path from 'node:path';
import { createInterface } from 'node:readline/promises';

import { Accounts } from './accounts.ts';
import { openDatabase } from './database.ts';
import { createSyncServer } from './httpServer.ts';

const dataDir = process.env.DATA_DIR ?? path.resolve('data');
const port = Number(process.env.PORT ?? 4780);
const host = process.env.HOST ?? '0.0.0.0';
const trustProxy = process.env.TRUST_PROXY === '1';

const USAGE = `Usage: node src/main.ts <command>

  serve                      Start the sync server
  invite                     Create a single-use invite code
  reset-password <username>  Set a new password and sign out every device`;

const serve = () => {
  const database = openDatabase(path.join(dataDir, 'sync.db'));
  const accounts = new Accounts(database);
  if (!accounts.hasUsers()) {
    console.log(
      `Create the first account with this invite code: ${accounts.createInvite().code}`,
    );
  }
  const server = createSyncServer({ database, port, trustProxy });
  server.listen(port, host, () =>
    console.log(`Nuclear sync server is listening on ${host}:${port}`),
  );
  const stop = () => {
    server.close(() => {
      database.close();
      process.exit(0);
    });
    server.closeAllConnections();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
};

const openAccounts = () =>
  new Accounts(openDatabase(path.join(dataDir, 'sync.db')));

const resetPassword = async (username: string) => {
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const password = await prompt.question('New password: ');
  prompt.close();
  if (password.length < 8) {
    throw new Error('The password needs at least 8 characters');
  }
  await openAccounts().resetPassword(username, password);
  console.log(`Password changed for ${username}`);
};

const [command, argument] = process.argv.slice(2);
if (command === 'serve') {
  serve();
} else if (command === 'invite') {
  console.log(openAccounts().createInvite().code);
} else if (command === 'reset-password' && argument) {
  await resetPassword(argument);
} else {
  console.log(USAGE);
  process.exitCode = 1;
}
