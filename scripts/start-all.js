const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function launch(name, cwd, args) {
  const proc = spawn(npmCmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
  });

  proc.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });

  return proc;
}

const mode = process.argv[2] || 'dev';
const serverArgs = mode === 'start' ? ['start'] : ['run', 'dev'];
const clientArgs = ['run', 'dev'];

console.log('Starting Krikbuzz Live backend (port 4000) and frontend (port 5173)...');
const server = launch('server', path.join(rootDir, 'server'), serverArgs);
const client = launch('client', path.join(rootDir, 'client'), clientArgs);

function shutdown() {
  try { server.kill('SIGTERM'); } catch {}
  try { client.kill('SIGTERM'); } catch {}
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
