### Cosmic Signature Game Contract Upgrade And Re-Registration

#### Introduction

Read the [deployment overview](Cosmic-Signature-Contracts-Deployment-Overview.md) first. Each upgrade changes the implementation behind the existing Game proxy. Use the proxy address for all Game calls.

Paths are relative to the project root folder on the active branch.

#### Prepare the Deployment Branch

For testing, start with a [fresh deployment](Cosmic-Signature-Contracts-Deployment-Overview.md#rehearse-the-upgrade) or [fork Arbitrum One](Cosmic-Signature-Contracts-Deployment-Overview.md#rehearse-on-a-fork-of-arbitrum-one). For production, carry the deployment records forward as follows.

1. Switch to the previous deployment Git branch. Copy `tasks/output/` and `.openzeppelin/` to a folder outside the Git repo. Remember that on `v3-deployment`, the manifest folder is `tasks/runners/.openzeppelin/`.

2. Switch to the branch containing the new implementation and [create a deployment branch](Cosmic-Signature-Contracts-Deployment-And-Registration.md#create-a-deployment-git-branch) from it.

3. Before upgrading, restore the reports to `tasks/output/` and **the manifest folder to `.openzeppelin/`**. For V4 on Arbitrum One, the manifest must be at `.openzeppelin/arbitrum-one.json`.

The upgrade task will read the proxy address from the original deployment report and the current implementation address from the proxy (Comment-202606198).

#### Prepare the Owner Account

- Confirm the network and proxy address in the deployment records. Check that the proxy points to the expected implementation. The proxy's **current owner** must sign the upgrade.

#### Edit Configuration Files

- `tasks/config/upgrade-cosmic-signature-game-config-<network-name>-<cosmic-signature-game-contract-name>.json`\
  Keep `newInitializerMethodName` set to `reinitialize` so the proxy upgrade and initialization happen in one transaction. The initializer relies on the upgrade's owner check (Comment-202606128).

- Open the deployment configuration named by `deploymentConfigurationFilePath`. On `hardhat_on_localhost`, use the owner's local key for `deployerPrivateKey`. On public networks and their forks, leave it empty and [set the Hardhat configuration variables](Cosmic-Signature-Contracts-Deployment-And-Registration.md#create-hardhat-configuration-variables).

  Note that the fork uses the `arbitrumOne` deployment configuration and report, but the variable name must contain `arbitrumOneFork`.

- Before upgrading to V4, [deploy the companion contracts](Prizes-Wallet-Contract-Upgrade-And-Re-Registration.md#how-to-upgrade-prizeswallet). Make sure you replace the zero address in `newInitializerMethodParams` with the new wallet address.

#### Allow Time for the Upgrade

**Before upgrading to V4**, make sure V3 has completed at least one round (Comment-202503084).

The round must be inactive and `roundActivationTime - block.timestamp` sufficiently large when the upgrade executes.

- Before the first bid of the current round, you can postpone round activation with `setRoundActivationTime`.
- Once bidding has started, use `setDelayDurationBeforeRoundActivation` to extend the break after the main prize claim. Wait for the round to end.

#### Run Scripts

- Execute `tasks/runners/run-upgrade-cosmic-signature-game-<network-name>-<cosmic-signature-game-contract-name>.bash`. On Arbitrum Sepolia, check the [bytecode size limit](Cosmic-Signature-Contracts-Deployment-Overview.md#arbitrum-sepolia-bytecode-size-limit) if the implementation is too large.

- Keep the new `tasks/output/upgrade-cosmic-signature-game-report-<network-name>-<cosmic-signature-game-contract-name>.json` for registration. The task waits for the upgrade transaction and reads the new implementation address from the proxy's `Upgraded` event (Comment-202510208). If the report already exists, the task stops before upgrading.

- On public networks, run `tasks/runners/run-register-upgraded-cosmic-signature-game-<network-name>-<cosmic-signature-game-contract-name>.bash`. Check on ArbiScan that the proxy points to the new, verified implementation.

- Examine the Game proxy's `upgradeToAndCall` transaction receipt (on ArbiScan for public networks). Make sure the `Initialized` event reports the right version number. For V4, expect `Initialized(4)` and check that the proxy's `prizesWallet` points to the new wallet.

#### Afterwards

- If necessary, restore `delayDurationBeforeRoundActivation` and/or change `roundActivationTime`.

- [Save the deployment records and clean up any persisted secrets](Cosmic-Signature-Contracts-Deployment-And-Registration.md#afterwards).
