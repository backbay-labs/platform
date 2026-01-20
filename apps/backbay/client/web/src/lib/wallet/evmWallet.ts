import EthereumProvider from '@walletconnect/ethereum-provider';

let providerPromise: Promise<EthereumProvider> | null = null;

const DEFAULT_EVM_CHAINS = [1, 8453, 137];

function requireProjectId(): string {
  const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
  if (!projectId) {
    throw new Error('Missing NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID');
  }
  return projectId;
}

export async function getEvmProvider(): Promise<EthereumProvider> {
  if (!providerPromise) {
    const projectId = requireProjectId();
    providerPromise = EthereumProvider.init({
      projectId,
      chains: DEFAULT_EVM_CHAINS,
      showQrModal: true,
      optionalChains: DEFAULT_EVM_CHAINS,
      methods: ['eth_sendTransaction', 'personal_sign', 'eth_signTypedData'],
      events: ['accountsChanged', 'chainChanged', 'disconnect'],
    });
  }
  return providerPromise;
}

export async function connectEvmWallet(): Promise<{ address: string; chainId: string | null }> {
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
  return { address, chainId };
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

export async function getEvmChainId(): Promise<string | null> {
  const provider = await getEvmProvider();
  if (provider.chainId) return String(provider.chainId);
  const chainId = (await provider.request({ method: 'eth_chainId' })) as string;
  return chainId ? String(parseInt(chainId, 16)) : null;
}

export async function subscribeEvmEvents(handlers: {
  onAccountsChanged?: (accounts: string[]) => void;
  onDisconnect?: () => void;
  onChainChanged?: (chainId: string) => void;
}): Promise<() => void> {
  const provider = await getEvmProvider();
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
    const remove =
      (provider as any).removeListener?.bind(provider) ||
      (provider as any).off?.bind(provider);
    if (remove) {
      remove('accountsChanged', handleAccounts);
      remove('disconnect', handleDisconnect);
      remove('chainChanged', handleChain);
    }
  };
}
