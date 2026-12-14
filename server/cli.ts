/** `npm run server`: the sign-in server on its own, outside the app. */
import path from 'node:path';
import { createSignInServer, DEFAULT_HOST, DEFAULT_PORT } from './main.ts';

const host = process.env.HOST ?? DEFAULT_HOST;
const port = Number(process.env.PORT ?? DEFAULT_PORT);
const dbFile = process.env.ACCOUNTS_DB ?? path.join(process.cwd(), 'server', 'data', 'accounts.sqlite');

const { server } = createSignInServer(dbFile);
server.listen(port, host, () => console.log(`ghebot sign-in server on http://${host}:${port}`));
