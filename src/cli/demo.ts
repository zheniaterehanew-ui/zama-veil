import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probeLiveZamaBscTestnet, runZamaVeilSimulation } from '../core/zama-veil.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..', '..');

async function main() {
  console.log('=== ZamaVeil — Confidential FHEVM Treasury & ERC-7984 cUSDCMock Escrow (BSC Testnet 97) ===\n');

  const liveBscTestnetProbe = await probeLiveZamaBscTestnet();
  if (liveBscTestnetProbe.status === 'live') {
    const deployedCount = liveBscTestnetProbe.contracts.filter((c) => c.deployed).length;
    console.log(
      `[LIVE BSC TESTNET #97] Block #${liveBscTestnetProbe.blockNumber} | ` +
        `${deployedCount}/${liveBscTestnetProbe.contracts.length} Zama FHEVM contracts verified deployed`
    );
    console.log(
      `  USDCMock:  ${liveBscTestnetProbe.usdcMockMetadata.name ?? 'n/a'} (${liveBscTestnetProbe.usdcMockMetadata.symbol ?? 'n/a'}, ` +
        `decimals=${liveBscTestnetProbe.usdcMockMetadata.decimals ?? 'n/a'})`
    );
    console.log(
      `  cUSDCMock: ${liveBscTestnetProbe.cUsdcMockMetadata.name ?? 'n/a'} (${liveBscTestnetProbe.cUsdcMockMetadata.symbol ?? 'n/a'}, ` +
        `decimals=${liveBscTestnetProbe.cUsdcMockMetadata.decimals ?? 'n/a'})`
    );
  } else {
    console.log(`[OFFLINE] BSC Testnet RPC unreachable: ${liveBscTestnetProbe.error}`);
  }

  const report = runZamaVeilSimulation({ liveBscTestnetProbe });

  console.log('\n--- Homomorphic Branch-Free Treasury Execution (euint64) ---');
  console.log(`Initial Encrypted Budget: ${report.encryptedTreasurySummary.initialBudgetUsdc} cUSDC`);
  console.log(`Total Settled (FHE):      ${report.encryptedTreasurySummary.totalSettledUsdc} cUSDC`);
  console.log(`Remaining Budget (FHE):   ${report.encryptedTreasurySummary.remainingBudgetUsdc} cUSDC`);
  console.log(`Branch-Free 0-Clamps:     ${report.encryptedTreasurySummary.silentlyClampedToZeroCount} (zero revert side-channel!)`);
  console.log(`Public Plaintext Leak:    ${report.encryptedTreasurySummary.publicPlaintextLeakBytes} bytes`);
  console.log(`Total HCU Consumed:       ${report.encryptedTreasurySummary.totalHcuConsumed.toLocaleString('en-US')} / ${report.encryptedTreasurySummary.txHcuCap.toLocaleString('en-US')}`);

  for (const m of report.milestones) {
    console.log(
      `  • #${m.milestoneId} ${m.label}: req=${m.requestedUsdcPlaintextForAudit} -> settled=${m.settledUsdcPlaintextForAudit} cUSDC ` +
        `| clamped=${m.branchFreeClampTriggered} | publicACL=${m.aclAllowedAccounts.publicObserver} | handle=${m.settledHandle.slice(0, 14)}...`
    );
  }

  const outPath = resolve(rootDir, 'docs', 'zama-veil-report.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\nWrote verified report to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
