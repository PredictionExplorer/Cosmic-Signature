### Prizes Wallet Contract Upgrade And Re-Registration

#### Introduction

The [Game upgrade and registration tasks](../src/cosmic-signature-tasks.js) include optional code to deploy and register `PrizesWalletV2`. Both blocks are commented out by default.

Replacing the wallet deploys a separate contract and changes `prizesWallet` on the Game proxy. Existing prizes and donations stay in the old `PrizesWallet`, subject to its usual withdrawal rules.

**If possible, wait for bidding bots to withdraw their assets before replacing the wallet.** Bots that read the wallet address from the Game contract may overlook the old wallet.

#### How to Upgrade `PrizesWallet`

- Before the [Game upgrade](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md), uncomment the deployment block near Comment-202607153.

- Run the Game upgrade and note the new `PrizesWalletV2` address printed afterwards. The task saves the Game upgrade report **before** it deploys the wallet.

- Check both addresses. The Game proxy's `prizesWallet` should point to the new wallet, and the wallet's `game` should point to the proxy.

- Even though the Game upgrade and re-registration tasks do not actually read `prizesWalletAddress`, update it in this branch's copy of the original deployment report.

- On public networks, uncomment the registration block near Comment-202607156, fill in the proxy and new wallet addresses, then register the upgraded Game and wallet on ArbiScan.

- Before rehearsing the upgrade to `MockCosmicSignatureGameVNext`, comment out the wallet blocks again.

#### Web Site Changes

- Update the wallet address.

- Keep both wallets accessible until winners withdraw their assets from the old one.

- Donors must approve the new wallet for future token and NFT donations.

- Preserve the association between historical rounds and their wallet address in indexers and retrieval interfaces.

#### Testing With Asserts Enabled

If at least one round has ended, have the new wallet's owner call `setBypassSomeAsserts(true)` on it immediately before its first main prize claim, then `setBypassSomeAsserts(false)` afterwards. This bypasses checks that assume the wallet has the full round history (Comment-202610038).
