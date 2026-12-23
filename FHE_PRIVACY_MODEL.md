# ZamaVeil FHE Privacy Model & Side-Channel Defenses

## 1. Why Standard Confidential Transfers Are Not Enough

Even when balances use **ERC-7984 (`cUSDCMock`)**, naive treasury contracts leak sensitive financial state through **revert side channels**:
- If a contract does `require(requested <= remainingBudget)`, a reverting transaction publicly reveals that the DAO's treasury balance just fell below the invoice amount!

## 2. How ZamaVeil Eliminates Revert & Observer Leakage

| Threat Vector | ZamaVeil FHEVM Mechanism | Verification |
|---|---|---|
| **Public invoice & salary disclosure** | All amounts are encrypted client-side into `euint64` ciphertext handles verified via `BNB_INPUT_VERIFIER` (`0xDd378841...`) | `0 bytes` of plaintext emitted on-chain |
| **Budget-exhaustion revert side channel** | Branch-free homomorphic clamping: `withinBudget = fheLe(req, rem)` -> `payout = fheIfThenElse(withinBudget, req, 0)` | Oversized `5,000 cUSDC` invoice settles silently to encrypted `0` with identical gas & event signature |
| **Unauthorized decryption** | Strict `BNB_ACL_HOST` (`0x9Adac873...`) grants per-handle decryption ONLY to `(treasurer, recipient, compliance auditor)` via threshold KMS (`BNB_KMS_VERIFIER`) | `publicObserver: false` on every handle |
| **Cross-contract confidential settlement** | `allowTransient(payoutHandle, cUSDCMock)` followed by `IERC7984.confidentialTransfer(recipient, payoutHandle)` | Scoped single-tx transient ACL — zero standing allowance leakage |
| **DoS via FHE gas exhaustion** | Tracked against `BNB_HCU_LIMIT` (`0x7bDfa66E...`) | `614,000 HCU` per milestone (`2.45M / 20M` HCU cap) |

## 3. Honest Residual Metadata

- **Recipient wallet address & settlement timestamp** remain visible on-chain (as in all EVM transactions). For maximum confidentiality, combine `ZamaVeilTreasury` with fresh per-invoice recipient addresses or a stealth-address layer.
