import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { logger } from './lib/logger.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      env: env.NODE_ENV,
      url: `http://localhost:${String(env.PORT)}`,
    },
    'Server API Perpus berhasil dijalankan',
  );
});

let stopCron: (() => void) | null = null;
if (env.CRON_ENABLED) {
  // Scheduler pengingat jatuh tempo & keterlambatan diaktifkan pada Fase 8
  stopCron = null;
}

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info({ signal }, 'Menerima sinyal penghentian, menutup server dengan aman...');

  if (stopCron) {
    stopCron();
  }

  const forceExitTimer = setTimeout(() => {
    logger.error('Timeout graceful shutdown tercapai, memaksa proses berhenti');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close((closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr }, 'Gagal menutup HTTP server');
    }

    void prisma
      .$disconnect()
      .then(() => {
        logger.info('Koneksi database ditutup. Server berhenti dengan aman.');
        process.exit(closeErr ? 1 : 0);
      })
      .catch((disconnectErr: unknown) => {
        logger.error({ err: disconnectErr }, 'Gagal menutup koneksi database');
        process.exit(1);
      });
  });
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});
