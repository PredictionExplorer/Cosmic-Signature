### Cosmic Signature Game Contract Upgrade And Re-Registration

#### Introduction

This is a guide on how to upgrade and re-register the Cosmic Signature Game contract.

Start with the [deployment guide](Cosmic-Signature-Contracts-Deployment-And-Registration.md). The same networks are supported.

Paths and command examples are relative to the project root folder containing [hardhat.config.js](../../hardhat.config.js).

#### Prepare the Deployment Branch

For a fresh rehearsal of V1 through V3 on this branch, keep the deployment records in place. **Note that if you used the old runners on a public network, you must restore `tasks/runners/.openzeppelin/` as `.openzeppelin/` at the project root.**

If the previous deployment was on another branch, follow these steps before upgrading.

1. Copy `tasks/output/` and, on public networks, the OpenZeppelin manifest folder outside the Git repo.
2. Switch to the branch containing the new implementation and [create a deployment branch](Cosmic-Signature-Contracts-Deployment-And-Registration.md#before-you-make-any-changes-in-the-project).
3. Restore the reports to `tasks/output/` and the manifest folder to `.openzeppelin/`.

The task reads the proxy address from the original deployment report and the current implementation address from the proxy (Comment-202606198). OpenZeppelin uses the manifest to validate the new implementation.

#### Validate the Deployed and to be Deployed Contracts

- Review and run the relevant `slither/slither-check-upgradeability-*.bash` script. See the [manual](../../slither/slither-check-upgradeability-manual.md) for its limitations.

#### Create API Keys

- See the [deployment guide](Cosmic-Signature-Contracts-Deployment-And-Registration.md#create-api-keys).

#### Prepare the Owner Account

- Use the current Game proxy owner account, even if ownership changed after deployment.

#### Edit Configuration Files

- `tasks/config/deploy-cosmic-signature-contracts-config-<network-name>.json`\
  On Hardhat Network, set `deployerPrivateKey` to the current owner's local key. On public networks, leave it empty.

- `tasks/config/upgrade-cosmic-signature-game-config-<network-name>-<cosmic-signature-game-contract-name>.json`\
  It's unlikely that you need to edit it (but review the Caveats section).\
  The production config files and scripts contain the words `arbitrumOne` and `CosmicSignatureGameV2` (or V3+ when upgrading to respective versions) in their names.

#### Create Hardhat Configuration Variables

- On public networks, [set the Hardhat configuration variables](Cosmic-Signature-Contracts-Deployment-And-Registration.md#create-hardhat-configuration-variables). Make sure `deployerPrivateKey_<network-name>` matches the current contract owner.

#### When Testing

- Complete at least round zero with `CosmicSignatureGame` (V1) before upgrading to V2 (Comment-202607079). Activate the round, place an ETH bid and claim the main prize. You can then upgrade to V2 and V3 during the same inactive period.

#### V2-to-V3 Release Checks

- Yuriy's comment. Taras'es AI agent has added this section. I normally try to keep things simple and not too verbose, but I mostly preserved this one. Parts of it duplicate other instructions elewhere in this doc.

- Pin the V3 source commit and the deployed V2 proxy, implementation, chain ID, and observation block. Local V2 source has been refactored since deployment; comparing only two current source files is insufficient.

- Keep `newInitializerMethodName` set to `reinitialize`. The task passes it as `upgradeProxy`'s `call`, so the upgrade and initialization occur atomically. `reinitialize` is external without `onlyOwner`; omitting that atomic call leaves its one-time invocation available to another caller (Comment-202606128).

- The committed V3 configurations set both `unsafeAllowRenames` and `unsafeSkipStorageCheck` to `false`. Retain storage validation. The historical V1-to-V2 exception described below is not an instruction to bypass validation for V3.

- Review the values changed by `CosmicSignatureGameV3.reinitialize` (Comment-202610175); other existing configuration is carried forward.

- Run `npm run hardhat-test-quick` from the project root folder. In particular, review the `CosmicSignatureGameV3-DeployedV2StorageLayout`, `CosmicSignatureGameV3-StorageLayout`, and `CosmicSignatureGame-All-Versions-Upgrade` suites. The first uses a committed deployed-V2 layout, not a live fork; the second upgrades local fixtures. No mainnet-fork rehearsal is configured by these scripts.

- Before submitting the real upgrade, separately rehearse the intended transaction against a pinned Arbitrum fork with the actual proxy state and owner. The ordinary localhost runner starts an empty local chain and does not perform this rehearsal automatically.

#### Run Scripts

- Execute `tasks/runners/run-upgrade-cosmic-signature-game-<network-name>-<cosmic-signature-game-contract-name>.bash`. It will upgrade the game contract.

- Keep the new `tasks/output/upgrade-cosmic-signature-game-report-<network-name>-<cosmic-signature-game-contract-name>.json` report for registration. The task waits for the upgrade transaction and reads the new implementation address from the proxy's `Upgraded` event (Comment-202510208). If the report already exists, the task stops before upgrading.

- Only if you are dealing with a mainnet or a testnet, execute `tasks/runners/run-register-upgraded-cosmic-signature-game-<network-name>-<cosmic-signature-game-contract-name>.bash`. It will verify and register the source code of the deployed game contract implementation on ArbiScan.

- Only if you are dealing with a mainnet or a testnet, on ArbiScan, examine the proxy and implementation contract addresses. Make sure the evidence of the re-registration is there. Review what variables the new contract's `reinitialize` method modified and confirm on ArbiScan that the variables have the expected values.

#### Caveats

- See the [deployment guide](Cosmic-Signature-Contracts-Deployment-And-Registration.md#caveats).

- The upgrade is restricted to only the owner and requires the current bidding round to be inactive (`block.timestamp < roundActivationTime`). To increase the inactivity duration, while the current bidding round is active, increase `delayDurationBeforeRoundActivation`, and while no bid has been placed in the current bidding round yet, increase `roundActivationTime` by calling respective setters. Confirm on ArbiScan that in the proxy contract the variable value has changed.

- The contract upgrade configuration supports the `unsafeAllowRenames` and `unsafeSkipStorageCheck` params. But avoid setting any of them to `true`.

- You might want to test the initial deployment of all contracts and then upgrading the game contract to `CosmicSignatureGameV2`, `CosmicSignatureGameV3`, ..., and then to `CosmicSignatureGameOpenBid`. This is just for a test. It would be incorrect to upgrade to `CosmicSignatureGameOpenBid` after an arbitrary version in the production, even if it was a real useful contract. See Comment-202606084 and Comment-202606126 for details.\
  OpenZeppelin would actually disallow the upgrade from V2+ to `CosmicSignatureGameOpenBid`. Storage check would fail. Therefore, in `tasks/config/upgrade-cosmic-signature-game-config-<network-name>-CosmicSignatureGameOpenBid.json` you must set `unsafeSkipStorageCheck` to `true`.

- **Historical V1-to-V2 exception.** Skip this workaround when rehearsing with a fresh deployment from this branch.\
  When developing V2, I made 2 refactorings in V1's `CosmicSignatureGameStorage`.\
  (1) I renamed `cstRewardAmountForBidding` to `bidCstRewardAmount` (which I further renamed in V2).\
  (2) I reduced `__gap_persistent` length a few orders of magnitude, because OpenZeppelin's upgradeable contract validation logic executed by `HardhatRuntimeEnvironment.upgrades.upgradeProxy` was crashing due to an overflow. But storage layout remains compatible because the given storage variable is the last. Testing with `CosmicSignatureGameOpenBid` has not run into this case because it added a storage variable after the gap (which is actually a violation of Comment-202412148).\
  The original V1 manifest still records the deployed storage layout. Therefore, when upgrading to V2 in the production, OpenZeppelin's upgradeable contract validation logic will complain. To silence it, before upgrading, make the following edits. In `tasks/config/upgrade-cosmic-signature-game-config-arbitrumOne-CosmicSignatureGameV2.json`, set `unsafeSkipStorageCheck` to `true`. In `CosmicSignatureGameStorageV2Base`, near `bidCstRewardAmountMultiplier`, comment out `@custom:oz-renamed-from` and uncomment another that specifies `cstRewardAmountForBidding`.

#### Afterwards

- If necessary, restore `delayDurationBeforeRoundActivation` and/or change `roundActivationTime`.

- See the [deployment guide](Cosmic-Signature-Contracts-Deployment-And-Registration.md#afterwards).
