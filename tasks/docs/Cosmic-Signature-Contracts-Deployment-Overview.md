# Cosmic Signature Contracts Deployment Overview

Paths and command examples in these guides are relative to the project root folder containing [hardhat.config.js](../../hardhat.config.js) on the active branch.

On Arbitrum One, the Game proxy already runs V3. Follow the [Game upgrade guide](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md) to upgrade that proxy to V4. **Deploy the [new prizes wallet](Prizes-Wallet-Contract-Upgrade-And-Re-Registration.md) first.** The proxy switches wallets in the upgrade transaction.

For a fresh deployment, start with the [deployment guide](Cosmic-Signature-Contracts-Deployment-And-Registration.md). Only `CosmicSignatureGame` (V1) supports `initialize` and round zero. Later versions use `reinitialize` to upgrade from the preceding version. The V4 branch still has the initial deployment scripts, but the V1 sources are on the snapshot branches.

## Networks and Scripts

Use the network names from `hardhat.config.js` to select the scripts for each network.

| Network | Name | Purpose |
| --- | --- | --- |
| Hardhat Network | `hardhat_on_localhost` | Start with a fresh local chain |
| Arbitrum One fork on Hardhat Network | `arbitrumOneFork` | Rehearse locally with production state |
| Arbitrum Sepolia | `arbitrumSepolia` | Public testing |
| Arbitrum One | `arbitrumOne` | Production |

The local, Arbitrum Sepolia, and fork deployment and upgrade scripts enable Solidity assertions and preprocessing for SMTChecker. SMTChecker itself stays off.

For a fresh local chain, start the node in a separate terminal and leave it running throughout the rehearsal.

```bash
scripts/hardhat-node.bash
```

The deployment, upgrade, and registration scripts are in `tasks/runners/`. Registration verifies the source code on ArbiScan and applies only to public networks.

<!-- todo-1 On migration to the monorepo, verify the configuration, report and OpenZeppelin manifest paths used by the runners. Update the steps for bringing deployment records over from the old Git repository. -->

## Rehearse the Upgrade

Start locally, then repeat on Arbitrum Sepolia. When testing, you can skip creating dedicated deployment branches. Check the [upgrade timing](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md#allow-time-for-the-upgrade) before you start.

1. Switch to `20261125-CosmicSignatureGameV3-snapshot`. It includes the contracts and scripts for V1 through V3. On both branches you can launch the scripts from any folder.

2. Deploy the initial contracts, including V1 and the original `PrizesWallet`. You can play a few rounds with each Game version.

3. Complete at least round zero with V1 before upgrading to V2 (Comment-202607079).\
   On Arbitrum Sepolia, you can shorten the round by calling `setMainPrizeTimeIncrementInMicroSeconds` on the Game proxy with a value of one million while the round is inactive.\
   Call `setRoundActivationTime` with the current time, place an ETH bid and have that bidder claim the main prize at or after `mainPrizeTime`.\
   On Hardhat Network, you can advance the block timestamp to `roundActivationTime` if you scheduled activation in the future, or to `mainPrizeTime` after bidding.\
   You can ask your AI agent to write a script making these calls. The V3 snapshot branch still has examples under `live-blockchain-testing/`.

4. Upgrade to V2 and then to V3. You can skip playing on V2. **Complete at least one round on V3** as in step 3, because V4 needs the first bid's raffle weight from that round (Comment-202503084).

5. Move `tasks/output/` and, on Arbitrum Sepolia, `.openzeppelin/` outside the project folder, undo any rehearsal edits to tracked files, switch to the V4 branch, and move `tasks/output/` and, on Arbitrum Sepolia, `.openzeppelin/` back to the project folder.\
\
  When deploying to a public network, OpenZeppelin creates its manifest in the `.openzeppelin/` folder. When deploying to Hardhat Network the manifest is created in the system's temporary folder. When upgrading, OpenZeppelin uses the manifest to validate the upgrade.

6. [Deploy the V4 companion contracts](Prizes-Wallet-Contract-Upgrade-And-Re-Registration.md#how-to-upgrade-prizeswallet). Make sure you copy the new wallet address into `newInitializerMethodParams` in the V4 upgrade configuration.

7. Upgrade to V4.

8. Finish by upgrading to `MockCosmicSignatureGameVNext`. Note that the mock cannot play the game.

You can also deploy each pre-V4 version from its own snapshot branch, deployment branch or deployment commit. This guide does not cover those variations.

### Arbitrum Sepolia Bytecode Size Limit

Solidity assertions or preprocessing for SMTChecker can push some Game versions over Arbitrum Sepolia's bytecode size limit. If an upgrade fails because the contract is too large, comment out `ENABLE_SMTCHECKER` and/or `ENABLE_ASSERTS` exports in that version's Arbitrum Sepolia upgrade script. Use the same settings in its registration script.

You can run `npm run hardhat-test-quick` to compare builds. The [`CosmicSignatureGame-All-Versions-Upgrade` test](../../test/tests-src/CosmicSignatureGame-All-Versions-Upgrade.js) prints each Game implementation's runtime bytecode size. A negative margin means the build is too large.

Starting with the V3 snapshot branch, the test uses earlier Game versions from their respective snapshots. V2 exceeds the limit with assertions alone. However, the deployment and upgrade scripts on the V3 snapshot branch compile the refactored V1 through V3 from that branch's sources. All three fit with both preprocessing options enabled.

To check a particular build, look at `deployedBytecode` in the contract's artifact (two hex digits per byte, excluding `0x`).

## Rehearse on a Fork of Arbitrum One

Use the V4 branch to rehearse the upgrade with the deployed V3 implementation and its state at a particular block.

1. Create an [Alchemy app](https://dashboard.alchemy.com/) with Arbitrum Mainnet enabled. The fork uses [Alchemy's archive data](https://www.alchemy.com/rpc/arbitrum). Run `npx hardhat vars set althemyTestAppApiKey` and enter the app's API key at the prompt.

2. Copy these files from `v3-deployment` to the V4 branch. The companion contracts deployment and Game upgrade tasks will read the proxy address from the report. OpenZeppelin will use the manifest to validate the upgrade.
   - Keep `tasks/output/deploy-cosmic-signature-contracts-report-arbitrumOne.json` at the same path.
   - Copy `tasks/runners/.openzeppelin/arbitrum-one.json` to **`.openzeppelin/arbitrum-one.json`**.

3. Check `blockNumber` near Comment-202612236 in [hardhat.config.js](../../hardhat.config.js). V3 had already completed a round at the configured block. For a direct upgrade, allow enough time before round activation. You can also start before V3's first bid or mid-round and finish the round on the fork before upgrading.

4. Run `scripts/hardhat-node-arbitrumOneFork.bash` and leave it running.

   Note that on the fork, the bytecode at both `ArbSys` and `ArbGasInfo` is a single `0xfe` (`INVALID`) opcode. Each call consumes all gas forwarded to it, so a main prize claim will likely run out of gas. **Before claiming on V3 or V4**, replace both precompiles with test doubles as shown near Comment-202612259. The upgrade itself does not use these precompiles.

5. If the Game proxy's owner needs ETH for gas, run `scripts/transfer-eth-arbitrumOneFork.bash <owner-address> 0.2` in another terminal. This sends 0.2 ETH from Hardhat signer 0 on the fork.

6. Have a [local Bash wrapper](Cosmic-Signature-Contracts-Deployment-And-Registration.md#create-hardhat-configuration-variables) prompt silently for the private key of the owner at the fork block and export it as `HARDHAT_VAR_deployerPrivateKey_arbitrumOneFork`. Use the wrapper for the deployment and both upgrades below.

7. Run `tasks/runners/run-deploy-cosmic-signature-game-v4-companion-contracts-arbitrumOneFork.bash`.

8. [Populate `newInitializerMethodParams`](Prizes-Wallet-Contract-Upgrade-And-Re-Registration.md#how-to-upgrade-prizeswallet) in `tasks/config/upgrade-cosmic-signature-game-config-arbitrumOneFork-CosmicSignatureGameV4.json`.

9. Upgrade to V4 with `tasks/runners/run-upgrade-cosmic-signature-game-arbitrumOneFork-CosmicSignatureGameV4.bash`.

10. Optionally, play a few rounds. For the first V4 main prize claim, follow the [instructions for testing with asserts enabled](Prizes-Wallet-Contract-Upgrade-And-Re-Registration.md#testing-with-asserts-enabled).

11. Finish with `tasks/runners/run-upgrade-cosmic-signature-game-arbitrumOneFork-MockCosmicSignatureGameVNext.bash`.

To repeat the rehearsal, restart the node and remove only the `arbitrumOneFork` reports from `tasks/output/` (the companion deployment and both upgrades). **Keep the original `arbitrumOne` deployment report and manifest.**

## Upgrade on Arbitrum One

Delete or move the test reports and manifests out of the Git repo and undo any rehearsal edits. Start with a clean working tree.

Coordinate with Yuriy to create the [snapshot and deployment branches](../../docs/codebase-snapshots.md#snapshot-branches-and-deployment-order). The snapshot preserves the code for future tests. Before upgrading on the deployment branch, [restore the production reports and OpenZeppelin manifest](Cosmic-Signature-Game-Contract-Upgrade-And-Re-Registration.md#prepare-the-deployment-branch) from `v3-deployment`.
