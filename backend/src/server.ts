import { createApp } from './app.js';
import { config } from './config/config.js';
import { pool } from './database/pool.js';

const server = createApp(config.frontendOrigin);

server.on('error', (error: Error) => {
  console.error('HTTP server error:', error);
  process.exitCode = 1;
  void pool.end().catch((dbError: unknown) => {
    console.error('Error closing database pool:', dbError);
  });
});

try {
  await pool.query('SELECT 1');
  server.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });
} catch (error) {
  console.error('Database connection failed:', error);
  await pool.end();
  process.exitCode = 1;
}

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received. Shutting down...`);
  server.close(async (error) => {
    if (error) {
      console.error('Error closing HTTP server:', error);
      process.exitCode = 1;
    }
    try {
      await pool.end();
    } catch (dbError) {
      console.error('Error closing database pool:', dbError);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
