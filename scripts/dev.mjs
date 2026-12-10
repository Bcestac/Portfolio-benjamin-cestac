import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const extraArgs = process.argv.slice(2);

const apiProc = spawn(npmCmd, ['run', 'dev:api'], {
  stdio: 'inherit',
  shell: isWin,
});

const ngArgs = ['exec', '--', 'ng', 'serve', ...extraArgs];
const webProc = spawn(npmCmd, ngArgs, {
  stdio: 'inherit',
  shell: isWin,
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (!apiProc.killed) apiProc.kill();
  if (!webProc.killed) webProc.kill();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

apiProc.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});

webProc.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 0);
});
