import { TestBed } from '@angular/core/testing';
import { WalletError, WalletService } from './wallet.service';
import { environment } from '../../../environments/environment';

interface FakeEthereumOptions {
  accounts?: string[];
  chainId?: string;
  requestAccountsError?: unknown;
  switchError?: unknown;
}

function installEthereum(options: FakeEthereumOptions = {}): { calls: string[] } {
  const calls: string[] = [];
  let chainId = options.chainId ?? '0x7a69';

  (globalThis as Record<string, unknown>)['ethereum'] = {
    isMetaMask: true,
    on: () => undefined,
    request: async ({ method }: { method: string }) => {
      calls.push(method);
      switch (method) {
        case 'eth_requestAccounts':
          if (options.requestAccountsError) {
            throw options.requestAccountsError;
          }
          return options.accounts ?? ['0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'];
        case 'eth_chainId':
          return chainId;
        case 'wallet_switchEthereumChain':
          if (options.switchError) {
            throw options.switchError;
          }
          chainId = environment.chain.chainIdHex;
          return null;
        default:
          return null;
      }
    }
  };

  return { calls };
}

function removeEthereum(): void {
  delete (globalThis as Record<string, unknown>)['ethereum'];
}

describe('WalletService', () => {
  let service: WalletService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(WalletService);
  });

  afterEach(() => removeEthereum());

  it('reports MetaMask as unavailable when no provider is injected', async () => {
    removeEthereum();

    expect(service.isMetaMaskInstalled()).toBeFalse();
    await expectAsync(service.connect()).toBeRejectedWithError(/MetaMask was not detected/);
  });

  it('connects and exposes the lowercase account on the expected network', async () => {
    installEthereum({ accounts: ['0xAbCdEf0000000000000000000000000000000001'] });

    const account = await service.connect();

    expect(account).toBe('0xabcdef0000000000000000000000000000000001');
    expect(service.connected()).toBeTrue();
    expect(service.onExpectedNetwork()).toBeTrue();
  });

  it('surfaces a rejected connection request', async () => {
    installEthereum({ requestAccountsError: { code: 4001, message: 'User rejected' } });

    await expectAsync(service.connect()).toBeRejectedWithError(/rejected/i);
    expect(service.connected()).toBeFalse();
  });

  it('detects the wrong network and switches when asked', async () => {
    installEthereum({ chainId: '0x1' });

    await service.connect();
    expect(service.onExpectedNetwork()).toBeFalse();

    await service.ensureExpectedNetwork();
    expect(service.onExpectedNetwork()).toBeTrue();
  });

  it('explains how to switch when the network cannot be changed', async () => {
    installEthereum({ chainId: '0x1', switchError: { code: -32000, message: 'nope' } });
    await service.connect();

    await expectAsync(service.ensureExpectedNetwork()).toBeRejectedWithError(/chain ID 31337/);
  });

  it('clears state on disconnect', async () => {
    installEthereum();
    await service.connect();

    service.disconnect();

    expect(service.connected()).toBeFalse();
    expect(service.chainId()).toBeNull();
  });

  it('carries a machine readable error code', () => {
    const error = new WalletError('transaction-reverted', 'reverted');
    expect(error.code).toBe('transaction-reverted');
  });
});
