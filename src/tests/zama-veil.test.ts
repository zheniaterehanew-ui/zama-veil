import { describe, expect, it } from 'vitest';
import { FHEVM_TX_HCU_CAP, runZamaVeilSimulation } from '../core/zama-veil.js';

describe('ZamaVeil — Confidential FHEVM Treasury & ERC-7984 Escrow', () => {
  it('settles valid milestones and silently clamps oversized invoices to encrypted zero without reverting', () => {
    const report = runZamaVeilSimulation();

    expect(report.encryptedTreasurySummary.initialBudgetUsdc).toBe('10000');
    expect(report.encryptedTreasurySummary.totalSettledUsdc).toBe('9500');
    expect(report.encryptedTreasurySummary.remainingBudgetUsdc).toBe('500');
    expect(report.encryptedTreasurySummary.settledWithinBudgetCount).toBe(3);
    expect(report.encryptedTreasurySummary.silentlyClampedToZeroCount).toBe(1);

    const oversized = report.milestones[2];
    expect(oversized.branchFreeClampTriggered).toBe(true);
    expect(oversized.settledUsdcPlaintextForAudit).toBe('0');
  });

  it('enforces strict BNB_ACL_HOST permissions denying public observers on every handle', () => {
    const report = runZamaVeilSimulation();

    expect(report.encryptedTreasurySummary.publicPlaintextLeakBytes).toBe(0);
    for (const m of report.milestones) {
      expect(m.aclAllowedAccounts.treasurer).toBe(true);
      expect(m.aclAllowedAccounts.recipient).toBe(true);
      expect(m.aclAllowedAccounts.auditor).toBe(true);
      expect(m.aclAllowedAccounts.publicObserver).toBe(false);
    }
  });

  it('stays well within BNB_HCU_LIMIT per-transaction compute cap and encodes ERC-7984 confidentialTransfer calldata', () => {
    const report = runZamaVeilSimulation();

    expect(report.encryptedTreasurySummary.totalHcuConsumed).toBeLessThan(FHEVM_TX_HCU_CAP);
    for (const m of report.milestones) {
      expect(m.erc7984TransferCalldataSelector.startsWith('0x')).toBe(true);
      expect(m.erc7984TransferCalldataBytes).toBe(68);
    }
  });
});
