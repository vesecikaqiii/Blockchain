import { Injectable, computed, signal } from '@angular/core';
import { BrowserProvider, Contract, Eip1193Provider, TransactionReceipt } from 'ethers';
import { environment } from '../../../environments/environment';
import { APPROVAL_WORKFLOW_ABI, OnChainApprovalStatus } from '../blockchain/approval-workflow.abi';

export type WalletErrorCode =
  | 'metamask-unavailable'
  | 'connection-rejected'
  | 'wrong-network'
  | 'network-switch-failed'
  | 'contract-not-configured'
  | 'transaction-rejected'
  | 'transaction-reverted'
  | 'rpc-unavailable'
  | 'unknown';

export class WalletError extends Error {
  constructor(
    readonly code: WalletErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'WalletError';
  }
}

export interface OnChainApprovalRequest {
  documentId: string;
  versionNumber: number;
  requester: string;
  approverOne: string;
  approverTwo: string;
  status: OnChainApprovalStatus;
}

interface EthereumProvider extends Eip1193Provider {
  isMetaMask?: boolean;
  on?(event: string, handler: (payload: unknown) => void): void;
  removeListener?(event: string, handler: (payload: unknown) => void): void;
}

/**
 * Browser wallet integration. The private key never leaves MetaMask; this service
 * only requests accounts, validates the network and relays signing requests.
 */
@Injectable({ providedIn: 'root' })
export class WalletService {
  private readonly accountSignal = signal<string | null>(null);
  private readonly chainIdSignal = signal<number | null>(null);
  private listenersAttached = false;
  private accountChangeHandler: (() => void) | null = null;

  readonly account = this.accountSignal.asReadonly();
  readonly chainId = this.chainIdSignal.asReadonly();
  readonly connected = computed(() => this.accountSignal() !== null);
  readonly onExpectedNetwork = computed(() => this.chainIdSignal() === environment.chain.chainId);

  readonly expectedChainId = environment.chain.chainId;
  readonly expectedChainName = environment.chain.chainName;

  /** Callback invoked when the active MetaMask account changes. */
  onAccountChanged(handler: () => void): void {
    this.accountChangeHandler = handler;
  }

  isMetaMaskInstalled(): boolean {
    return this.getEthereum() !== null;
  }

  networkSwitchInstructions(): string {
    const chain = environment.chain;
    return (
      `Open MetaMask, add a custom network with RPC URL ${chain.rpcUrl}, ` +
      `chain ID ${chain.chainId} and currency symbol ${chain.currencySymbol}, then switch to "${chain.chainName}".`
    );
  }

  /** Connects after an explicit user action. Never called automatically. */
  async connect(): Promise<string> {
    const ethereum = this.requireEthereum();

    let accounts: string[];
    try {
      accounts = (await ethereum.request({ method: 'eth_requestAccounts' })) as string[];
    } catch (error) {
      throw this.toWalletError(error, 'connection-rejected', 'The wallet connection request was rejected.');
    }

    if (!accounts || accounts.length === 0) {
      throw new WalletError('connection-rejected', 'No wallet account was shared by MetaMask.');
    }

    this.accountSignal.set(accounts[0].toLowerCase());
    this.chainIdSignal.set(await this.readChainId());
    this.attachListeners(ethereum);

    return this.accountSignal()!;
  }

  disconnect(): void {
    this.accountSignal.set(null);
    this.chainIdSignal.set(null);
  }

  /** Requests the configured chain, adding it to MetaMask when unknown. */
  async ensureExpectedNetwork(): Promise<void> {
    const ethereum = this.requireEthereum();
    const chain = environment.chain;

    if ((await this.readChainId()) === chain.chainId) {
      this.chainIdSignal.set(chain.chainId);
      return;
    }

    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chain.chainIdHex }]
      });
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 4902) {
        try {
          await ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: chain.chainIdHex,
                chainName: chain.chainName,
                rpcUrls: [chain.rpcUrl],
                nativeCurrency: { name: chain.currencySymbol, symbol: chain.currencySymbol, decimals: 18 }
              }
            ]
          });
        } catch (addError) {
          throw this.toWalletError(addError, 'network-switch-failed', this.networkSwitchInstructions());
        }
      } else {
        throw this.toWalletError(error, 'network-switch-failed', this.networkSwitchInstructions());
      }
    }

    const current = await this.readChainId();
    this.chainIdSignal.set(current);

    if (current !== chain.chainId) {
      throw new WalletError('wrong-network', this.networkSwitchInstructions());
    }
  }

  async getApprovalRequest(onChainApprovalId: number): Promise<OnChainApprovalRequest> {
    const contract = await this.getContract(false);

    try {
      const result = await contract['getApprovalRequest'](onChainApprovalId);
      return {
        documentId: result[0] as string,
        versionNumber: Number(result[1]),
        requester: (result[2] as string).toLowerCase(),
        approverOne: (result[3] as string).toLowerCase(),
        approverTwo: (result[4] as string).toLowerCase(),
        status: Number(result[5]) as OnChainApprovalStatus
      };
    } catch (error) {
      throw this.toWalletError(error, 'rpc-unavailable', 'Unable to read the approval request from the contract.');
    }
  }

  /**
   * Signs and submits submitDecision from the connected approver wallet and waits
   * for the receipt. The contract therefore sees the approver as msg.sender.
   */
  async submitDecision(onChainApprovalId: number, approved: boolean): Promise<string> {
    await this.ensureExpectedNetwork();
    const contract = await this.getContract(true);

    let receipt: TransactionReceipt | null;
    try {
      const tx = await contract['submitDecision'](onChainApprovalId, approved);
      receipt = await tx.wait();
    } catch (error) {
      const code = (error as { code?: string | number }).code;
      if (code === 'ACTION_REJECTED' || code === 4001) {
        throw new WalletError('transaction-rejected', 'You rejected the transaction in MetaMask.');
      }
      if (code === 'CALL_EXCEPTION') {
        throw new WalletError(
          'transaction-reverted',
          'The approval contract rejected the transaction. You may not be a designated approver, or the request is already finalized.'
        );
      }
      if (code === 'INSUFFICIENT_FUNDS' || code === 'UNPREDICTABLE_GAS_LIMIT') {
        throw new WalletError('transaction-reverted', 'The transaction could not be funded or estimated. Check your account balance and gas settings.');
      }
      throw this.toWalletError(error, 'rpc-unavailable', 'The Ethereum node could not be reached.');
    }

    if (!receipt || receipt.status !== 1) {
      throw new WalletError('transaction-reverted', 'The decision transaction was mined but reverted.');
    }

    return receipt.hash;
  }

  private async getContract(withSigner: boolean): Promise<Contract> {
    const address = environment.approvalWorkflowContractAddress;
    if (!address) {
      throw new WalletError('contract-not-configured', 'The approval workflow contract address is not configured.');
    }

    const provider = new BrowserProvider(this.requireEthereum());
    const runner = withSigner ? await provider.getSigner() : provider;
    return new Contract(address, APPROVAL_WORKFLOW_ABI as unknown as string[], runner);
  }

  private async readChainId(): Promise<number> {
    const raw = (await this.requireEthereum().request({ method: 'eth_chainId' })) as string;
    return Number.parseInt(raw, 16);
  }

  private attachListeners(ethereum: EthereumProvider): void {
    if (this.listenersAttached || typeof ethereum.on !== 'function') {
      return;
    }

    ethereum.on('accountsChanged', payload => {
      const accounts = (payload as string[]) ?? [];
      this.accountSignal.set(accounts.length > 0 ? accounts[0].toLowerCase() : null);
      this.accountChangeHandler?.();
    });

    ethereum.on('chainChanged', payload => {
      this.chainIdSignal.set(Number.parseInt(payload as string, 16));
    });

    this.listenersAttached = true;
  }

  private requireEthereum(): EthereumProvider {
    const ethereum = this.getEthereum();
    if (!ethereum) {
      throw new WalletError(
        'metamask-unavailable',
        'MetaMask was not detected. Install the MetaMask browser extension to sign approval decisions.'
      );
    }
    return ethereum;
  }

  private getEthereum(): EthereumProvider | null {
    const candidate = (globalThis as { ethereum?: EthereumProvider }).ethereum;
    return candidate ?? null;
  }

  private toWalletError(error: unknown, code: WalletErrorCode, fallbackMessage: string): WalletError {
    if (error instanceof WalletError) {
      return error;
    }
    const reason = (error as { shortMessage?: string; message?: string }).shortMessage
      ?? (error as { message?: string }).message;
    return new WalletError(code, reason ? `${fallbackMessage} (${reason})` : fallbackMessage);
  }
}
