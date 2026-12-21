### Cosmic Signature Contracts Deployment And Registration

#### Introduction

Read the [deployment overview](Cosmic-Signature-Contracts-Deployment-Overview.md) first. Follow this guide on a branch that includes the V1 Game contract.

Paths and command examples are relative to the project root folder. Note that on the V3 snapshot branch, you must still switch to `tasks/runners/`. Use `bash ./run-...` there to avoid the older scripts' hardcoded Bash path.

#### Create a Deployment Git Branch

- For production, create a deployment Git branch. Use the [snapshot branch name](../../docs/codebase-snapshots.md#snapshot-branches-and-deployment-order) with `-deployment` in place of `-snapshot`.

#### Create API Keys

- For registration on ArbiScan, you need an Etherscan API key.

#### Create Blockchain Accounts

- On `hardhat_on_localhost`, use the existing signer accounts.

- On a public blockchain, fund the deployer account with ETH. The deployer initially owns the Game proxy and every other newly deployed contract that supports ownership.

- Choose a charity address. Or, you can do this later. For testing, you can use one of your own accounts.

#### Edit Configuration Files

Review `tasks/config/deploy-cosmic-signature-contracts-config-<network-name>.json`. Remember that these files are in Git, so keep secrets out of them.

- `deployerPrivateKey` can hold a local signer key on `hardhat_on_localhost`. Leave it empty on public networks and their forks so the task reads the key from a Hardhat configuration variable.
- Set `randomWalkNftAddress` to the existing Random Walk NFT contract address. Leave it empty or zero to deploy a new one for testing.
- Set `charityAddress` to the charity's address, or leave it empty or zero to set later.
- Set `roundActivationTime` to a Unix timestamp in seconds, for example a few days from now. The default `-1e9` leaves round zero inactive until you call `setRoundActivationTime` on the Game proxy.

#### Create Hardhat Configuration Variables

On public networks and their forks, replace `<network-name>` with the Hardhat network name. Prefer a local Bash wrapper that prompts silently for the required values, exports them and runs the task script.

- `HARDHAT_VAR_deployerPrivateKey_<network-name>` for the deployer or, when upgrading, the Game proxy's current owner
- `HARDHAT_VAR_etherScanApiKey_<network-name>` for ArbiScan registration only

To persist a value instead, run the corresponding command and enter the value at the prompt.

- `npx hardhat vars set deployerPrivateKey_<network-name>`
- `npx hardhat vars set etherScanApiKey_<network-name>`

#### Run Scripts

- **Keep the terminal output private.** The deployment task prints the resolved configuration, including the deployer private key (Comment-202610237).\
  Run `tasks/runners/run-deploy-cosmic-signature-contracts-<network-name>.bash`.

- Keep the new `tasks/output/deploy-cosmic-signature-contracts-report-<network-name>.json`. It contains the contract addresses needed for registration and upgrades. If the report already exists, the task stops before deploying anything.

- On public networks, also keep `.openzeppelin/` (`tasks/runners/.openzeppelin/` on the V3 snapshot branch). OpenZeppelin uses its manifest to validate future upgrades. Note that Hardhat Network keeps its manifest in the system's temporary folder.

- On public networks, run `tasks/runners/run-register-cosmic-signature-contracts-<network-name>.bash`. Check the verified sources on ArbiScan, especially the Game proxy and implementation.

#### Caveats

- The registration task ignores a specific "Already Verified" error for the proxy (Comment-202509125). Check that ArbiScan links the proxy to the implementation. If necessary, link them manually.

#### Afterwards

- For production, check the changes for secrets, then commit and push the deployment branch, including the `tasks/output/` reports and the OpenZeppelin manifest. Switch back to `main` and bring over any generally useful edits.

- If you persisted secrets, consider removing them with the following commands.

	- `npx hardhat vars delete deployerPrivateKey_<network-name>`

	- `npx hardhat vars delete etherScanApiKey_<network-name>`

- If you postponed setting the charity address or activating round zero, call `CharityWallet.setCharityAddress` or the Game proxy's `setRoundActivationTime` as needed.
