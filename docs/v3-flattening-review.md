# V3 Solidity Flattening Review

Flattening is complete. This temporary review records the approved changes and their annotation history. Baseline file names and line numbers refer to `365a0849`. Paths start in the project root folder containing `hardhat.config.js`.

## Verification

- All four build configurations compiled. OpenZeppelin accepted the snapshot V3 to flattened V3, snapshot V3 to VNext, and flattened V3 to VNext storage layouts with the normal UUPS and storage checks.
- All 60 persistent fields match in slot, offset and type. The two transient fields retain slots 0 and 1. Slots 277 and 307 retain their values under their private retired names. The production V3 runtime is 20,797 bytes, down from 20,970 in the snapshot.
- The compiled V3 ABI drops two duration getters, their two setters, their two events, and `NotImplemented()`. The concrete V3 constructor now has an explicit zero-argument entry in the ABI. The other entries match the snapshot, including parameter names and indexed event fields.
- The six signatures in `contracts/tests/interfaces/IBiddingV1.sol` match the original V1 bidding ABI. The predecessor test submits the same atomic upgrade call from V1, V2 and V3. The first two attempts must leave the old implementation installed, and the third must install VNext. The full upgrade-chain test also checks saved state and repeated initialization.
- Of the 401 baseline numbered definitions, 303 remain. The 98 removals include the 86 tag conversions listed below and the user's earlier conversion of 202609074. The new definition 202612176 brings the current total to 304. The two historical links to 202606084 marked for later review remain in the commented OpenBid test region and upgrade manual.

## Contract Changes

The tables below retain the implementation instructions alongside the original source locations for review.

| Final module | What to carry forward |
| --- | --- |
| `ICosmicSignatureGameStorage`, `CosmicSignatureGameStorage` | Keep the current structs, their member order, the active getters, and the deployed V3 storage layout. Use the unversioned declarations and documentation for common fields, the V2 names and OpenZeppelin annotations for repurposed slots, the V2 appended slot, then the six V3 fields and the V3 gaps. Keep the ownable reserved storage ahead of game storage. |
| `ISystemEvents`, `ISystemManagement`, `SystemManagement` | Merge the events and management ABI that V3 inherits. Keep V3 setter guards and event emissions. Remove the two obsolete CST-duration getters and setters. Delete their parameter-change events with the setters. Keep `getCstDutchAuctionDurations()`, which computes the live values. |
| `IBiddingCommon`, `BiddingCommon` | Keep round-state checks and setters. The active non-first-round check remains an assert-enabled check. Preserve the V1 round-zero guard as a dormant example. |
| `IMainPrizeCommon`, `MainPrizeCommon` | Keep the signed time getters and the deadline extension used by V3. Preserve the applicable unchecked and SMTChecker variants. |
| `IEthDonations`, `EthDonations` | Use the shared ETH donation entry points, record keeping and events. Delete the three empty NFT-donation shells. NFT donations made with a bid still go through the bidding wrappers to `PrizesWallet`. |
| `IBidStatistics`, `BidStatistics` | Combine the common queries, champion tracking and V3 round-statistics writes. Keep the final Chrono-Warrior update result and the V2 debug assertions in the same V3 statistics hook. Remove the three commented Solidity getters and their obsolete regions, signatures and NatSpec. Keep `getBidInfoAt`, `tryGetCurrentChampions`, and the generated storage getters. |
| `IBidding`, `Bidding` | Use V3 signatures, bidding events, ordering, paid prices, price anchors, reward recipients, cumulative raffle weights and same-block behavior. Fold the V2 wrappers and both CST reward helpers into the module. The V3 callers and reward helpers already use the new signatures. Keep the reward mint before `_bidCommon` updates `lastBidderAddress`. Replace the three `super.getNextEthBidPriceAdvanced` calls with the private helper `_getNextEthBidPriceBaseAdvanced`. The public quote and the amount charged include the premium once. The CST bid raffle weight uses the base ETH quote. Keep the V1 round-zero price fallback as dormant source. |
| `ISecondaryPrizes`, `SecondaryPrizes` | Keep the three shared prize amount getters. |
| `IMainPrize`, `MainPrize` | Combine the claim entry point, champion finalization and V3 prize distribution, including weighted bid raffles and multiple winner NFTs. Keep the V3 `MainPrizeClaimed` event and remove forwarding overrides that only resolve the old diamonds. |
| `IInitializable`, `IReinitializable` | Move `initialize(address ownerAddress_)` and its NatSpec to standalone `IInitializable.sol` for a future fresh deployment. Move the declaration of `reinitialize()` and its declaration-level NatSpec to standalone `IReinitializable.sol`. Keep the explanations of authorization and predecessor assumptions (202606128 and 202607079) beside the V3 implementation and 202610175 in its body. |
| `ICosmicSignatureGame`, `CosmicSignatureGameV3` | Merge the two game interfaces into `ICosmicSignatureGame`, whose sole method remains the commented payable `fallback`. Keep the implementation constructor that disables initializers, the V3 reinitializer and predecessor checks in their existing build modes, and owner/inactive-round upgrade authorization. Move the private V3 version number to `CosmicSignatureConstants` as `uint256 internal constant COSMIC_SIGNATURE_GAME_VERSION_NUMBER = 3`. Use it in V3 and the VNext mock and remove the empty Data region. Retire the old V1 initializer body. |

Use the V1 module structure for the remaining dependencies. Bidding shares the round checks, deadline helpers and bid statistics. Main prize also uses the secondary prize getters. The concrete game composes these modules and UUPS once, without a parallel tree for each game version.

Merge the fallback NatSpec once. Its "See also" lists `IBidding.receive` and `IEthDonations.donateEth`. Keep the reciprocal references to `ICosmicSignatureGame.fallback` in both methods and retain the donation method's `donateEthWithInfo` link. Consolidate the duplicate commented fallback bodies in the game as well. V3's ABI continues to expose `receive` and `reinitialize()`, with no active fallback or `initialize(address)` selector.

The table gives the resulting names. Remove the superseded versioned, numbered-interface and base files once their retained content is in place. Keep shared support contracts and independently deployed contracts. Remove `contracts/upgrade-prototype/` in full. Keep the snapshot artifacts, which supply the actual old games for tests.

## Storage, Constants And Round Zero

- Preserve the two unused `uint256` words at slots 277 and 307 as `private _retiredCstDutchAuctionDuration` and `private _retiredCstDutchAuctionDurationChangeDivisor`. Remove their getter and setter APIs and old prose. Each needs one machine-readable annotation naming the **immediately previous V3 label**: `@custom:oz-renamed-from cstDutchAuctionDuration` or `@custom:oz-renamed-from cstDutchAuctionDurationChangeDivisor`. Replace the older V1 rename annotation on slot 277. OpenZeppelin upgrades-core 1.44.2 treats these scalars as ordinary fields. Its storage comparator rejected both plain renames on each of the four V3 snapshot layouts and accepted both annotated renames.
- The other game fields remain in use or already reserve space. Retire the V1/V2 duration, duration divisor, duration adjustment, fixed reward, radicand, 200 CST opening default, superseded five ETH percentages and one-day claim timeout from Solidity. Delete `CstDutchAuctionDurationDivisorChanged`, `BidCstRewardAmountChanged`, `CstDutchAuctionDurationChanged` and `CstDutchAuctionDurationChangeDivisorChanged` with their old setters. Keep the live multiplier events and all three global events in `CosmicSignatureEvents`, which still have emitters. Preserve the old JavaScript names and values for snapshot tests. All seven version-suffixed Solidity defaults have an unversioned counterpart in JavaScript. Keep their names aligned across the languages.
- For a hypothetical fresh deployment, use `DEFAULT_CST_DUTCH_AUCTION_OPENING_PRICE_MIN_LIMIT_V3` (1 CST) for both the first CST Dutch auction's opening price and the configured minimum. Remove `DEFAULT_CST_DUTCH_AUCTION_OPENING_PRICE_MIN_LIMIT` from Solidity. Existing proxy storage retains that opening price across upgrades.
- Keep the constants and helpers needed for a possible future fresh deployment, including activation, bidding, clock and prize defaults. In default-value comments, qualify the field name with its owning contract. Preserve `FIRST_ROUND_INITIAL_ETH_BID_PRICE` and the 0.0001 ETH round-zero fallback.
- A future implementation of `IInitializable` must initialize the proxy's parent contracts (including `__Ownable_init(ownerAddress_)`), set `chronoWarriorDuration` to `uint256(int256(-1))`, and seed the activation time and microsecond prize clock. Use the V3 prize and pricing defaults and `DEFAULT_TIMEOUT_DURATION_TO_CLAIM_MAIN_PRIZE_V2` (two days). Contract addresses are wired separately by the deployment helper. In the new interface's NatSpec, point to `CosmicSignatureGame.initialize` on `20260505-v1-snapshot` for the original common setup. The V3 upgrade assumes those common fields already exist.
- On a fresh proxy the ETH Dutch auction opening price is zero. Preserve the V1 branch that returns the fixed round-zero price before applying any Dutch decline. The first ETH bid then sets the anchor used for the next round. A future initializer must also record the version expected by the following upgrade.
- In current-game commentary, describe V3 directly. Remove the old duration-versus-rate explanation (202608317), obsolete comparisons and redundant "In V3+" qualifiers, the OpenBid storage-array example and "See also" links to removed symbols. Preserve facts about historical data that V3 can still read and keep version distinctions in tests that exercise a snapshot.

## Unused Symbols And Visibility

The table records the visibility and removal decisions implemented in the flattened contracts. Snapshot JavaScript constants, deployed ABIs, and live tests of old games retain their historical names.

| After the old sources are removed | Disposition |
| --- | --- |
| Defaults used only by V1/V2 initialization or pricing | Legacy duration, fixed-reward, radicand, opening-price and old distribution values are marked in `CosmicSignatureConstants`. Preserve the still-applicable fresh-deployment defaults and their dependencies, including the two-day timeout, even though the flattened game has no initializer using them. |
| No live emitter or caller | Keep the `FirstRound` error for the dormant fresh-deployment guard. Comment out `NotImplemented` when its reverting setters are removed. Retain the `_onlyRoundIsActive` modifier and the time-unit conversions for completeness. Keep `_checkRoundIsActive` internal for its direct callers in Bidding. |
| Superseded private and internal implementations | The old duration and remaining-time formulas, old bid and distribution bodies, V2's private version number, and abstract hooks/forwarders disappear with their original contracts. Keep shared algorithms, including the base ETH quote and the V3 duration calculation. Reserved storage is deliberate. |
| Helpers used only within one flattened module | Make the bid handlers, both CST reward helpers, `_bidCommon`, and `_getCstDutchAuctionElapsedDuration` private in Bidding. The concrete `_bidWithEth` will be non-virtual, as in V1. Make `_distributePrizes` private in MainPrize and the predecessor check private in the game. In BiddingCommon, the non-first-round, inactive-round and before-first-bid check helpers can be private. |
| Surviving virtual implementations | The advanced ETH price, CST price and reward getters still implement their interface. Drop `virtual` once there is no more derived override. Do the same for `_updateRoundStatsOnMainPrizeClaim`; it stays internal because MainPrize calls it. Keep genuine cross-module calls and OpenZeppelin override signatures, including `_authorizeUpgrade`. |
| Public methods | After flattening, change each surviving `public` method with no internal callers to `external`. Check inherited calls and assert/SMTChecker builds. For example, the bidding wrappers still call the advanced price getters directly. |
| Shared helpers | Make both Arbitrum precompile address constants private and prefix their names with an underscore. Make `AddressValidator._checkProvidedAddressIsNonZero` private. Derived contracts use its modifier. |

The three Solidity getter snippets being removed are `getTotalNumBids`, `getBidderTotalSpentAmounts` and `tryGetCurrentEnduranceChampion`. Keep historical JavaScript calls that query snapshot V1/V2 or verify that a removed ABI selector reverts after upgrading.

## Test Contracts And Deferred Consumers

- Five Solidity test helpers import old concrete game types: `BidderContract`, `MaliciousActorBase`, `MaliciousBidder`, `MaliciousPrizeWinner`, and `MaliciousToken`. Use a small test-only V1 interface for the six old ETH/CST bid selectors (plain bid, bid with token, and bid with NFT in each currency). Use the V3 type for common operations and the V2/V3 bidding signatures. Preserve the helper constructors' address ABI and runtime version selection. This avoids a second V2 mock or a deployable imitation of either old game. The existing `SelfDestructibleCosmicSignatureGame.sol` is a historical comment with no contract declaration.
- Added `contracts/tests/MockCosmicSignatureGameVNext.sol`. Use the flattened game storage and the same ordered upgradeability bases directly. Have the mock implement `IReinitializable.reinitialize()` for its upgrade from V3, with its own upgrade authorization. No production subclassing hook is needed. Check that the initialized version equals the shared game version (3) **before** entering `reinitializer(uint64(COSMIC_SIGNATURE_GAME_VERSION_NUMBER + 1))`, even with asserts off. Lock the implementation in its constructor and preserve the owner and inactive-round checks on outgoing upgrades. The atomic upgrade-and-reinitialize call must reject V1, V2, fresh proxies and repeated initialization. An empty-data UUPS upgrade is authorized by the outgoing implementation and does not execute the incoming initializer; the mock cannot prevent that path on its own.
- In `CosmicSignatureGame-All-Versions-Upgrade.js`, comment out the V3-to-OpenBid region for the user to review, including its existing comments. Add a separate active region in the same test that upgrades the V3 proxy to VNext with the usual OpenZeppelin storage checks and verifies saved game state. Adapt the other OpenBid cases in that file to cover upgrade authorization, a wrong predecessor and repeated initialization. The OpenBid price multiplier and storage-check bypass belong to the historical example.
- Defer the broader test, deployment-task, coverage and manual cleanup. This includes the OpenBid note in `docs/codebase-snapshots.md`. Preserve historical snapshot descriptions and the explicit review todos on the old upgrade-test and manual links.
- The existing storage-layout test selects snapshot V3. The comparisons under Verification use the newly compiled contracts.

## Existing User Edits

- The user assigned `100 ether` directly to Solidity's `DAO_DEFAULT_PROPOSAL_THRESHOLD`. JavaScript already aliases the same value through `DEFAULT_BID_CST_REWARD_AMOUNT`. The explanatory AI todo has been removed.
- Before this plan, the user removed the `IAddressValidator` base/import from `IPrizesWallet` and added a redeployment todo to `ICosmicSignatureDao`. Both edits stand independently.
- During planning, the user updated `docs/numbered-annotations.md` in `a1b89bbf` and `365a0849`. The rules now cover deletion of individual passages as well as files and require considering swaps before consequential deletions.
- Both reward helpers and their V3 callers dropped `bidCstRewardRecipientAddress_`. A positive reward still goes to the previous bidder. A CST bid still burns before minting. With a zero reward, it performs only the burn. The change preserves the order of checks on an attempted first CST bid. The deleted V2 callers used the current bidder. The V2 snapshot retains its original reward behavior.
- The user added a period after `@param bidCstRewardAmount` on the `BidPlaced` event. This fixes the NatSpec compile error and keeps 202607273 on its own line, as in the other bidding interfaces.
- The user clarified the existing timing-review todo in `ContractTestingHelpers.js`. Its review stays separate from flattening.
- The user restored version numbers on the storage regions to identify the release that appended each group of fields. The new annotation 202612176 links the bid and round fields that remain zero for pre-V3 rounds.
- The user restored the constructor annotation 202503121 on V3 and referenced it from VNext. The mock now also applies the round-zero assertion before checking the initialized version. With asserts enabled, an uninitialized proxy or locked implementation therefore panics at round zero. After round zero, the mock rejects the wrong initialized version with `InvalidInitialization` in every build.

## Numbered Annotation Review

The inventory uses baseline file names and line numbers. Numeric IDs are written without tag prefixes so this temporary document does not become a reference. It covers the editable project sources, including consumers outside Solidity. Generated historical build outputs belong to their snapshots. The example tags in the annotation manual are syntax examples.

### Current Tests And Snapshot References

Current tests can exercise a snapshot whose Solidity definition no longer exists in the development branch. Keep the behavior check. Move a still-applicable definition to a living test, give a local explanation, or explicitly identify the snapshot branch and source for historical guidance. References wholly within a snapshot resolve in its own Git checkout.

- The current system-management tests still check that two setters revert on snapshot V3 (202608014). During flattening, move the explanation to the first of these tests and describe the snapshot's behavior there. The V2 snapshot audit also cites the duration-slot history (202606057). The V3 snapshot's upgrade notes cite 202608317 and 202608014. Each snapshot contains its own definitions.
- The user removed the V1 simulator's `applies` and the two timeout-field references to 202606175 (`CosmicSignatureGameStorage.sol:407` and `CosmicSignatureGameStorageV2Base.sol:259`). Leave the V1 simulator concise. During flattening, shorten the numbered explanation to the bid-and-claim consequence specified in its priority-1 todo. Describe the current deadline in the functional requirements without that citation. The white paper has a separate review todo.
- Other snapshot-local Solidity-to-manual or test links affected by the proposed retirements or conversions include 202412188, 202606084, 202606101 and 202607169. The user marked two OpenBid links to 202606084 in the upgrade test and manual for their own later review.
- During flattening, remove obsolete comparisons from the reward, ETH deadline and raffle-weight comments. The V3 CST mint-spec list (202606011) now gives ascending array indices and explains that the token mints in reverse order. V1 and V2 put the main prize beneficiary at index zero. The fuzz model at `GameModel.js:835` references the list and explains why its count excludes the marketing wallet. The functional requirements' reference to 202608312 still describes live behavior. Leave the already-deleted self-destruct prototype's historical stub out of this limited step.
- Keep the definition of 202412188 with the production upgrade guard and add an `applies` reference at the VNext mock's equivalent guard.
- Shorten 202607301 at `DEFAULT_CST_BID_PRICE_DECLINE_MULTIPLIER_CHANGE_DIVISOR` to “This should be reasonably small -- to discourage a lot of bids of the same type in a row.” Change the reference at `cstBidPriceDeclineMultiplierChangeDivisor` from `relates and/or applies` to `applies`. Recheck similar references when their definitions change scope.

### Completed Swaps

Each old site now refers to its new definition. The old V1 and V2 references to 202606011 specify their different array order. Keep the former defining site's reference to the storage-rename todo (202607169) when slot 277 becomes a private retired field, and add an `applies` beside the new rename annotation at slot 307.

| ID | Original definition | New definition (baseline destination line) |
| --- | --- | --- |
| 202409177 | `Bidding.sol:589` | `BiddingV2Base.sol:378` |
| 202411077 | `MainPrize.sol:319` | `MainPrizeV3.sol:161` |
| 202412045 | `Bidding.sol:311` | `BiddingV3.sol:49` |
| 202412251 | `Bidding.sol:556` | `BiddingV3.sol:194` |
| 202501025 | `CosmicSignatureGameStorage.sol:236` | `CosmicSignatureGameStorage.sol:182` |
| 202501045 | `Bidding.sol:570` | `BiddingV3.sol:201` |
| 202501061 | `Bidding.sol:365` | `BiddingV3.sol:150` |
| 202501161 | `MainPrize.sol:191` | `MainPrizeV3.sol:51` |
| 202501183 | `MainPrize.sol:349` | `MainPrizeV3.sol:182` |
| 202502091 | `Bidding.sol:336` | `BiddingV3.sol:115` |
| 202504212 | `Bidding.sol:610` | `BiddingV3.sol:276` |
| 202505096 | `Bidding.sol:385` | `BiddingV3.sol:170` |
| 202506219 | `Bidding.sol:393` | `BiddingV3.sol:172` |
| 202511094 | `MainPrize.sol:389` | `MainPrizeV3.sol:208` |
| 202511102 | `MainPrize.sol:306` | `MainPrizeV3.sol:150` |
| 202511104 | `MainPrize.sol:379` | `MainPrizeV3.sol:204` |
| 202605242 | `MainPrizeCommon.sol:51` | `MainPrizeCommonV2.sol:49` |
| 202605286 | `Bidding.sol:276` | `BiddingV3.sol:71` |
| 202605288 | `Bidding.sol:280` | `BiddingV3.sol:73` |
| 202605311 | `MainPrize.sol:178` | `MainPrizeV3.sol:42` |
| 202605312 | `MainPrize.sol:183` | `MainPrizeV3.sol:45` |
| 202605313 | `MainPrize.sol:227` | `MainPrizeV3.sol:85` |
| 202605314 | `MainPrize.sol:290` | `MainPrizeV3.sol:136` |
| 202605315 | `MainPrize.sol:327` | `MainPrizeV3.sol:163` |
| 202605317 | `MainPrize.sol:363` | `MainPrizeV3.sol:191` |
| 202605319 | `MainPrize.sol:386` | `MainPrizeV3.sol:207` |
| 202606011 | `MainPrize.sol:396` | `MainPrizeV3.sol:211` |
| 202606128 | `CosmicSignatureGameV2.sol:34` | `CosmicSignatureGameV3.sol:41` |
| 202606175 | `MainPrizeCommon.sol:61` | `MainPrizeCommonV2.sol:55` |
| 202607014 | `Bidding.sol:289` | `BiddingV3.sol:78` |
| 202607079 | `CosmicSignatureGameV2.sol:38` | `CosmicSignatureGameV3.sol:42` |
| 202607167 | `BiddingV2.sol:289` | `BiddingV3.sol:509` |
| 202607169 | `CosmicSignatureGameStorageV2Base.sol:154` | `CosmicSignatureGameStorage.sol:69` |
| 202607273 | `CosmicSignatureGameStorage.sol:301` | `IBidding2V3.sol:18` |
| 202608052 | `Bidding.sol:651` | `BiddingV3.sol:314` |
| 202608312 | `CosmicSignatureGameStorageV2Base.sol:138` | `CosmicSignatureGameStorageV3Base.sol:28` |
| 202608315 | `CosmicSignatureGameStorageV2Base.sol:147` | `CosmicSignatureGameStorageV3Base.sol:35` |
| 202610173 | `Bidding.sol:592` | `BiddingV2Base.sol:379` |
| 202610175 | `CosmicSignatureGame.sol:75` | `CosmicSignatureGameV3.sol:49` |

### Completed Reward Recipient Annotation Change

The user moved the explanation from 202609074 at `BiddingV2Base.sol:359` to the mint recipient assignment at line 383 as ordinary prose. It still cites 202501044 and 202501045 to explain why the previous bidder can be zero there. Both former references to 202609074 are gone (line 383 and `BiddingV3.sol:220`). The V3 snapshot's upgrade notes at `docs/v3-vs-v2-changes.md:356` still resolve to its own definition.

### Swap Into The Snapshot Test

Moved 202608014 from `ISystemManagementV2.sol:51` to `CosmicSignatureGame-All-Versions-SystemManagement.js:105`. The two other test locations still reference it. The definition explains that snapshot V3 retained the V2 setters but always reverted.

### Definitions With No Surviving Exact Applies Reference

These definitions were removed under the approved priority-1 instructions. The two OpenBid links marked for separate review are listed below.

| ID | Old definition | Disposition of remaining links |
| --- | --- | --- |
| 202412164 | `BiddingOpenBid.sol:58` | None |
| 202606084 | `CosmicSignatureGameOpenBid.sol:68` | `contracts/production/CosmicSignatureGameV2Base.sol:70`, `contracts/production/CosmicSignatureGameV3.sol:43`. The upgrade manual at line 93 and the all-versions upgrade test at line 214 have explicit todos to revisit their links separately. |
| 202607178 | `BidStatisticsV2.sol:198` | `contracts/production/MainPrizeV2Base.sol:81` |
| 202608054 | `Bidding.sol:648` | None |
| 202606053 | `CosmicSignatureGameStorageV2Base.sol:190` | None after the planned link removals |
| 202606057 | `CosmicSignatureGameStorageV2Base.sol:151` | None after the planned link removals |
| 202606099 | `ISystemEventsV2.sol:40` | Merge the explanation of the event emitted on bids into 202608319 when retiring the duration event. |
| 202606101 | `CosmicSignatureGameStorageV2Base.sol:135` | None after the planned link removals |
| 202608317 | `CosmicSignatureGameStorageV3Base.sol:21` | None after the planned link removals |
| 202610064 | `IBidStatistics.sol:11` | Remove with the commented getters, including the reference at line 24 (requested). |
| 202503141 | `IBidStatistics.sol:29` | Delete with the old getter; remove its remaining link at line 43 in the live combined query (requested). |

### Definitions That Lost Their Last Reference

These 86 definitions lost their last reference. Locations refer to the baseline under `contracts/production/`.

#### Simple Cases (70)

These definitions contained no references to other numbered annotations. Removed their tags and retained the text, including the burn-before-mint explanation (202409177).

| Baseline source | Line = ID |
| --- | --- |
| `BidStatistics.sol` | 45 = 202605245, 82 = 202605246 |
| `Bidding.sol` | 67 = 202605285, 123 = 202508189, 276 = 202605286, 437 = 202605289, 556 = 202412251, 589 = 202409177, 724 = 202605291, 738 = 202605292 |
| `CosmicSignatureGameStorage.sol` | 29 = 202605181, 42 = 202605182, 53 = 202605183, 79 = 202605184, 108 = 202605185, 127 = 202605186, 135 = 202605187, 153 = 202605188 |
|  | 193 = 202605192, 229 = 202605194, 252 = 202605197, 265 = 202605201, 277 = 202605202, 285 = 202605203, 293 = 202605204, 315 = 202605206 |
|  | 323 = 202605207, 330 = 202605208, 337 = 202605209, 344 = 202605212, 352 = 202605213, 360 = 202605214, 401 = 202605216, 411 = 202605217 |
|  | 421 = 202605218, 431 = 202605219, 441 = 202605221, 466 = 202605222, 471 = 202605224, 477 = 202605225, 499 = 202605226 |
| `MainPrize.sol` | 42 = 202605308, 327 = 202605315, 363 = 202605317, 386 = 202605319 |
| `interfaces/IBidding.sol` | 8 = 202605251, 14 = 202605275, 25 = 202605276, 51 = 202605253, 60 = 202609158, 67 = 202605252, 77 = 202605254, 94 = 202605255 |
|  | 109 = 202605256, 116 = 202605257, 131 = 202605258, 138 = 202605259, 149 = 202605261, 155 = 202605262, 162 = 202605263, 170 = 202605264 |
|  | 185 = 202605265, 198 = 202605266, 204 = 202605268, 213 = 202605269, 251 = 202605272, 259 = 202605273 |
| `interfaces/ICosmicSignatureGame.sol` | 7 = 202606014 |
| `interfaces/IMainPrize.sol` | 8 = 202607102 |
| `interfaces/IMainPrize2.sol` | 7 = 202607104 |

#### Individually Reviewed Cases With Other Annotation References (16)

The user approved removing all 16 outer tags. Their text, outgoing references and nested definitions were retained. The last column identifies those other IDs.

| Baseline source | Line = ID | Other IDs in the text |
| --- | --- | --- |
| `BidStatistics.sol` | 149 = 202605244 | 202412135 |
| `Bidding.sol` | 46 = 202508184 | 202508094 (reference), 202508134 (nested definition) |
| `Bidding.sol` | 99 = 202508187 | 202508096 |
| `Bidding.sol` | 280 = 202605288 | 202502052 |
| `Bidding.sol` | 336 = 202502091 | 202502063 |
| `Bidding.sol` | 385 = 202505096 | 202502052 |
| `Bidding.sol` | 651 = 202608052 | 202501107 |
| `CosmicSignatureGameStorageV2Base.sol` | 147 = 202608315 | 202606059 |
| `MainPrize.sol` | 150 = 202605309 | 202411254 |
| `MainPrize.sol` | 178 = 202605311 | 202502077 |
| `MainPrize.sol` | 183 = 202605312 | 202503254 |
| `MainPrize.sol` | 227 = 202605313 | 202501183 |
| `MainPrize.sol` | 290 = 202605314 | 202501161 |
| `MainPrizeCommon.sol` | 51 = 202605242 | 202412152 |
| `interfaces/IBidding.sol` | 220 = 202605271 | 202607117, 202608312 |
| `interfaces/ICosmicSignatureGame.sol` | 12 = 202606017 | 202509241 (historical), 202612112 |

### Definitions And References Carried With Source

Each destination below receives only the declarations, logic or comments needed by the flattened game. “Remove” means the entire source goes away. The tables that follow account for individual annotations, including definitions already moved and references deleted with a file. The snapshot test swap for 202608014 is recorded above.

| Baseline file | Destination of retained content |
| --- | --- |
| `contracts/production/BidStatisticsV2.sol` | `contracts/production/BidStatistics.sol` |
| `contracts/production/BidStatisticsV3.sol` | `contracts/production/BidStatistics.sol` |
| `contracts/production/BiddingCommonV2.sol` | `contracts/production/BiddingCommon.sol` |
| `contracts/production/BiddingV2.sol` | Remove V2 bid implementations. Shared wrappers are in `BiddingV2Base.sol`. |
| `contracts/production/BiddingV2Base.sol` | `contracts/production/Bidding.sol` |
| `contracts/production/BiddingV3.sol` | `contracts/production/Bidding.sol` |
| `contracts/production/CosmicSignatureGame.sol` | `contracts/production/CosmicSignatureGameV3.sol` |
| `contracts/production/CosmicSignatureGameStorageV2.sol` | Remove the superseded V2 gaps. The flattened storage uses the V3 gap sizes. |
| `contracts/production/CosmicSignatureGameStorageV2Base.sol` | `contracts/production/CosmicSignatureGameStorage.sol` |
| `contracts/production/CosmicSignatureGameStorageV3.sol` | `contracts/production/CosmicSignatureGameStorage.sol` |
| `contracts/production/CosmicSignatureGameStorageV3Base.sol` | `contracts/production/CosmicSignatureGameStorage.sol` |
| `contracts/production/CosmicSignatureGameV2.sol` | Remove the V2 upgrade implementation. Carry forward its two-day claim timeout default for a fresh deployment. |
| `contracts/production/CosmicSignatureGameV2Base.sol` | `contracts/production/CosmicSignatureGameV3.sol` |
| `contracts/production/EthDonationsV2.sol` | `contracts/production/EthDonations.sol` |
| `contracts/production/MainPrizeCommonV2.sol` | `contracts/production/MainPrizeCommon.sol` |
| `contracts/production/MainPrizeV2.sol` | Remove V2 prize distribution. Use V3 distribution and the shared V2 base. |
| `contracts/production/MainPrizeV2Base.sol` | `contracts/production/MainPrize.sol` |
| `contracts/production/MainPrizeV3.sol` | `contracts/production/MainPrize.sol` |
| `contracts/production/NftDonations.sol` | Remove |
| `contracts/production/NftDonationsV2.sol` | Remove |
| `contracts/production/SecondaryPrizesV2.sol` | `contracts/production/SecondaryPrizes.sol` |
| `contracts/production/SystemManagementV2.sol` | `contracts/production/SystemManagement.sol` |
| `contracts/production/SystemManagementV3.sol` | `contracts/production/SystemManagement.sol` |
| `contracts/production/interfaces/IBidding1V2.sol` | `contracts/production/interfaces/IBidding.sol` |
| `contracts/production/interfaces/IBidding1V3.sol` | `contracts/production/interfaces/IBidding.sol` |
| `contracts/production/interfaces/IBidding2V2.sol` | Remove the old `BidPlaced` event and all nine annotation references. Use the event in `IBidding2V3.sol`. |
| `contracts/production/interfaces/IBidding2V3.sol` | `contracts/production/interfaces/IBidding.sol` |
| `contracts/production/interfaces/IBiddingV2.sol` | Remove the empty inheritance wrapper. |
| `contracts/production/interfaces/IBiddingV3.sol` | Remove the empty inheritance wrapper. |
| `contracts/production/interfaces/ICosmicSignatureGameStorageV3.sol` | Remove the empty inheritance wrapper. |
| `contracts/production/interfaces/ICosmicSignatureGame.sol` | Keep the interface-level documentation and commented fallback here. Move `initialize(address)` and its documentation to `contracts/production/interfaces/IInitializable.sol`. |
| `contracts/production/interfaces/ICosmicSignatureGameV2.sol` | Merge the commented fallback and its documentation into `ICosmicSignatureGame.sol`. Move `reinitialize()` and its documentation to `contracts/production/interfaces/IReinitializable.sol`. |
| `contracts/production/interfaces/IMainPrize1.sol` | `contracts/production/interfaces/IMainPrize.sol` |
| `contracts/production/interfaces/IMainPrize2.sol` | `contracts/production/interfaces/IMainPrize.sol` |
| `contracts/production/interfaces/IMainPrize2V3.sol` | `contracts/production/interfaces/IMainPrize.sol` |
| `contracts/production/interfaces/IMainPrizeV3.sol` | Remove the empty inheritance wrapper. |
| `contracts/production/interfaces/INftDonations.sol` | Remove |
| `contracts/production/interfaces/ISystemEventsV2.sol` | `contracts/production/interfaces/ISystemEvents.sol` |
| `contracts/production/interfaces/ISystemEventsV3.sol` | `contracts/production/interfaces/ISystemEvents.sol` |
| `contracts/production/interfaces/ISystemManagementV2.sol` | `contracts/production/interfaces/ISystemManagement.sol` |
| `contracts/production/interfaces/ISystemManagementV3.sol` | `contracts/production/interfaces/ISystemManagement.sol` |
| `contracts/upgrade-prototype/BiddingOpenBid.sol` | Remove |
| `contracts/upgrade-prototype/CosmicSignatureGameOpenBid.sol` | Remove |

| Baseline source | Carry definition with reused declaration or method (line = ID) |
| --- | --- |
| `contracts/production/BiddingCommonV2.sol` | 19 = 202605294 |
| `contracts/production/BiddingV2Base.sol` | 346 = 202607163 |
| `contracts/production/BiddingV3.sol` | 237 = 202609292, 333 = 202609294, 450 = 202607119, 462 = 202610216 |
| `contracts/production/CosmicSignatureGame.sol` | 49 = 202503121, 139 = 202412188 |
| `contracts/production/CosmicSignatureGameStorageV3Base.sol` | 25 = 202608181 |
| `contracts/production/interfaces/IBidding1V2.sol` | 56 = 202605279 |
| `contracts/production/interfaces/IMainPrize2.sol` | 7 = 202607104, 13 = 202411254 |
| `contracts/production/interfaces/ISystemEventsV3.sol` | 11 = 202608319 |

| Baseline source | Carry reference to destination file (line = ID) |
| --- | --- |
| `contracts/production/BiddingV2Base.sol` | 176 = 202605294, 380 = 202606074, 384 = 202607163, 390 = 202606074 |
| `contracts/production/BiddingV3.sol` | 58 = 202503162, 75 = 202606216, 92 = 202412045, 206 = 202412045, 211 = 202503162, 215 = 202412045, 274 = 202501045, 306 = 202501107, 317 = 202501307 |
|  | 321 = 202611052, 334 = 202609292, 336 = 202611053, 355 = 202501307, 371 = 202609294, 413 = 202501307, 427 = 202607119, 464 = 202605199, 474 = 202610216, 502 = 202501022 |
| `contracts/production/CosmicSignatureGame.sol` | 144 = 202606128 |
| `contracts/production/CosmicSignatureGameStorageV2Base.sol` | 188 = 202411064, 193 = 202607169 |
| `contracts/production/CosmicSignatureGameStorageV3Base.sol` | 31 = 202611053, 32 = 202411064, 33 = 202411172, 34 = 202611052, 39 = 202608181, 40 = 202411064, 41 = 202607301, 47 = 202501025, 48 = 202508288, 49 = 202411064 |
|  | 50 = 202607117, 53 = 202411064, 54 = 202607117, 57 = 202411064, 58 = 202607117, 65 = 202411064 |
| `contracts/production/MainPrizeV3.sol` | 55 = 202501161, 65 = 202501161, 69 = 202501161, 73 = 202501161, 95 = 202511097, 124 = 202511097, 152 = 202410161, 166 = 202502043, 212 = 202511094, 227 = 202511102 |
|  | 368 = 202511102, 463 = 202511097 |
| `contracts/production/interfaces/IBidding1V2.sol` | 59 = 202607273, 110 = 202605279, 134 = 202607273, 135 = 202501022, 136 = 202501107 |
| `contracts/production/interfaces/IBidding2V3.sol` | 20 = 202608181, 21 = 202608319 |
| `contracts/production/interfaces/ICosmicSignatureGame.sol` | 32 = 202606037, 34 = 202612112 |
| `contracts/production/interfaces/ICosmicSignatureGameV2.sol` | 16 = 202606128 |
| `contracts/production/interfaces/IMainPrize2.sol` | 17 = 202411285, 18 = 202501249 |

| Baseline source | Carry reference inside swapped definition (line = ID) |
| --- | --- |
| `contracts/production/CosmicSignatureGame.sol` | 78 = 202605235, 79 = 202610177 |
| `contracts/production/Bidding.sol` | 283 = 202502052, 290 = 202606216, 339 = 202502063, 387 = 202502052, 572 = 202501044, 613 = 202607016, 652 = 202501107 |
| `contracts/production/CosmicSignatureGameStorage.sol` | 305 = 202605279 |
| `contracts/production/CosmicSignatureGameStorageV2Base.sol` | 148 = 202606059 |
| `contracts/production/MainPrizeCommon.sol` | 54 = 202412152 |
| `contracts/production/CosmicSignatureGameV2.sol` | 39 = 202605294 |
| `contracts/production/MainPrize.sol` | 179 = 202502077, 184 = 202503254, 232 = 202501183, 291 = 202501161, 323 = 202501183, 324 = 202411078, 392 = 202511104 |

### References Removed With Superseded Source

The table lists 412 baseline references removed with the superseded source. This includes the redundant reference at `Bidding.sol:427` to the round-zero guard (202605294), which is still cited beside the assertion in the flattened ETH quote helper. Manual removals, swaps and consequential link changes recorded above are counted separately.

| Baseline source | Remove reference (line = ID) |
| --- | --- |
| `contracts/production/BidStatisticsV2.sol` | 44 = 202605245, 78 = 202605246, 123 = 202605244 |
| `contracts/production/Bidding.sol` | 264 = 202503162, 286 = 202606216, 427 = 202605294, 577 = 202503162, 580 = 202412045, 595 = 202606074, 608 = 202501045, 660 = 202501307 |
| `contracts/production/BiddingCommonV2.sol` | 49 = 202503108, 55 = 202503108 |
| `contracts/production/BiddingV2.sol` | 42 = 202412045, 50 = 202503162, 62 = 202605286, 64 = 202605288, 66 = 202606216, 69 = 202607014, 83 = 202412045, 106 = 202502091, 131 = 202501061, 153 = 202505096 |
|  | 155 = 202506219, 169 = 202412251, 176 = 202501045, 181 = 202412045, 186 = 202503162, 189 = 202412045, 201 = 202501045, 203 = 202504212, 235 = 202608054, 236 = 202608052 |
|  | 243 = 202501307 |
| `contracts/production/BiddingV2Base.sol` | 43 = 202508184, 45 = 202605285, 46 = 202508102, 47 = 202508105, 52 = 202508096, 59 = 202508187, 60 = 202501301, 61 = 202508103, 70 = 202508192, 77 = 202508189 |
|  | 78 = 202501301, 79 = 202508103, 82 = 202508191, 88 = 202508142, 98 = 202508135, 101 = 202508099, 104 = 202508135, 107 = 202508157, 184 = 202605289, 187 = 202501301 |
|  | 188 = 202508103, 194 = 202508191, 249 = 202508099, 399 = 202605291, 400 = 202503155, 401 = 202411169, 411 = 202605292, 414 = 202411169, 417 = 202501044, 426 = 202411169 |
| `contracts/production/CosmicSignatureGameStorage.sol` | 239 = 202508288, 240 = 202411064, 241 = 202606057, 307 = 202411064, 308 = 202606053 |
| `contracts/production/CosmicSignatureGameStorageV2.sol` | 17 = 202412142, 18 = 202412148, 23 = 202412142, 24 = 202412148 |
| `contracts/production/CosmicSignatureGameStorageV2Base.sol` | 28 = 202605181, 29 = 202503111, 38 = 202605182, 39 = 202502044, 42 = 202605183, 45 = 202411098, 46 = 202502044, 47 = 202610054, 48 = 202607169, 53 = 202411098 |
|  | 54 = 202610054, 57 = 202605184, 58 = 202511053, 59 = 202501308, 60 = 202411099, 63 = 202501308, 66 = 202501308, 71 = 202605185, 72 = 202511053, 73 = 202503074 |
|  | 74 = 202411099, 77 = 202503074, 83 = 202605186, 84 = 202503092, 87 = 202605187, 88 = 202411064, 89 = 202412312, 90 = 202503106, 91 = 202503092, 94 = 202605188 |
|  | 95 = 202411064, 96 = 202411172, 97 = 202503135, 98 = 202411236, 99 = 202503092, 102 = 202501025, 103 = 202508288, 104 = 202411064, 108 = 202503084, 109 = 202605192 |
|  | 110 = 202501063, 113 = 202501063, 114 = 202411064, 118 = 202411065, 119 = 202501022, 122 = 202411065, 123 = 202411064, 126 = 202502052, 127 = 202411064, 130 = 202605194 |
|  | 131 = 202501022, 134 = 202608317, 142 = 202608181, 144 = 202411064, 145 = 202411172, 161 = 202411066, 162 = 202611053, 163 = 202605197, 164 = 202605199, 167 = 202605201 |
|  | 168 = 202504212, 171 = 202411066, 172 = 202411064, 173 = 202504212, 176 = 202605202, 180 = 202605203, 181 = 202409143, 182 = 202411064, 183 = 202605204, 201 = 202605206 |
|  | 202 = 202411064, 205 = 202605207, 206 = 202411064, 209 = 202605208, 210 = 202411064, 213 = 202605209, 214 = 202411064, 217 = 202605212, 218 = 202411064, 221 = 202605213 |
|  | 222 = 202411064, 225 = 202605214, 226 = 202411064, 232 = 202501025, 233 = 202412152, 234 = 202508288, 235 = 202411064, 238 = 202412152, 239 = 202501022, 240 = 202606175 |
|  | 243 = 202412152, 244 = 202501025, 245 = 202411064, 246 = 202411172, 247 = 202411067, 250 = 202501025, 251 = 202411067, 252 = 202411064, 255 = 202605216, 256 = 202411064 |
|  | 257 = 202412312, 262 = 202605217, 263 = 202411064, 269 = 202605218, 270 = 202411064, 276 = 202605219, 277 = 202411064, 283 = 202605221, 284 = 202411064 |
|  | 290 = 202411064, 296 = 202411064, 299 = 202411064, 305 = 202605222, 306 = 202411064, 307 = 202605224, 310 = 202605225, 311 = 202411064, 317 = 202411064, 318 = 202411078 |
|  | 321 = 202605226, 322 = 202411064, 333 = 202608317, 334 = 202606101, 335 = 202411064, 336 = 202607301 |
| `contracts/production/CosmicSignatureGameStorageV3.sol` | 17 = 202412142, 18 = 202412148, 23 = 202412142, 24 = 202412148 |
| `contracts/production/CosmicSignatureGameStorageV3Base.sol` | 29 = 202606101, 38 = 202608317 |
| `contracts/production/CosmicSignatureGameV2.sol` | 43 = 202606084, 47 = 202610175, 58 = 202605294 |
| `contracts/production/CosmicSignatureGameV2Base.sol` | 48 = 202503121, 84 = 202412188, 85 = 202606128 |
| `contracts/production/MainPrize.sol` | 197 = 202501161, 207 = 202501161, 211 = 202501161, 215 = 202501161, 247 = 202511097, 278 = 202511097, 310 = 202410161, 333 = 202502043, 408 = 202511094, 423 = 202511102 |
|  | 550 = 202511102, 620 = 202511097 |
| `contracts/production/MainPrizeV2.sol` | 35 = 202605311, 38 = 202605312, 44 = 202501161, 48 = 202501161, 58 = 202501161, 62 = 202501161, 66 = 202501161, 78 = 202605313, 88 = 202511097, 119 = 202511097 |
|  | 131 = 202605314, 145 = 202511102, 147 = 202410161, 156 = 202411077, 158 = 202605315, 161 = 202502043, 177 = 202501183, 186 = 202605317, 199 = 202511104, 202 = 202605319 |
|  | 203 = 202511094, 206 = 202606011, 207 = 202511094, 222 = 202511102, 349 = 202511102, 419 = 202511097 |
| `contracts/production/MainPrizeV2Base.sol` | 34 = 202411169, 35 = 202411078, 36 = 202605308, 47 = 202411169, 54 = 202411169, 71 = 202411169, 77 = 202605309, 102 = 202606235, 113 = 202605307, 114 = 202501308 |
|  | 117 = 202605307, 118 = 202501308, 126 = 202501307, 131 = 202606235 |
| `contracts/production/SystemManagementV2.sol` | 64 = 202607016 |
| `contracts/production/interfaces/IBidding1V2.sol` | 7 = 202605251, 9 = 202605275, 17 = 202605253, 18 = 202503147, 20 = 202609158, 23 = 202605252, 24 = 202508102, 27 = 202605254, 28 = 202503149, 29 = 202503151 |
|  | 38 = 202605255, 39 = 202503149, 40 = 202503153, 49 = 202605256, 50 = 202503147, 51 = 202503149, 52 = 202605257, 53 = 202412036, 54 = 202503155, 66 = 202605258 |
|  | 69 = 202605259, 70 = 202503162, 72 = 202501107, 73 = 202605261, 76 = 202605262, 77 = 202503162, 80 = 202605263, 83 = 202605264, 84 = 202503168, 85 = 202503151 |
|  | 94 = 202605265, 95 = 202503168, 96 = 202503153, 105 = 202605266, 106 = 202503168, 107 = 202605268, 108 = 202503162, 109 = 202503155, 113 = 202605269, 116 = 202605271 |
|  | 117 = 202503162, 119 = 202501107, 120 = 202605272, 121 = 202501022, 124 = 202605273, 125 = 202501022 |
| `contracts/production/interfaces/IBidding1V3.sol` | 6 = 202605251 |
| `contracts/production/interfaces/IBidding2V2.sol` | 4 = 202605251, 6 = 202605276, 11 = 202503162, 14 = 202503162, 17 = 202503155, 18 = 202607273, 20 = 202606101, 21 = 202606099, 22 = 202412152 |
| `contracts/production/interfaces/IBidding2V3.sol` | 4 = 202605251, 6 = 202605276, 11 = 202503162, 14 = 202503162, 17 = 202503155, 22 = 202412152 |
| `contracts/production/interfaces/IBiddingV2.sol` | 7 = 202605251 |
| `contracts/production/interfaces/IBiddingV3.sol` | 7 = 202605251 |
| `contracts/production/interfaces/ICosmicSignatureGameV2.sol` | 6 = 202606014, 7 = 202606017 |
| `contracts/production/interfaces/IMainPrize1.sol` | 4 = 202607102 |
| `contracts/production/interfaces/IMainPrize2.sol` | 4 = 202607102 |
| `contracts/production/interfaces/IMainPrize2V3.sol` | 4 = 202607102, 6 = 202607104, 9 = 202411254 |
| `contracts/production/interfaces/IMainPrizeV3.sol` | 7 = 202607102 |
| `contracts/production/interfaces/ISystemEventsV2.sol` | 13 = 202605235 |
| `contracts/production/interfaces/ISystemEventsV3.sol` | 8 = 202605235, 12 = 202606099 |
| `contracts/production/interfaces/ISystemManagementV2.sol` | 18 = 202503106, 24 = 202411236, 52 = 202608317, 60 = 202608014, 71 = 202409143 |
| `contracts/production/libraries/CosmicSignatureConstants.sol` | 98 = 202508288, 102 = 202607301 |
| `contracts/upgrade-prototype/BiddingOpenBid.sol` | 50 = 202412148, 66 = 202412164, 96 = 202508184, 98 = 202605285, 99 = 202508102, 100 = 202508105, 105 = 202508096, 112 = 202508187, 113 = 202501301, 114 = 202508103 |
|  | 123 = 202508192, 130 = 202508189, 131 = 202501301, 132 = 202508103, 135 = 202508191, 141 = 202508142, 151 = 202508135, 154 = 202508099, 157 = 202508135, 160 = 202508157 |
|  | 185 = 202412164, 212 = 202412164, 234 = 202412164, 259 = 202503162, 274 = 202412045, 285 = 202412045, 298 = 202501061, 312 = 202412045, 321 = 202501061, 334 = 202502091 |
|  | 370 = 202505096, 373 = 202606216, 376 = 202607014, 387 = 202506219, 417 = 202605294, 427 = 202605289, 430 = 202501301, 431 = 202508103, 437 = 202508191, 493 = 202508099 |
|  | 537 = 202412251, 544 = 202501045, 546 = 202503162, 549 = 202412045, 558 = 202409177, 559 = 202610173, 560 = 202606074, 573 = 202501045, 575 = 202504212, 613 = 202501307 |
|  | 676 = 202605291, 677 = 202503155, 678 = 202411169, 688 = 202605292, 691 = 202411169, 694 = 202501044, 703 = 202411169 |
| `contracts/upgrade-prototype/CosmicSignatureGameOpenBid.sol` | 50 = 202503121, 67 = 202606128, 75 = 202606126, 82 = 202606084, 93 = 202412188, 94 = 202606128 |
| `contracts/production/interfaces/IBidStatistics.sol` | 23 = 202503162, 24 = 202610064, 43 = 202503141 |
| `docs/cosmic-signature-contracts-functional-requirements.md` | 117 = 202606175 |

The initializer citations move with its NatSpec to `IInitializable`. Identify the historical definition of 202606037 in `contracts/tests/SelfDestructibleCosmicSignatureGame.sol` on the `20261125-CosmicSignatureGameV3-snapshot` branch. The current branch defines 202612112 at the same path. The atomic-upgrade citation (202606128) follows `reinitialize()` to `IReinitializable`.
