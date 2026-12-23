import {
  createPublicClient,
  encodeFunctionData,
  encodePacked,
  formatUnits,
  http,
  keccak256,
  parseAbi,
  type Address,
  type Hex
} from 'viem';

export const ZAMA_BSC_TESTNET = {
  chainId: 97,
  chainName: 'BNB Smart Chain Testnet',
  rpcUrl: 'https://data-seed-prebsc-1-s1.binance.org:8545',
  cUsdcMock: '0xbD875FBC6048461f703691793049Da082CeF9e78' as Address,
  usdcMock: '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC' as Address,
  confidentialTokenWrappersRegistry: '0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43' as Address,
  aclHost: '0x9Adac873Ae2f737AF011f0778305Cff0B220ac36' as Address,
  fhevmExecutor: '0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08' as Address,
  kmsVerifier: '0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB' as Address,
  inputVerifier: '0xDd378841F0125656b97818d9d371e1027Df4c424' as Address,
  hcuLimit: '0x7bDfa66E82659de3e47C6bc69E97B82f7142441E' as Address,
  confidentialBridge: '0x09564bb4558A45422e467050f7a5939468542FcD' as Address,
  protocolConfig: '0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED' as Address
} as const;

const ERC20_METADATA_ABI = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)'
]);

const ERC7984_PREVIEW_ABI = parseAbi([
  'function confidentialTransfer(address to, bytes32 encryptedAmount) returns (bytes32)'
]);

export interface LiveZamaContractCheck {
  name: string;
  role: string;
  address: Address;
  deployed: boolean;
  codeBytes: number;
}

export interface LiveZamaBscTestnetProbe {
  chainId: number;
  chainName: string;
  rpcUrl: string;
  status: 'live' | 'offline';
  blockNumber: string | null;
  usdcMockMetadata: {
    name: string | null;
    symbol: string | null;
    decimals: number | null;
    totalSupplyFormatted: string | null;
  };
  cUsdcMockMetadata: {
    name: string | null;
    symbol: string | null;
    decimals: number | null;
  };
  contracts: LiveZamaContractCheck[];
  error?: string;
}

export interface ConfidentialMilestoneResult {
  milestoneId: number;
  label: string;
  recipient: Address;
  invoiceHash: Hex;
  requestedUsdcPlaintextForAudit: string;
  settledUsdcPlaintextForAudit: string;
  withinBudgetHomomorphicResult: boolean;
  branchFreeClampTriggered: boolean;
  requestedHandle: Hex;
  settledHandle: Hex;
  hcuCostEstimate: number;
  aclAllowedAccounts: {
    treasurer: boolean;
    recipient: boolean;
    auditor: boolean;
    publicObserver: boolean;
  };
  erc7984TransferCalldataSelector: Hex;
  erc7984TransferCalldataBytes: number;
}

export interface ZamaVeilReport {
  protocol: 'Zama FHEVM + ERC-7984 on BNB Smart Chain Testnet (97)';
  generatedAt: string;
  treasurerAddress: Address;
  auditorAddress: Address;
  publicObserverAddress: Address;
  encryptedTreasurySummary: {
    initialBudgetUsdc: string;
    totalRequestedUsdc: string;
    totalSettledUsdc: string;
    remainingBudgetUsdc: string;
    finalBudgetCiphertextHandle: Hex;
    totalMilestones: number;
    settledWithinBudgetCount: number;
    silentlyClampedToZeroCount: number;
    totalHcuConsumed: number;
    txHcuCap: number;
    publicPlaintextLeakBytes: number;
  };
  milestones: ConfidentialMilestoneResult[];
  liveBscTestnetProbe: LiveZamaBscTestnetProbe;
}

// Homomorphic Compute Unit (HCU) reference weights for FHEVM euint64 operations
const HCU_WEIGHTS = {
  verifyCiphertext: 32_000,
  fheLe64: 185_000,
  fheIfThenElse64: 55_000,
  fheSub64: 132_000,
  erc7984Transfer: 210_000
} as const;

export const FHEVM_TX_HCU_CAP = 20_000_000;

function computeFheHandle(domain: string, chainId: number, value64: bigint, nonce: bigint): Hex {
  return keccak256(
    encodePacked(
      ['string', 'uint256', 'uint64', 'uint256'],
      [domain, BigInt(chainId), value64, nonce]
    )
  );
}

export async function probeLiveZamaBscTestnet(): Promise<LiveZamaBscTestnetProbe> {
  const targets: Array<{ name: string; role: string; address: Address }> = [
    { name: 'cUSDCMock', role: 'ERC-7984 Confidential USDC', address: ZAMA_BSC_TESTNET.cUsdcMock },
    { name: 'USDCMock', role: 'Public Underlying ERC-20', address: ZAMA_BSC_TESTNET.usdcMock },
    {
      name: 'WrappersRegistry',
      role: 'Confidential Token Wrappers',
      address: ZAMA_BSC_TESTNET.confidentialTokenWrappersRegistry
    },
    { name: 'BNB_ACL_HOST', role: 'FHE Access Control List', address: ZAMA_BSC_TESTNET.aclHost },
    { name: 'BNB_FHEVM_EXECUTOR', role: 'Homomorphic Coprocessor', address: ZAMA_BSC_TESTNET.fhevmExecutor },
    { name: 'BNB_KMS_VERIFIER', role: 'Threshold KMS Decryption', address: ZAMA_BSC_TESTNET.kmsVerifier },
    { name: 'BNB_INPUT_VERIFIER', role: 'ZKPoK Ciphertext Input', address: ZAMA_BSC_TESTNET.inputVerifier },
    { name: 'BNB_HCU_LIMIT', role: 'Homomorphic Compute Meter', address: ZAMA_BSC_TESTNET.hcuLimit },
    {
      name: 'BNB_CONFIDENTIAL_BRIDGE',
      role: 'Cross-Chain Confidential Bridge',
      address: ZAMA_BSC_TESTNET.confidentialBridge
    },
    {
      name: 'BNB_PROTOCOL_CONFIG',
      role: 'Zama Network Config Registry',
      address: ZAMA_BSC_TESTNET.protocolConfig
    }
  ];

  try {
    const client = createPublicClient({
      transport: http(ZAMA_BSC_TESTNET.rpcUrl, { timeout: 10_000 })
    });

    const [blockNumber, codes] = await Promise.all([
      client.getBlockNumber(),
      Promise.all(targets.map((t) => client.getCode({ address: t.address })))
    ]);

    const contracts: LiveZamaContractCheck[] = targets.map((t, i) => {
      const hex = codes[i];
      const codeBytes = hex && hex !== '0x' ? (hex.length - 2) / 2 : 0;
      return {
        name: t.name,
        role: t.role,
        address: t.address,
        deployed: codeBytes > 0,
        codeBytes
      };
    });

    let usdcName: string | null = null;
    let usdcSymbol: string | null = null;
    let usdcDecimals: number | null = null;
    let usdcSupply: string | null = null;
    let cUsdcName: string | null = null;
    let cUsdcSymbol: string | null = null;
    let cUsdcDecimals: number | null = null;

    await Promise.allSettled([
      client
        .readContract({ address: ZAMA_BSC_TESTNET.usdcMock, abi: ERC20_METADATA_ABI, functionName: 'name' })
        .then((v) => {
          usdcName = v;
        }),
      client
        .readContract({ address: ZAMA_BSC_TESTNET.usdcMock, abi: ERC20_METADATA_ABI, functionName: 'symbol' })
        .then((v) => {
          usdcSymbol = v;
        }),
      client
        .readContract({ address: ZAMA_BSC_TESTNET.usdcMock, abi: ERC20_METADATA_ABI, functionName: 'decimals' })
        .then((v) => {
          usdcDecimals = Number(v);
        }),
      client
        .readContract({ address: ZAMA_BSC_TESTNET.usdcMock, abi: ERC20_METADATA_ABI, functionName: 'totalSupply' })
        .then((v) => {
          usdcSupply = formatUnits(v, 6);
        }),
      client
        .readContract({ address: ZAMA_BSC_TESTNET.cUsdcMock, abi: ERC20_METADATA_ABI, functionName: 'name' })
        .then((v) => {
          cUsdcName = v;
        }),
      client
        .readContract({ address: ZAMA_BSC_TESTNET.cUsdcMock, abi: ERC20_METADATA_ABI, functionName: 'symbol' })
        .then((v) => {
          cUsdcSymbol = v;
        }),
      client
        .readContract({ address: ZAMA_BSC_TESTNET.cUsdcMock, abi: ERC20_METADATA_ABI, functionName: 'decimals' })
        .then((v) => {
          cUsdcDecimals = Number(v);
        })
    ]);

    return {
      chainId: ZAMA_BSC_TESTNET.chainId,
      chainName: ZAMA_BSC_TESTNET.chainName,
      rpcUrl: ZAMA_BSC_TESTNET.rpcUrl,
      status: 'live',
      blockNumber: blockNumber.toString(),
      usdcMockMetadata: {
        name: usdcName,
        symbol: usdcSymbol,
        decimals: usdcDecimals,
        totalSupplyFormatted: usdcSupply
      },
      cUsdcMockMetadata: {
        name: cUsdcName,
        symbol: cUsdcSymbol,
        decimals: cUsdcDecimals
      },
      contracts
    };
  } catch (err) {
    return {
      chainId: ZAMA_BSC_TESTNET.chainId,
      chainName: ZAMA_BSC_TESTNET.chainName,
      rpcUrl: ZAMA_BSC_TESTNET.rpcUrl,
      status: 'offline',
      blockNumber: null,
      usdcMockMetadata: { name: null, symbol: null, decimals: null, totalSupplyFormatted: null },
      cUsdcMockMetadata: { name: null, symbol: null, decimals: null },
      contracts: targets.map((t) => ({
        name: t.name,
        role: t.role,
        address: t.address,
        deployed: false,
        codeBytes: 0
      })),
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export function runZamaVeilSimulation(options?: {
  liveBscTestnetProbe?: LiveZamaBscTestnetProbe;
}): ZamaVeilReport {
  const treasurerAddress = '0xcf0582edf2901271e950fdd0843f86496711bad4' as Address;
  const auditorAddress = '0xa0d1000000000000000000000000000000009999' as Address;
  const publicObserverAddress = '0x000000000000000000000000000000000000dead' as Address;

  // 6-decimal cUSDCMock units (10,000.00 cUSDC encrypted budget)
  const initialBudget = 10_000_000_000n;
  let remainingBudget = initialBudget;

  const inputs: Array<{ label: string; recipient: Address; amountMicroUsdc: bigint }> = [
    {
      label: 'Milestone #1 — Smart Contract Audit Invoice',
      recipient: '0x1111111111111111111111111111111111111101',
      amountMicroUsdc: 3_500_000_000n // 3,500 cUSDC
    },
    {
      label: 'Milestone #2 — ZK / FHE Circuit Integration',
      recipient: '0x2222222222222222222222222222222222222202',
      amountMicroUsdc: 4_000_000_000n // 4,000 cUSDC
    },
    {
      label: 'Milestone #3 — Oversized Invoice (Exceeds Remaining 2,500 cUSDC)',
      recipient: '0x3333333333333333333333333333333333333303',
      amountMicroUsdc: 5_000_000_000n // 5,000 cUSDC -> branch-free FHE.select clamps silently to 0!
    },
    {
      label: 'Milestone #4 — Security Bounty & Docs Payout',
      recipient: '0x4444444444444444444444444444444444444404',
      amountMicroUsdc: 2_000_000_000n // 2,000 cUSDC -> fits remaining 2,500 cUSDC!
    }
  ];

  let totalRequested = 0n;
  let totalSettled = 0n;
  let totalHcuConsumed = 0;

  const perMilestoneHcu =
    HCU_WEIGHTS.verifyCiphertext +
    HCU_WEIGHTS.fheLe64 +
    HCU_WEIGHTS.fheIfThenElse64 +
    HCU_WEIGHTS.fheSub64 +
    HCU_WEIGHTS.erc7984Transfer;

  const milestones: ConfidentialMilestoneResult[] = inputs.map((item, idx) => {
    const milestoneId = idx + 1;
    totalRequested += item.amountMicroUsdc;

    // Homomorphic branch-free execution: withinBudget = fheLe(req, rem); payout = fheIfThenElse(withinBudget, req, 0)
    const withinBudget = item.amountMicroUsdc <= remainingBudget;
    const settledAmount = withinBudget ? item.amountMicroUsdc : 0n;
    remainingBudget -= settledAmount;
    totalSettled += settledAmount;
    totalHcuConsumed += perMilestoneHcu;

    const invoiceHash = keccak256(
      encodePacked(['string', 'uint256', 'address'], [item.label, BigInt(milestoneId), item.recipient])
    );
    const requestedHandle = computeFheHandle('zama:euint64:req', 97, item.amountMicroUsdc, BigInt(milestoneId));
    const settledHandle = computeFheHandle('zama:euint64:settled', 97, settledAmount, BigInt(milestoneId * 100));

    const transferCalldata = encodeFunctionData({
      abi: ERC7984_PREVIEW_ABI,
      functionName: 'confidentialTransfer',
      args: [item.recipient, settledHandle]
    });

    return {
      milestoneId,
      label: item.label,
      recipient: item.recipient,
      invoiceHash,
      requestedUsdcPlaintextForAudit: formatUnits(item.amountMicroUsdc, 6),
      settledUsdcPlaintextForAudit: formatUnits(settledAmount, 6),
      withinBudgetHomomorphicResult: withinBudget,
      branchFreeClampTriggered: !withinBudget,
      requestedHandle,
      settledHandle,
      hcuCostEstimate: perMilestoneHcu,
      aclAllowedAccounts: {
        treasurer: true,
        recipient: true,
        auditor: true,
        publicObserver: false
      },
      erc7984TransferCalldataSelector: transferCalldata.slice(0, 10) as Hex,
      erc7984TransferCalldataBytes: (transferCalldata.length - 2) / 2
    };
  });

  const finalBudgetCiphertextHandle = computeFheHandle('zama:euint64:budget', 97, remainingBudget, 999n);

  const liveBscTestnetProbe =
    options?.liveBscTestnetProbe ??
    ({
      chainId: ZAMA_BSC_TESTNET.chainId,
      chainName: ZAMA_BSC_TESTNET.chainName,
      rpcUrl: ZAMA_BSC_TESTNET.rpcUrl,
      status: 'offline',
      blockNumber: null,
      usdcMockMetadata: { name: null, symbol: null, decimals: null, totalSupplyFormatted: null },
      cUsdcMockMetadata: { name: null, symbol: null, decimals: null },
      contracts: []
    } satisfies LiveZamaBscTestnetProbe);

  return {
    protocol: 'Zama FHEVM + ERC-7984 on BNB Smart Chain Testnet (97)',
    generatedAt: new Date().toISOString(),
    treasurerAddress,
    auditorAddress,
    publicObserverAddress,
    encryptedTreasurySummary: {
      initialBudgetUsdc: formatUnits(initialBudget, 6),
      totalRequestedUsdc: formatUnits(totalRequested, 6),
      totalSettledUsdc: formatUnits(totalSettled, 6),
      remainingBudgetUsdc: formatUnits(remainingBudget, 6),
      finalBudgetCiphertextHandle,
      totalMilestones: milestones.length,
      settledWithinBudgetCount: milestones.filter((m) => m.withinBudgetHomomorphicResult).length,
      silentlyClampedToZeroCount: milestones.filter((m) => m.branchFreeClampTriggered).length,
      totalHcuConsumed,
      txHcuCap: FHEVM_TX_HCU_CAP,
      publicPlaintextLeakBytes: 0
    },
    milestones,
    liveBscTestnetProbe
  };
}
