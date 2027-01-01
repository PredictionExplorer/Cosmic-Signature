# V4 Changes From V3

## Game

- **Complete at least one round on V3 before upgrading.** V4 needs the first bid's raffle weight from the previous round (Comment-202503084).
- Upgrade the existing proxy from `CosmicSignatureGameV3` to `CosmicSignatureGameV4` and call `reinitialize(address)` with the new prizes wallet in the same transaction. V4 preserves the other V3 settings, Dutch auction state, and round history.
- In the CST Dutch auction getters, minimum price setter and change event, `OpeningPrice` replaces `BeginningBidPrice`. The opening timestamp getter is now `cstDutchAuctionOpeningTimeStamp`.
- In the ETH Dutch auction divisor getter, setter and change event, `EndingPrice` replaces `EndingBidPrice`. The halving method is now `halveEthDutchAuctionEndingPrice`. Update callers and event filters for both Dutch auctions.
- V4 removes the deployed V3 `ethDutchAuctionBeginningBidPrice` getter and reserves its storage slot. The ETH Dutch auction starts at twice `getBidInfoAt(roundNum - 1, 0).raffleCumulativeWeight`. Before the first bid, you can also get the opening price by passing the result of `getDurationUntilRoundActivation` to `getNextEthBidPriceAdvanced` at the same block. After the first bid, use its weight to calculate the next round's opening price.
- V4 removes the obsolete `cstDutchAuctionDuration` and `cstDutchAuctionDurationChangeDivisor` getters, their setters and their change events. Their storage slots remain reserved. Use `getCstDutchAuctionDurations()` for the live Dutch auction duration.
- V4 removes `NotImplemented()` and `WrongBidType()` from the game ABI. The first bid must still be an ETH bid (Comment-202501045).
- Use `getLastBidderAddress()` instead of `lastBidderAddress()`. V4 reads the last bid in the current round and returns the zero address before the first bid.
- V4 replaces the `enduranceChampionStartTimeStamp` and `prevEnduranceChampionDuration` getters with `chronoStartTimeStamp`, their sum. It's valid only when `enduranceChampionAddress` is nonzero (Comment-202501308). The [champion rules](endurance-chrono-README.md) are unchanged.
- If a bid arrives after `mainPrizeTime`, the full increment starts at the bid's timestamp, like in V1. The bidder cannot claim the main prize in the same transaction. See Comment-202606175.
- On main prize claim, V4 mints the last bidder's CST reward through the claim timestamp, even if someone else claims (Comment-202411254 and Comment-202701039). `MainPrizeClaimed` now reports `bidCstRewardAmount` immediately after `cstPrizeAmount`. The two amounts share a mint when the last bidder claims.
- V4 flattens the inheritance hierarchy. Earlier implementations are available in the [codebase snapshots](codebase-snapshots.md).

## Prizes Wallet

- [Deploy `PrizesWalletV2`](../tasks/docs/Prizes-Wallet-Contract-Upgrade-And-Re-Registration.md) with the game proxy address before upgrading. Read `prizesWallet` on `Initialized(4)` because the upgrade does not emit `PrizesWalletAddressChanged` (Comment-202610175).
- Use the original wallet to claim prizes and donations held there. Donors must approve the new wallet for future token and NFT donations.
- Both wallets support the same production functions and events through `IPrizesWallet`. Several withdrawal and claim errors drop their string argument. Failed ETH withdrawals now propagate the recipient's revert data.
- In assert-enabled builds, the owner can call `setBypassSomeAsserts(true)` for the new wallet's first round, then restore the round-sequence checks after its first main prize claim.
