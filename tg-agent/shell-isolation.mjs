import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const sudo = '/usr/bin/sudo';
const nobodyUid = '65534';
const unavailable = () => new Error('Không thể xác nhận cô lập sandbox. Không chạy lệnh.');

export function createShellIsolation({ cwd, env }, {
  exec = execFileAsync, launch = spawn, parentUid = process.getuid?.(),
} = {}) {
  const prefix = ['-n', '-u', 'nobody', '--', '/usr/bin/env', '-i',
    ...Object.entries(env).map(([key, value]) => `${key}=${value}`)];
  let verified = false;
  return {
    async verify() {
      verified = false;
      try {
        if (!Number.isInteger(parentUid) || String(parentUid) === nobodyUid) throw unavailable();
        const { stdout } = await exec(sudo, [...prefix, '/usr/bin/id', '-u'], {
          cwd, env: {}, timeout: 5_000,
        });
        if (stdout.trim() !== nobodyUid) throw unavailable();
        verified = true;
      } catch {
        throw unavailable();
      }
    },
    isVerified: () => verified,
    spawnBash(command, stdio, jobTag = '') {
      if (!verified) throw unavailable();
      if (jobTag && !/^[a-zA-Z0-9_-]+$/.test(jobTag)) throw unavailable();
      const tagEnv = jobTag ? [`CRAI_JOB_ID=${jobTag}`] : [];
      return launch(sudo, [...prefix, ...tagEnv, '/bin/bash', '-c', `umask 000; ${command}`], {
        cwd, env: {}, stdio,
      });
    },
    killJob(jobTag) {
      if (!verified || !jobTag || !/^[a-zA-Z0-9_-]+$/.test(jobTag)) return;
      exec(sudo, ['-n', '-u', 'nobody', '--', '/bin/bash', '-c',
        `for p in /proc/[0-9]*; do tr '\\0' '\\n' < "$p/environ" 2>/dev/null | grep -qx "CRAI_JOB_ID=${jobTag}" && kill -9 "\${p##*/}" 2>/dev/null; done; true`,
      ], { cwd, env: {}, timeout: 5_000 }).catch(() => {});
    },
  };
}
