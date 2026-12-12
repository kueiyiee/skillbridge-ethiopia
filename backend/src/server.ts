import dotenv from 'dotenv';
import { createServer as createNetServer } from 'node:net';
import { getAIProviderStatus, validateAIProviderConfiguration, verifyAIProviderAccess } from './modules/ai-nexus/ai-provider.service';
import { startEmailVerificationCleanup } from './modules/auth/email-verification-cleanup';

dotenv.config();

const [databaseModule, appModule] = await Promise.all([
  import('./infrastructure/database/drizzle'),
  import('./app')
]);

const { db } = databaseModule;
const { createApp } = appModule;

function validateEnvironment(isProduction: boolean): void {
  const required = isProduction ? ['DATABASE_URL', 'JWT_SECRET', 'PORT'] : ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`);
  }

  if (isProduction && (process.env.JWT_SECRET?.length ?? 0) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters in production.');
  }
}

function isAddressInUse(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error && error.code === 'EADDRINUSE';
}

function getAddressInUsePort(error: unknown, fallbackPort: number): number {
  if (typeof error === 'object' && error !== null && 'port' in error && typeof error.port === 'number') {
    return error.port;
  }
  return fallbackPort;
}

async function assertPortAvailable(port: number): Promise<void> {
  const probe = createNetServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', reject);
    probe.listen({ port, host: '0.0.0.0', exclusive: true }, () => {
      probe.close((error) => error ? reject(error) : resolve());
    });
  });
}

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  validateEnvironment(isProduction);
  try {
    await assertPortAvailable(port);
  } catch (error) {
    if (isAddressInUse(error)) {
      const conflictingPort = getAddressInUsePort(error, port);
      throw new Error(`Port ${conflictingPort} is already in use. Stop the existing SkillBridge server before starting another instance.`);
    }
    throw error;
  }

  validateAIProviderConfiguration();
  await verifyAIProviderAccess();
  const aiProviders = getAIProviderStatus();
  console.log(`[SKILLBRIDGE] AI providers configured: ${aiProviders.configured ? 'yes' : 'no'}; primary=${aiProviders.primaryProvider}; fallback=${aiProviders.fallbackProvider}.`);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port.');
  }

  await db.init();
  console.log('[SKILLBRIDGE] Connected to the configured MySQL database via Drizzle.');
  let app: Awaited<ReturnType<typeof createApp>>;
  try {
    app = await createApp();
  } catch (error) {
    await db.close();
    throw error;
  }

  const stopEmailVerificationCleanup = startEmailVerificationCleanup();
  const server = app.listen(port, '0.0.0.0');
  let listening = false;
  server.on('error', (error: Error) => {
    if (listening) console.error('[SKILLBRIDGE] Server listener error:', error.message);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => {
        server.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.off('error', onError);
        listening = true;
        resolve();
      };
      server.once('listening', onListening);
      server.once('error', onError);
    });
  } catch (error) {
    stopEmailVerificationCleanup();
    await app.closeDevelopmentServer();
    await db.close();
    if (isAddressInUse(error)) {
      const conflictingPort = getAddressInUsePort(error, port);
      throw new Error(`Port ${conflictingPort} is already in use. Stop the existing SkillBridge server before starting another instance.`);
    }
    throw error;
  }
  console.log(`[SKILLBRIDGE] Server active at http://0.0.0.0:${port}`);

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[SKILLBRIDGE] Received ${signal}; shutting down.`);
    stopEmailVerificationCleanup();
    server.close(() => {
      void Promise.all([app.closeDevelopmentServer(), db.close()])
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          console.error('[SKILLBRIDGE] Shutdown failed:', error instanceof Error ? error.message : 'Unknown error');
          process.exit(1);
        });
    });
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[SKILLBRIDGE] Fatal startup error:', err instanceof Error ? err.message : 'Unknown startup error');
  process.exit(1);
});
