// Autonomo entry point.
import { config } from './config.mjs';
import { startServer } from './server.mjs';
import { scan } from './radar.mjs';
import { ledger } from './ledger.mjs';

console.log('Autonomo — autonomous micro-service factory');
console.log(`  mode        : ${config.mockMode ? 'mock (no accounts needed)' : 'live (Stripe enabled)'}`);
console.log(`  data dir    : ${config.dataDir}`);
console.log(`  guard       : target margin ${(config.guard.targetMargin * 100).toFixed(0)}%, fixed cost $${config.guard.fixedCostPerJob}`);

startServer();

async function radarTick() {
  try {
    const report = await scan();
    const top = report.opportunities[0];
    if (top) console.log(`[radar] top opportunity: ${top.keyword} (score ${top.score}, signals ${top.signals})`);
  } catch (e) {
    console.warn('[radar] scan failed:', String(e?.message || e));
  }
}

if (config.radar.intervalMin > 0) {
  radarTick();
  setInterval(radarTick, config.radar.intervalMin * 60 * 1000);
}

process.on('SIGINT', () => {
  console.log('\n[autonomo] shutting down. Ledger:', JSON.stringify(ledger.stats()));
  process.exit(0);
});
