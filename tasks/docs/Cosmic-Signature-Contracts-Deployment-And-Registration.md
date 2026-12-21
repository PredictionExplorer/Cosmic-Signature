### Cosmic Signature Contracts Deployment And Registration

#### Introduction

This is a guide on how to deploy and register the production Cosmic Signature contracts on local and live blockchains.

Use `hardhat_on_localhost` for Hardhat Network, `arbitrumSepolia` for the testnet or `arbitrumOne` for the mainnet in place of `<network-name>`.

Paths and command examples are relative to the project root folder containing [hardhat.config.js](../../hardhat.config.js).

Start with testing on Hardhat Network. In a separate terminal, start the node and leave it running throughout the rehearsal.

```bash
scripts/hardhat-node.bash
```

#### Before You Make Any Changes in the Project

- For production, create a new Git branch and record the commit you created it from.

#### Create API Keys

- If you are dealing with a testnet or mainnet, you need an EtherScan API key. It will work for all blockchains, including ArbiScan.\
  At some point, they switched to V2 of their API, so old API keys aren't necessarily going to work. So you might need to get a new one.

#### Create Blockchain Accounts

- If you are dealing with a local blockchain, skip this section. We will use existing accounts.

- Create a deployer account and transfer some ETH to it.

- You can postpone this step. Optionally, create a charity account. On a testnet, you can use your own account. On a mainnet, you might want to use an account belonging to a real charity.

#### Edit Configuration Files

- `tasks/config/deploy-cosmic-signature-contracts-config-<network-name>.json`\
  These files are in the Git repo, so don't include any secrets in them.\
  For a local blockchain, it's OK to set `deployerPrivateKey` to a well known account private key. For a testnet or mainnet, leave it empty, so the task reads it from a Hardhat configuration variable.\
  Set `randomWalkNftAddress` to where the contract has been deployed. If you leave it empty or zero, it will be deployed, which is typically the right thing to do on a local blockchain.\
  Set `charityAddress` to your charity address. Or leave it empty or zero and later set it by making a call to `CharityWallet`.\
  The default `roundActivationTime` of `-1e9` leaves round zero inactive until you call `setRoundActivationTime` on the Game proxy.

#### Create Hardhat Configuration Variables

On public networks, prefer a local Bash wrapper that prompts silently for the required values, exports them and runs the task script.

- `HARDHAT_VAR_deployerPrivateKey_<network-name>` for the deployer or, when upgrading, the Game proxy's current owner
- `HARDHAT_VAR_etherScanApiKey_<network-name>` for ArbiScan registration only

To persist a value instead, run the corresponding command and enter the value at the prompt.

- `npx hardhat vars set deployerPrivateKey_<network-name>`
- `npx hardhat vars set etherScanApiKey_<network-name>`

#### Run Scripts

- **Keep the terminal output private.** The deployment task prints the resolved configuration, including the deployer private key (Comment-202610237).\
  Run `tasks/runners/run-deploy-cosmic-signature-contracts-<network-name>.bash`.

- Keep the new `tasks/output/deploy-cosmic-signature-contracts-report-<network-name>.json`. It contains the contract addresses needed for registration and upgrades. If the report already exists, the task stops before deploying anything.

- On public networks, also keep `.openzeppelin/`. OpenZeppelin uses its manifest to validate future upgrades. Note that Hardhat Network keeps its manifest in the system's temporary folder.

- On public networks, run `tasks/runners/run-register-cosmic-signature-contracts-<network-name>.bash`. Check the verified sources on ArbiScan, especially the Game proxy and implementation.

#### Caveats

- The registration task ignores a specific "Already Verified" error for the proxy (Comment-202509125). Check that ArbiScan links the proxy to the implementation. If necessary, link them manually.

#### Afterwards

- Make sure Git branch changes contain no secrets.

- For production, commit and push the exact deployment sources and configuration, the `tasks/output/` reports and the `.openzeppelin/` manifest. Keep deployment-specific changes on this branch so the deployed build can be reproduced.

- After a production deployment, switch back to `main` and consider copying over any generally useful edits.

- For a rehearsal, keep the records in place for the [Game upgrades](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md).

- Consider deleting secrets if you persisted them.

	- `npx hardhat vars delete deployerPrivateKey_<network-name>`

	- `npx hardhat vars delete etherScanApiKey_<network-name>`
