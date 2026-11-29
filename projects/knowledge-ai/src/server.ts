import { app } from './app.ts';

const rawPort = process.env.PORT ?? '3000';
const port = Number(rawPort);

if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Knowledge AI listening at http://127.0.0.1:${port}`);
});

server.on('error', (error) => {
  console.error('Could not start Knowledge AI:', error.message);
  process.exitCode = 1;
});
