// One build for every Vercel deployment of this repo.
// 1. Always: the website (the Control Room at /, Sign-On at /control-room/), built by Vite into dist/.
//    A production build hides the Q-1042 portal (VITE_STRATA_ENV=production); previews keep it at /?view=portal.
// 2. Only where the ledger is configured (Preview = Dev/Test, private): the ledger One Full Run.
//    The public website has no ledger settings, so it never writes to a ledger.
import { spawnSync } from 'node:child_process';

function run(script) {
  const r = spawnSync('npm', ['run', script], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

process.env.VITE_STRATA_ENV = process.env.VERCEL_ENV || 'preview';
run('build');
if (process.env.STRATA_LEDGER_TOKEN) {
  if (process.env.VERCEL_ENV === 'production' && !process.env.STRATA_PROMOTION) {
    console.error('Refusing to run the ledger in a production build: Production needs its own go-ahead from Ron.');
    process.exit(1);
  }
  run('ledger:cloud');
} else {
  console.log('No ledger settings on this deployment: website only, no ledger run.');
}
