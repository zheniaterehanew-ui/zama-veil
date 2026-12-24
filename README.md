# ZamaVeil — Confidential FHEVM Treasury & ERC-7984 `cUSDCMock` Escrow (BSC Testnet)

> **BNB Privacy Hackathon — `Zama — Confidential Onchain Finance` Track**  
> Branch-free Fully Homomorphic Encryption (FHEVM) corporate treasury & invoice escrow settling in **ERC-7984 `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`)**, verified live against **10 canonical Zama FHEVM contracts on BNB Smart Chain Testnet (Chain ID 97)**.

- **Live Studio:** https://zheniaterehanew-ui.github.io/zama-veil/
- **HD Demo Video:** https://zheniaterehanew-ui.github.io/zama-veil/ZamaVeil_Demo.mp4
- **Live BSC Testnet (97) Deployment (`ZamaVeilTreasury`):** [`0x46890d446255d7ea5c9c9e699a7df626ed040a2d`](https://testnet.bscscan.com/address/0x46890d446255d7ea5c9c9e699a7df626ed040a2d) (Tx: `0xd6d9edea6c5d8f853ed90ac513aa28b3e069edc16aa55a187ba3097a1e9fe2f3`, Block `150328998`)
- **FHE Privacy & Side-Channel Model:** [FHE_PRIVACY_MODEL.md](FHE_PRIVACY_MODEL.md)

---

## Key Capabilities

1. **Solidity FHEVM Contract ([`contracts/ZamaVeilTreasury.sol`](contracts/ZamaVeilTreasury.sol)):**
   - Wired directly to Zama's official BSC Testnet (97) protocol registry (`BNB_ACL_HOST` `0x9Adac873...`, `BNB_FHEVM_EXECUTOR` `0x24f6bBCd...`, `BNB_KMS_VERIFIER` `0x1F7CAD0c...`, `BNB_INPUT_VERIFIER` `0xDd378841...`, `BNB_HCU_LIMIT` `0x7bDfa66E...`, and `cUSDCMock` `0xbD875FBC...`).
   - **Branch-Free Homomorphic Budget Clamping:** Computes `withinBudget = fheLe(req, rem)` and `payout = fheIfThenElse(withinBudget, req, 0)` so an oversized `5,000 cUSDC` invoice settles silently to encrypted `0` instead of reverting and leaking treasury exhaustion!
   - **Strict `BNB_ACL_HOST` Selective Disclosure:** Grants decryption permissions ONLY to `(treasurer, recipient, optional auditor)` and uses `allowTransient` for ERC-7984 `cUSDCMock.confidentialTransfer(...)`.
2. **Live BSC Testnet (Chain ID 97) Verification ([`src/core/zama-veil.ts`](src/core/zama-veil.ts)):**
   - Probes all **10 canonical Zama Protocol contracts** live on BSC Testnet (97), reads live `USDCMock` & `cUSDCMock` token metadata, tracks per-milestone HCU budgets, and encodes exact ERC-7984 `confidentialTransfer(address,bytes32)` calldata.

---

## Quickstart & Verification

```bash
npm install
npm run typecheck
npm run build
npm test
npm run demo
```

---

## Visual Walkthrough

![ZamaVeil Studio — Live BSC Testnet Zama FHEVM Contracts & Encrypted Treasury](demo/zamaveil_overview.png)
![ZamaVeil Studio — Branch-Free Homomorphic Milestones & ACL Matrix](demo/zamaveil_fhe.png)
![ZamaVeil Studio — FHE Side-Channel Defense & ERC-7984 Architecture](demo/zamaveil_privacy.png)

## License

MIT
