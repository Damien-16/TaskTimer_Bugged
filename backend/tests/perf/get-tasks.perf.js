import autocannon from 'autocannon';
import app from '../../src/server.js';
import {
  connectTestDb,
  resetTestDb,
  seedTasks,
  generatePerfTasks,
  disconnectTestDb,
} from '../setup/testDb.js';

const TOTAL_TASKS = 100;
const TOTAL_REQUESTS = 200;
const CONNECTIONS = 10;
const MAX_P50_MS = 50;
const MAX_P95_MS = 150;

async function runPerf() {
  await connectTestDb();
  await resetTestDb();
  await seedTasks(generatePerfTasks(TOTAL_TASKS));

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/api/tasks`;

  try {
    const result = await autocannon({
      url,
      method: 'GET',
      amount: TOTAL_REQUESTS,
      connections: CONNECTIONS,
    });

    const totalErr = result.errors + result.timeouts + result.non2xx;
    const p50 = result.latency.p50;
    const p95 = result.latency.p97_5 ?? result.latency.p99;
    const avg = result.latency.average;
    const ok = totalErr === 0 && p50 < MAX_P50_MS && p95 < MAX_P95_MS;

    console.log('=== TEST DE PERFORMANCE — GET /api/tasks (TC-14) ===');
    console.log(`Date             : ${new Date().toISOString()}`);
    console.log(`Base             : tasktimer_test (${TOTAL_TASKS} tâches)`);
    console.log(`Charge           : ${TOTAL_REQUESTS} requêtes, ${CONNECTIONS} connexions concurrentes`);
    console.log(`Requêtes 2xx     : ${result['2xx']}`);
    console.log(`Erreurs / non2xx : ${totalErr} (errors=${result.errors}, timeouts=${result.timeouts}, non2xx=${result.non2xx})`);
    console.log(`Latence moyenne  : ${avg} ms`);
    console.log(`Latence p50      : ${p50} ms (seuil < ${MAX_P50_MS} ms)`);
    console.log(`Latence p97.5    : ${p95} ms (seuil p95 < ${MAX_P95_MS} ms)`);
    console.log(`Débit moyen      : ${result.requests.average} req/s`);
    console.log(`Verdict seuils   : ${ok ? 'CONFORME' : 'NON CONFORME'}`);

    if (!ok) {
      process.exitCode = 1;
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await resetTestDb();
    await disconnectTestDb();
  }
}

runPerf().catch((err) => {
  console.error(err);
  process.exit(1);
});
