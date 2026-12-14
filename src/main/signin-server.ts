import { createSignInServer, DEFAULT_HOST, DEFAULT_PORT } from '../../server/main.ts';

export type LocalServer = { status: 'started' | 'existing'; close(): void };

/** True when the address answers like a ghebot sign-in server: GET /me without a session is a JSON 401. */
async function isSignInServer(url: string): Promise<boolean> {
  try {
    const response = await fetch(`${url}/me`, { signal: AbortSignal.timeout(3_000) });
    const body = (await response.json()) as { error?: unknown };
    return response.status === 401 && typeof body.error === 'string';
  } catch {
    return false;
  }
}

/**
 * Starts the sign-in server inside the app, with accounts in `dbFile`. If another ghebot sign-in server already
 * has the port (a second copy of the app, or `npm run server`), the app uses that one. Anything else on the port
 * is an error, and sign-in will say it cannot reach the server.
 */
export function startLocalSignInServer(dbFile: string, host = DEFAULT_HOST, port = DEFAULT_PORT): Promise<LocalServer> {
  const { server, close } = createSignInServer(dbFile);
  return new Promise((resolve, reject) => {
    server.once('error', async (error: NodeJS.ErrnoException) => {
      close();
      if (error.code === 'EADDRINUSE' && (await isSignInServer(`http://${host}:${port}`))) {
        resolve({ status: 'existing', close: () => undefined });
      } else {
        reject(error);
      }
    });
    server.listen(port, host, () => resolve({ status: 'started', close }));
  });
}
