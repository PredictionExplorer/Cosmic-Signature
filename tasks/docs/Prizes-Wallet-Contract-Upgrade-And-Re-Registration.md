### Prizes Wallet Contract Upgrade And Re-Registration

#### Introduction

The [V4 companion contract tasks](../src/cosmic-signature-tasks.js) deploy and register `PrizesWalletV2`. Both use `tasks/config/deploy-cosmic-signature-game-v4-companion-contracts-config-<network-name>.json`.

Replacing the wallet deploys a separate contract and changes `prizesWallet` on the Game proxy. Existing prizes and donations stay in the old `PrizesWallet`, subject to its usual withdrawal rules.

**If possible, wait for bidding bots to withdraw their assets before replacing the wallet.** Bots that read the wallet address from the Game contract may overlook the old wallet.

#### How to Upgrade `PrizesWallet`

1. Check that the companion and [Game upgrade](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md#edit-configuration-files) configurations specify the same `deploymentConfigurationFilePath`. Both companion tasks will read the proxy address from the original deployment report.

2. Run `tasks/runners/run-deploy-cosmic-signature-game-v4-companion-contracts-<network-name>.bash` (Comment-202607153). Keep the new report at the companion configuration's `reportFilePath`. Check that the wallet's `game` points to the intended proxy.

3. Copy `prizesWalletAddress` from the new report into `newInitializerMethodParams` in `tasks/config/upgrade-cosmic-signature-game-config-<network-name>-CosmicSignatureGameV4.json`, replacing the zero address.

4. On public networks, run `tasks/runners/run-register-cosmic-signature-game-v4-companion-contracts-<network-name>.bash` to verify the wallet on ArbiScan. The task reads the new wallet address from the companion contracts deployment report (Comment-202607156).

5. [Upgrade the Game](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md#allow-time-for-the-upgrade). The proxy switches wallets during `reinitialize`.

6. Even though the Game upgrade task does not read `prizesWalletAddress` from the original deployment report, update it in the deployment branch's copy. However, when rehearsing on a fork, leave the original Arbitrum One report unchanged.

#### Web Site Changes

- Update the wallet address.

- Keep both wallets accessible until winners withdraw their assets from the old one.

- Preserve the association between historical rounds and their wallet address in indexers and retrieval interfaces.

- Donors must approve the new wallet for future token and NFT donations.

#### Testing With Asserts Enabled

If at least one round has ended, have the new wallet's owner call `setBypassSomeAsserts(true)` on it immediately before its first main prize claim, then `setBypassSomeAsserts(false)` afterwards. This bypasses checks that assume the wallet has the full round history (Comment-202610038).
