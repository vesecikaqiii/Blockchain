export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:5231',
  blockchainNetwork: 'Hardhat local network (chainId 31337)',
  chain: {
    chainId: 31337,
    chainIdHex: '0x7a69',
    chainName: 'Hardhat Local',
    rpcUrl: 'http://127.0.0.1:8545',
    currencySymbol: 'ETH',
    blockExplorerUrl: null as string | null
  },
  approvalWorkflowContractAddress: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512'
};
