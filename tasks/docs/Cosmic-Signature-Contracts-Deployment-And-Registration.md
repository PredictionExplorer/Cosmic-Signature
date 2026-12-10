### Cosmic Signature Contracts Deployment And Registration

#### Introduction

This is a guide on how to deploy and register the production Cosmic Signature contracts on local and live blockchains.

Not every game implementation supports a fresh deployment and round zero. Among others, one required feature is an `initialize` method. A typical game implementation supports only an upgrade to it from the previous version. See the [game upgrade guide](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md).

The following blockchains are supported: Hardhat Network (a local blockchain), Arbitrum Sepolia (a testnet), Arbitrum One (a mainnet).

All scripts assume that they are executed from the folder they are located in. So you must `cd` to the script's folder and execute the script like `./my-script.bash`.

Start with testing on Hardhat Network. You can start it by executing from the project root folder:

```bash
cd scripts
./hardhat-node.bash
```

#### Create a Deployment Git Branch

- Create a deployment Git branch. Name it similarly to a codebase snapshot branch described in `../../docs/codebase-snapshots.md`, only replace the word `snapshot` with `deployment`.

#### Create API Keys

- If you are dealing with a testnet or mainnet, you need an EtherScan API key. It will work for all blockchains, including ArbiScan.\
  At some point, they switched to V2 of their API, so old API keys aren't necessarily going to work. So you might need to get a new one.

#### Create Blockchain Accounts

- If you are dealing with a local blockchain, skip this section. We will use existing accounts.

- Create a deployer account and transfer some ETH to it.

- You can postpone this step. Optionally, create a charity account. On a testnet, you can use your own account. On a mainnet, you might want to use an account belonging to a real charity.

#### Edit Configuration Files

- `../config/deploy-cosmic-signature-contracts-config-<network-name>.json`\
  These files are in the Git repo, so don't include any secrets in them.\
  For a local blockchain, it's OK to set `deployerPrivateKey` to a well known account private key. For a testnet or mainnet, leave it empty, so that it was taken from a Hardhat configuration variable.\
  Set `randomWalkNftAddress` to where the contract has been deployed. If you leave it empty or zero, it will be deployed, which is typically the right thing to do on a local blockchain.\
  Set `charityAddress` to your charity address. Or leave it empty or zero and later set it by making a call to `CharityWallet`.\
  You probably don't need to change any other arguments.

#### Create Hardhat Configuration Variables

Save some arguments to Hardhat Configuration Variables. If you are dealing with a local blockchain, skip this section.\
(Begin each command with a space; ensure that doing so keeps a command out of command history.)

- ` export HARDHAT_VAR_deployerPrivateKey_<network-name>=0x_YOUR_DEPLOYER_PRIVATE_KEY_HERE`\
  or\
  ` npx hardhat vars set deployerPrivateKey_<network-name> 0x_YOUR_DEPLOYER_PRIVATE_KEY_HERE`

- ` export HARDHAT_VAR_etherScanApiKey_<network-name>=YOUR_ETHERSCAN_API_KEY_HERE`\
  or\
  ` npx hardhat vars set etherScanApiKey_<network-name> YOUR_ETHERSCAN_API_KEY_HERE`

#### Run Scripts

- Issue, When you execute this script, near Comment-202610237, the deployment task will log the resolved configuration to stdout, including the deployer private key. Therefore, keep the terminal output private.\
  Execute `../runners/run-deploy-cosmic-signature-contracts-<network-name>.bash`. It will deploy all Cosmic Signature contracts.

- Observe the newly created `../output/deploy-cosmic-signature-contracts-report-<network-name>.json` file. It contains addresses of all deployed contracts. Other scripts are going to use it.

- After you deploy to a mainnet or a testnet, you will notice the `.openzeppelin` subfolder under the folder in which you ran the deployment scripts. For Hardhat Network deployments, the folder is created in a temporary folder, so you won't see it. OpenZeppelin Hardhat Upgrades stores important tracking info in there. When upgrading to the next contract version, it will use the info or fail if it does not exist.

- Only if you are dealing with a mainnet or a testnet, execute `../runners/run-register-cosmic-signature-contracts-<network-name>.bash`. It will verify and register the source code of the deployed Cosmic Signature contracts on ArbiScan.

- Only if you are dealing with a mainnet or a testnet, on ArbiScan, examine the deployed contract addresses. Make sure the evidence of the registration is there, especially that of the game proxy and implementation contracts.

#### Caveats

- ArbiScan returns an "already verified" error if another contract with the same source code has already been verified/registered. Hardhat Verify ignores the error, but OpenZeppelin Hardhat Upgrades does not when registering a proxy contract. Near Comment-202509125, I have implemented logic that ignores that error.

- If a proxy and/or implementation contract registration failed with the "already verifified" error, sometimes it also fails to link the proxy with the implementation. If you observe such an error, link them manually on ArbiScan.

#### Notes

- (This section is currently empty.)

#### Afterwards

- Make sure the deployment Git branch changes contain no secrets.

- Commit and push the deployment Git branch. It includes the `../output/` reports and the `../runners/.openzeppelin/` manifest.

- Consider copying some of your changes back to the `main` branch.

- Switch back to the `main` branch.

- Consider deleting secrets if you persisted them.

	- `npx hardhat vars delete deployerPrivateKey_<network-name>`

	- `npx hardhat vars delete etherScanApiKey_<network-name>`
