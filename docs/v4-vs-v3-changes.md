# V4 Changes From V3

## Game

- Upgrade the existing proxy from `CosmicSignatureGameV3` to `CosmicSignatureGameV4` and call `reinitialize()` in the same transaction. It emits `Initialized(4)` and preserves the V3 configuration, auction state, and round history.
- V4 removes the obsolete `cstDutchAuctionDuration` and `cstDutchAuctionDurationChangeDivisor` getters, their setters and their change events. Their storage slots remain reserved. Use `getCstDutchAuctionDurations()` for the live auction duration. The unused `NotImplemented()` error also leaves the game ABI.
- If a bid arrives after `mainPrizeTime`, the full increment starts at the bid's timestamp, like in V1. The bidder cannot claim the main prize in the same transaction. See Comment-202606175.
- V4 flattens the inheritance hierarchy. Earlier implementations are available in the [codebase snapshots](codebase-snapshots.md).

## Prizes Wallet

- Deploy `PrizesWalletV2` with the game proxy address. Set it as the game's prizes wallet while the round is inactive. Use the original wallet to claim prizes and donations held there. Donors must approve the new wallet for future token and NFT donations.
- Both wallets support the same production functions and events through `IPrizesWallet`. Several withdrawal and claim errors drop their string argument. Failed ETH withdrawals now propagate the recipient's revert data.
- In assert-enabled builds, the owner can call `setBypassSomeAsserts(true)` for the new wallet's first round, then restore the round-sequence checks after its first main prize claim.
