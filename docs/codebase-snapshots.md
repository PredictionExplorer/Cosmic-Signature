todo-1 Review this doc and possibly delete unnecessary content.

# Codebase Snapshots

Unless otherwise specified, paths and commands below are relative to the project root folder containing `hardhat.config.js` on the branch in use.

Each snapshot branch preserves the Solidity sources, tests, and other files for a past deployment. The current development branch keeps a copy of each snapshot branch's Hardhat build outputs. Tests use these outputs to replay the deployment and upgrade sequence on a local network.

## Snapshot Branches and Deployment Order

The first eight digits of each branch name are the date of its base commit (`YYYYMMDD`). Each snapshot branch has a unique date. Tests process the snapshots in ascending date order.

| Game version | Snapshot branch and build outputs | Base commit | Build source | Game implementation contract on Arbitrum One |
| --- | --- | --- | --- | --- |
| V1 | [20260505-v1-snapshot](../codebase-snapshots/20260505-v1-snapshot/) | `3f166f4fab71` | `7e38599d` | `0x7739148013777c485AD9f3d971e1005Eca686661` |
| V2 | [20260625-CosmicSignatureGameV2-snapshot](../codebase-snapshots/20260625-CosmicSignatureGameV2-snapshot/) | `3f52eaaf2258` | `b40bd26a` | `0x50eB3d05d2C463949DE9238D419385594f7AdB97` |
| V3 | [20261125-CosmicSignatureGameV3-snapshot](../codebase-snapshots/20261125-CosmicSignatureGameV3-snapshot/) | `d9f8b82c` | `ff09719a` | `0xc1b97E1b0baC86248653B18706dbC5c8898c5c06` |

The tentative name for the next snapshot is `<date>-CosmicSignatureGameV4-PrizesWalletV2-snapshot`. Use the same name ending in `-deployment` for the corresponding deployment branch.

Tests deploy the V1 game implementation and original prizes wallet from the V1 snapshot, including during Solidity coverage. OpenZeppelin deploys the game proxy. For each other production contract deployed alongside V1, the fixture independently chooses between its V1 artifact and the current Git checkout. Coverage always uses the current build for those contracts.

Tests deploy `RandomWalkNFT` and test-only contracts from the current Git checkout. The original Random Walk NFT contract was deployed years before V1 with older versions of Solidity and OpenZeppelin. The local contract has the same ABI.

Each subsequent snapshot name identifies the new contracts at that milestone. Tests upgrade the same game proxy to snapshot V2, snapshot V3, and then current V4. They deploy `PrizesWalletV2` before upgrading to V4 and pass its address to `reinitialize` in the upgrade transaction. Earlier prizes remain in the original wallet.

Multi-round tests vary the state carried into each upgrade. Before upgrading, they independently choose 1-4 rounds on V1 and V3, and 0-4 on other versions. V4 needs the first bid's raffle weight from a completed V3 round (Comment-202503084). The final version normally plays four rounds. The mock VNext supports only the upgrade and plays none. See Comment-202612204.

Tests select artifacts by **codebase snapshot index**. In `src/CodebaseSnapshotTestingHelpers.js`, indices `0`, `1`, and `2` select the V1, V2, and V3 snapshot artifacts. The next index (currently `3`) selects the build from the current Git checkout. Append new snapshots in deployment order so each release keeps its index. A release that deploys only a wallet also gets its own index.

`withCodebaseSnapshotArtifacts` selects the matching Hardhat build configuration for the duration of an action. Each Mocha worker creates an artifact manager and a private copy of `validations.json` on first use and caches them by snapshot index. The normal OpenZeppelin deployment and upgrade calls use those validations and the proxy's recorded implementation layout. Solidity coverage can instrument the current build only.

## Selecting the Snapshot Branch Commits

We downloaded the verified V1, V2, and V3 game implementation contract sources from ArbiScan. The `@arbitrum` and `@openzeppelin` sources were identical across all three downloads and have remained unchanged in the project since before V1 deployment.

For V1 and V2, we compared every downloaded file under `contracts/production/`, including subfolders, with the Git blob at the same path in each commit. All 48 files for each version had to match byte for byte. Several commits matched. For each of these two snapshot branches we chose the newest match on the first-parent history of `main`. The V3 snapshot branch was created from the development branch `20261109_v4`.

Use the base commits above to reproduce the deployed V1 and V2 bytecode. We matched the sources. An on-chain bytecode comparison still requires the deployment compiler and settings. The snapshot branch tips also include renames for use in tests.

After selecting the base commits, we moved `RandomWalkNFT` and its interface to `contracts/external/` on the V1 and V2 snapshot branches and the V4 development branch. We compiled each branch before and after the move with production Solc settings. The ABIs matched, and only compiler metadata differed in the creation and runtime bytecode.

On the V1 and V2 snapshot branches we aligned source and test names with the V4 development branch. Examples include `BiddingBase` becoming `BiddingCommon` and the V2 square-root reward constant becoming `DEFAULT_BID_CST_REWARD_AMOUNT_RADICAND_MULTIPLIER`. The CST bid argument is now named `cstPriceMaxLimit_` in the snapshot ABIs. Its type and position are unchanged.

We also aligned public names on those two branches to simplify cross-version tests. These renames change selectors and executable bytecode. The V2 game and the OpenBid prototypes use `reinitialize()`. The V1 and V2 snapshots use `getDurationUntilMainPrize()` for the signed result and `getDurationUntilMainPrizeClamped()` for the old unsigned result. V1's fixed reward is called `bidCstRewardAmount`, with matching setter and event names.

In the V1 and V2 snapshots, `roundStats(roundNum)` returns just the bid count. Read each address with `getBidderAddressAt`. The struct keeps the name `BidderAddresses` used by V3's OpenZeppelin storage annotation. V1 keeps `cstDutchAuctionDurationDivisor` because the stored value is a divisor. V2 stores a duration in seconds in that slot.

On `20260505-v1-snapshot` we reduced the trailing `__gap_persistent` from the deployed `2^255` slots to `2^30`. A rename preserves the storage layout. Resizing the gap means the V1 snapshot has a different layout from deployed V1. With the deployed gap size, OpenZeppelin's upgrade validator overflowed and crashed while checking the V1-to-V2 upgrade. The smaller gap lets tests use the default storage checks.

## Storage Rename Annotations

All three snapshots use `OpeningPrice`, `EndingPrice` and `OpeningTimeStamp` in Dutch auction names. Deployed V1-V3 used `BeginningBidPrice`, `EndingBidPrice` and `BeginningTimeStamp`. The snapshots and V4 keep the original storage names in `@custom:oz-renamed-from` so OpenZeppelin can validate both upgrade paths.

V3's `roundStats` carries `@custom:oz-renamed-from bidderAddresses` so the deployed V2 layout can upgrade to it. OpenZeppelin Upgrades Core 1.44.2 also compares rename annotations when two layouts already use the same field name. On the V1 and V2 snapshot branches, the V1 storage declaration therefore carries the same annotation, as does the V2 storage declaration on the V2 snapshot branch.

The V3 snapshot carries the retype annotation for the old per-bid address mapping. V4 drops the annotations for the unchanged round statistics and bid reward multiplier. Its rename annotations identify the retired slots previously named `lastBidderAddress`, `enduranceChampionStartTimeStamp`, `ethDutchAuctionBeginningBidPrice`, `cstDutchAuctionDuration` and `cstDutchAuctionDurationChangeDivisor`. The retired ETH price slot keeps the snapshot name `ethDutchAuctionOpeningPrice` as a private variable. V4 reuses the `prevEnduranceChampionDuration` slot for `chronoStartTimeStamp`. Upgrades happen between rounds, so the first Endurance Champion assignment supplies the new value.

V2 renames `cstDutchAuctionDurationDivisor` to `cstDutchAuctionDuration` and `bidCstRewardAmount` to `bidCstRewardAmountMultiplier`. Both changes need annotations on V2. Tests deploy the V1 snapshot with `bidCstRewardAmount` already in place, so its former `cstRewardAmountForBidding` annotation was removed.

## Snapshot Branch Maintenance

The V3 snapshot and V4 runners use the same project-relative paths for [upgrade rehearsals](../tasks/docs/Cosmic-Signature-Contracts-Deployment-Overview.md#rehearse-the-upgrade). Use the build sources listed above to reproduce the saved outputs.

The V1 and V2 snapshot branches and the V4 development branch added `npm run hardhat-clean` for all four build configurations. All three snapshot branches also provide `npm run hardhat-test-quick` and `npm run hardhat-test-full`. Quick mode sets `SKIP_LONG_TESTS=true` in V1 and `LONG_TEST_MODE_CODE=1` in V2 and V3. The npm commands run in batch mode (`-b`), stopping on the first failure and returning a nonzero exit code without a prompt.

All three snapshot branches mark their npm package private and exclude the project's `cache/` and `artifacts/` folders from VS Code searches. On the development branch, the README and V3 comparison clarify that the same team had already deployed `RandomWalkNFT`. The functional requirements also received heading capitalization edits.

## Building the Snapshot Artifacts

<!-- todo-1 On migration to the monorepo, explain how to copy outputs from a standalone snapshot Git checkout and where to run npm ci for each checkout. -->

The development branch stores the outputs from each snapshot branch in `codebase-snapshots/<snapshot-branch>/`. Each folder contains the complete `artifacts/<configuration>/` trees, including compiler build info, and only `cache/<configuration>/validations.json` from each cache. The four configurations are `production`, `debug-false-false`, `debug-true-false`, and `debug-true-true`.

If you have just created a new snapshot branch out of the development one, meaning that both contain the same files, some of these steps are OK to skip.

1. Run `npm run hardhat-clean` on the development branch. Switch to the snapshot branch and run `npm ci` followed by `npm run hardhat-test-quick`.
2. Once all four builds pass, switch back to development. Git leaves the ignored outputs in place. Copy the artifacts and validation files from the snapshot branch's project root folder into `codebase-snapshots/<snapshot-branch>/` on the development branch before cleaning.
3. Switch to the snapshot branch and run `npm run hardhat-clean`. Return to development, run `npm ci`, append the branch name to `snapshotBranchNames` in `src/CodebaseSnapshotTestingHelpers.js`, and commit it with the copied outputs.

## Snapshot Artifact Prototype

The `prototype-archived-artifacts-upgrades` branch demonstrates the approach in `test/tests-src/CosmicSignatureGame-All-Versions-ArchivedArtifacts.js`. For this experiment, the same snapshot of `main` supplied both V1 and V2. V3 came from the active development branch.

We compiled all four configurations and copied their outputs into `archive/v2/` on the prototype branch. For each of `production`, `debug-false-false`, `debug-true-false`, and `debug-true-true`, we kept the following files under `archive/v2/`.

- `artifacts/<configuration>/` in full, including contract artifacts, debug files, and compiler build info.
- `cache/<configuration>/validations.json`, which contains OpenZeppelin's upgrade validation data for that build.

See [Compiling Cosmic Signature Contracts](../contracts-compiling/docs/contracts-compiling.md) for the build flags and folder naming (Comment-202503272).

The prototype test exercised one proxy through three versions.

1. Its fixture installed the `FakeArbSys` and `FakeArbGasInfo` bytecode from the snapshot at the local Arbitrum precompile addresses, deployed the V1 suite with `deployContractsAdvanced`, and froze the fixture result. It checked that `getTotalNumBids(0)` returned zero, then completed round zero with one bid.
2. It upgraded the proxy to the snapshot's V2 implementation with `initializeV2`. The proxy address stayed the same, the implementation changed, and `getTotalNumBids` reported one bid in round zero and zero in round one.
3. It upgraded the same proxy to current-build V3 with `reinitialize`. It verified the new implementation, round number, historical bid count, and bidder address. It checked that V3's ABI omitted `getTotalNumBids`, then called the getter through the V2 ABI and observed the on-chain revert.

The test helper selected the snapshot build configuration matching the active Hardhat artifacts path. It temporarily switched the Hardhat runtime environment's artifact manager and its artifact and cache paths, awaited the entire deployment or upgrade, and restored them in `finally`. Calls sharing that environment must run sequentially.

On first use, the helper created one Hardhat `Artifacts` instance and copied the selected `validations.json` to a private temporary cache. OpenZeppelin could lock or update that copy. The suite reused both resources and removed the temporary cache in its `after` hook. The regular UUPS `deployProxy` and `upgradeProxy` calls performed validation throughout. For the final upgrade, OpenZeppelin compared the V2 snapshot's storage layout recorded in its network manifest with the current V3 layout.
