import EthereumProvider from '@walletconnect/ethereum-provider';

type EvmProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  chainId?: string | number;
  connect?: () => Promise<void>;
  disconnect?: () => Promise<void>;
  enable?: () => Promise<unknown>;
  on?: (event: any, handler: (...args: any[]) => void) => unknown;
  removeListener?: (event: any, handler: (...args: any[]) => void) => unknown;
  off?: (event: any, handler: (...args: any[]) => void) => unknown;
};

type EvmProviderSource = 'walletconnect' | 'injected';

let providerPromise: Promise<EvmProvider> | null = null;
let providerSource: EvmProviderSource | null = null;

const DEFAULT_EVM_CHAINS = [1, 8453, 137] as [number, ...number[]];
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const toHex = (value: bigint | number) => `0x${value.toString(16)}`;

function getWalletConnectProjectId(): string | null {
  return process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? null;
}

function getInjectedProvider(): EvmProvider | null {
  if (typeof window === 'undefined') return null;
  const ethereum = (window as unknown as { ethereum?: EvmProvider }).ethereum;
  if (!ethereum || typeof ethereum.request !== 'function') return null;
  return ethereum;
}

function providerLabel(source: EvmProviderSource | null) {
  return source === 'injected' ? 'Browser Wallet' : 'WalletConnect';
}

export function getEvmProviderLabel(): string {
  return providerLabel(providerSource);
}

export async function getEvmProvider(): Promise<EvmProvider> {
  if (!providerPromise) {
    const injected = getInjectedProvider();
    const projectId = getWalletConnectProjectId();

    if (!projectId) {
      if (injected) {
        providerSource = 'injected';
        providerPromise = Promise.resolve(injected);
      } else {
        throw new Error(
          'Missing NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID and no injected wallet found'
        );
      }
    } else {
      providerPromise = EthereumProvider.init({
        projectId,
        chains: DEFAULT_EVM_CHAINS,
        showQrModal: true,
        optionalChains: DEFAULT_EVM_CHAINS,
        methods: [
          'eth_accounts',
          'eth_requestAccounts',
          'eth_getBalance',
          'eth_chainId',
          'eth_blockNumber',
          'eth_getBlockByNumber',
          'eth_getLogs',
          'eth_call',
          'eth_estimateGas',
          'eth_gasPrice',
          'eth_sendTransaction',
          'personal_sign',
          'eth_signTypedData',
        ],
        events: ['accountsChanged', 'chainChanged', 'disconnect'],
      })
        .then((provider) => {
          providerSource = 'walletconnect';
          return provider;
        })
        .catch((error) => {
          if (injected) {
            providerSource = 'injected';
            return injected;
          }
          throw error;
        });
    }
  }
  return providerPromise!;
}

export async function connectEvmWallet(): Promise<{
  address: string;
  chainId: string | null;
  provider?: string;
}> {
  const provider = await getEvmProvider();
  if (typeof provider.connect === 'function') {
    await provider.connect();
  } else if (typeof (provider as any).enable === 'function') {
    await (provider as any).enable();
  } else {
    await provider.request({ method: 'eth_requestAccounts' });
  }
  const accounts = (await provider.request({
    method: 'eth_accounts',
  })) as string[];
  const address = accounts?.[0];
  if (!address) {
    throw new Error('WalletConnect returned no accounts');
  }
  const chainId = provider.chainId ? String(provider.chainId) : null;
  return { address, chainId, provider: getEvmProviderLabel() };
}

export async function disconnectEvmWallet(): Promise<void> {
  const provider = await getEvmProvider();
  if (typeof provider.disconnect === 'function') {
    await provider.disconnect();
  }
}

export async function getEvmAccounts(): Promise<string[]> {
  const provider = await getEvmProvider();
  const accounts = (await provider.request({
    method: 'eth_accounts',
  })) as string[];
  return accounts ?? [];
}

export async function getEvmBalance(address: string): Promise<bigint> {
  const provider = await getEvmProvider();
  const balanceHex = (await provider.request({
    method: 'eth_getBalance',
    params: [address, 'latest'],
  })) as string;
  return BigInt(balanceHex);
}

export async function readErc20Balance(address: string, tokenAddress: string): Promise<bigint> {
  const provider = await getEvmProvider();
  const data = `0x70a08231${address.replace(/^0x/, '').padStart(64, '0')}`;
  const result = (await provider.request({
    method: 'eth_call',
    params: [
      {
        to: tokenAddress,
        data,
      },
      'latest',
    ],
  })) as string;
  return BigInt(result);
}

export async function getEvmBlockNumber(): Promise<number> {
  const provider = await getEvmProvider();
  const hex = (await provider.request({ method: 'eth_blockNumber' })) as string;
  return parseInt(hex, 16);
}

export async function getEvmBlockTimestamp(blockNumber: number): Promise<number> {
  const provider = await getEvmProvider();
  const block = (await provider.request({
    method: 'eth_getBlockByNumber',
    params: [toHex(blockNumber), false],
  })) as { timestamp?: string } | null;
  if (!block?.timestamp) return 0;
  return parseInt(block.timestamp, 16) * 1000;
}

export async function getEvmTokenTransferLogs(params: {
  tokenAddress: string;
  address: string;
  fromBlock: number;
  toBlock: number;
}): Promise<
  Array<{
    transactionHash: string;
    blockNumber: number;
    from: string;
    to: string;
    value: bigint;
  }>
> {
  const provider = await getEvmProvider();
  const logs = (await provider.request({
    method: 'eth_getLogs',
    params: [
      {
        address: params.tokenAddress,
        fromBlock: toHex(params.fromBlock),
        toBlock: toHex(params.toBlock),
        topics: [TRANSFER_TOPIC, null, null],
      },
    ],
  })) as Array<{
    transactionHash: string;
    blockNumber: string;
    topics: string[];
    data: string;
  }>;

  const target = params.address.toLowerCase().replace(/^0x/, '');
  return logs
    .map((log) => {
      const from = `0x${log.topics[1]?.slice(-40) ?? ''}`.toLowerCase();
      const to = `0x${log.topics[2]?.slice(-40) ?? ''}`.toLowerCase();
      return {
        transactionHash: log.transactionHash,
        blockNumber: parseInt(log.blockNumber, 16),
        from,
        to,
        value: BigInt(log.data),
      };
    })
    .filter(
      (log) =>
        log.from.replace(/^0x/, '') === target ||
        log.to.replace(/^0x/, '') === target
    );
}

export async function getEvmChainId(): Promise<string | null> {
  const provider = await getEvmProvider();
  if (provider.chainId) return String(provider.chainId);
  const chainId = (await provider.request({ method: 'eth_chainId' })) as string;
  return chainId ? String(parseInt(chainId, 16)) : null;
}

export async function estimateEvmFee(params: {
  from: string;
  to: string;
  value: bigint;
  data?: string;
}): Promise<{ gasLimit: bigint; gasPrice: bigint; fee: bigint }> {
  const provider = await getEvmProvider();
  const gasLimitHex = (await provider.request({
    method: 'eth_estimateGas',
    params: [
      {
        from: params.from,
        to: params.to,
        value: toHex(params.value),
        data: params.data,
      },
    ],
  })) as string;
  const gasPriceHex = (await provider.request({ method: 'eth_gasPrice' })) as string;
  const gasLimit = BigInt(gasLimitHex);
  const gasPrice = BigInt(gasPriceHex);
  return { gasLimit, gasPrice, fee: gasLimit * gasPrice };
}

export async function sendEvmTransaction(params: {
  from: string;
  to: string;
  value: bigint;
  data?: string;
}): Promise<string> {
  const provider = await getEvmProvider();
  const txHash = (await provider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: params.from,
        to: params.to,
        value: toHex(params.value),
        data: params.data,
      },
    ],
  })) as string;
  return txHash;
}

export async function subscribeEvmEvents(handlers: {
  onAccountsChanged?: (accounts: string[]) => void;
  onDisconnect?: () => void;
  onChainChanged?: (chainId: string) => void;
}): Promise<() => void> {
  const provider = await getEvmProvider();
  if (!provider.on) {
    return () => {};
  }
  const handleAccounts = (accounts: string[]) => {
    handlers.onAccountsChanged?.(accounts);
  };
  const handleDisconnect = () => {
    handlers.onDisconnect?.();
  };
  const handleChain = (chainId: string) => {
    handlers.onChainChanged?.(chainId);
  };

  provider.on('accountsChanged', handleAccounts);
  provider.on('disconnect', handleDisconnect);
  provider.on('chainChanged', handleChain);

  return () => {
    const remove = provider.removeListener?.bind(provider) || provider.off?.bind(provider);
    if (remove) {
      remove('accountsChanged', handleAccounts);
      remove('disconnect', handleDisconnect);
      remove('chainChanged', handleChain);
    }
  };
}
