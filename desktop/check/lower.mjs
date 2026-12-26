// Starts a helper without the rights of an administrator, and speaks for it.
// node lower.mjs <port> <helper.exe>
import { spawn } from 'node:child_process';
import { connect } from 'node:net';

const [, , port, program] = process.argv;
const socket = connect(Number(port), '127.0.0.1', () => {
  const child = spawn(program, { stdio: ['pipe', 'pipe', 'inherit'] });
  socket.pipe(child.stdin);
  child.stdout.pipe(socket);
  child.on('exit', () => process.exit());
  socket.on('close', () => child.kill());
});
