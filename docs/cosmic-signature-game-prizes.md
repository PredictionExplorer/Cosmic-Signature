### Cosmic Signature Game Prizes

#### Overview

This document lists all prizes awarded by our game.

#### Prize Types

- ETH.

- A newly minted Cosmic Signature Token (CST) amount.

- A newly minted Cosmic Signature NFT (COSMIC).

- A third party ERC-20 token amount.

- A third party ERC-721 NFT.

#### Prize Groups

1. Prizes awarded when a bid is placed.

2. Prizes awarded to main prize winner and other bidders at the end of each bidding round (on main prize claim). This is done by the `MainPrize._distributePrizes` method and its later-version implementations. Prizes in this group are broken down into main ETH prize and secondary, a.k.a. special prizes.

3. Additional prizes that do not belong to the above groups.

#### Group 3 Prizes

- ETH donations made to the `CosmicSignatureGame` contract. They will be shared by all winners in the current and future bidding rounds.

- Third party ERC-20 token amount and ERC-721 NFT donations that accompany bids. They will be claimable by whoever wins the current bidding round main prize.

---

The rest of this document lists prizes from groups 1 and 2.

#### Bidder Raffle Weight in V3+

In V2-, every bid has equal weight in bidder raffles. In V3+, a bid's weight is the ETH bid price without the late-bid premium when the bid is placed (Comment-202609098):

- A plain ETH bid has the base ETH bid price as its weight.
- An ETH plus Random Walk NFT bid has the full undiscounted base ETH bid price as its weight.
- A CST bid has the concurrent base ETH bid price as its weight.
- A swallowed ETH overpayment does not increase the weight.

The late-bid premium increases payment only. It does not increase raffle weight, the next ETH price, or the CST Dutch auction opening price carried into the next round.

Each `BidInfo.raffleCumulativeWeight`, available through `getBidInfoAt`, is the sum of that bid's weight and all preceding bid weights in the round. A raffle draw selects a random weight unit and binary-searches these cumulative values. A bidder's total weight is the sum of their bids' weights.

Each raffle draw leaves all entries eligible for later draws, so the same bid or address can win more than once.

#### Variables

- `secondsSinceLastBid` -- the number of seconds since the previous bid. It can be zero. For the first bid in V2, it is measured since `roundActivationTime`. The first bid in V3+ mints no bid CST reward, so this variable value is not calculated for the first bid. On main prize claim in V4+, measured from the last bid until the claim.

- `gameEthBalance` -- the `CosmicSignatureGame` contract ETH balance at the end of the bidding round.

- `numStakedCosmicSignatureNfts` -- the total number of staked Cosmic Signature NFTs at the end of the bidding round. It can be zero.

- Any other variables not listed here are implied to be the `CosmicSignatureGame` contract publicly visible properties. For example, `mainEthPrizeAmountPercentage`.

#### Prize List

| Prize Winner | Prize Type | Prize Count | Prize Amount | Notes |
|----------------|-------------|--------------|----------------|--------|
| Main Prize Winner | Main ETH Prize | 1 | `gameEthBalance * mainEthPrizeAmountPercentage / 100` | Normally the last bidder; after the claim timeout, anyone can claim. |
|  | CST | 1 | `cstPrizeAmount` |  |
|  | Cosmic Signature NFT | 1 | V2-: 1<br>V3+: `mainPrizeNumCosmicSignatureNfts` |  |
|  |  |  |  |  |
| Last CST Bidder | CST | 0 or 1 | `cstPrizeAmount` | If nobody placed a CST bid, nobody would get this prize. |
|  | Cosmic Signature NFT | 0 or 1 | 1 | If nobody placed a CST bid, nobody would get this prize. |
|  |  |  |  |  |
| Endurance Champion | CST | 1 | `cstPrizeAmount` |  |
|  | Cosmic Signature NFT | 1 | 1 |  |
|  |  |  |  |  |
| Chrono-Warrior | ETH | 1 | `gameEthBalance * chronoWarriorEthPrizeAmountPercentage / 100` |  |
|  | CST | 1 | `cstPrizeAmount` |  |
|  | Cosmic Signature NFT | 1 | 1 |  |
|  |  |  |  |  |
| Bidders | CST | 0 or 1 per bid | V1: `bidCstRewardAmount`<br>V2: `sqrt(secondsSinceLastBid * bidCstRewardAmountMultiplier / mainPrizeTimeIncrementInMicroSeconds)`<br>V3+: `secondsSinceLastBid * bidCstRewardAmountMultiplier / mainPrizeTimeIncrementInMicroSeconds` (Comment-202607167) | In V2-, the bidder placing the bid gets the reward. In V3+, each subsequent bid rewards the previous bidder. The last bid earns no reward in V3. In V4+, the last bidder receives it on main prize claim, even if someone else claims. |
|  |  |  |  |  |
| Bidders Picked Via ETH Prize Raffle | ETH | `numRaffleEthPrizesForBidders` | `gameEthBalance * raffleTotalEthPrizeAmountForBiddersPercentage / 100 / numRaffleEthPrizesForBidders` | Bids are picked randomly: with equal weights in V2-, and with the bidder raffle weights described above in V3+. |
|  |  |  |  |  |
| Bidders Picked Via CST And CS NFT Prize Raffle | CST | `numRaffleCosmicSignatureNftsForBidders` | `cstPrizeAmount` | Bids are picked randomly and are weighted in V3+. Each winner gets both CST and CS NFT. |
|  | Cosmic Signature NFT | `numRaffleCosmicSignatureNftsForBidders` | 1 | Bids are picked randomly and are weighted in V3+. Each winner gets both CST and CS NFT. |
|  |  |  |  |  |
| Random Walk NFT Stakers | CST | 0 or `numRaffleCosmicSignatureNftsForRandomWalkNftStakers` | `cstPrizeAmount` | Staked RW NFTs are picked randomly. Each winner gets both CST and CS NFT. If there are no staked RW NFTs, nobody would get this prize. |
|  | Cosmic Signature NFT | 0 or `numRaffleCosmicSignatureNftsForRandomWalkNftStakers` | 1 | Staked RW NFTs are picked randomly. Each winner gets both CST and CS NFT. If there are no staked RW NFTs, nobody would get this prize. |
|  |  |  |  |  |
| Cosmic Signature NFT Stakers | ETH | `numStakedCosmicSignatureNfts` | `gameEthBalance * cosmicSignatureNftStakingTotalEthRewardAmountPercentage / 100 / numStakedCosmicSignatureNfts` | The same amount is awarded per staked CS NFT.  If there are no staked CS NFTs, nobody would get this prize. |
|  |  |  |  |  |
| `MarketingWallet` | CST | 1 | `marketingWalletCstContributionAmount` |  |
|  |  |  |  |  |
| `CharityWallet` | ETH | 1 | `gameEthBalance * charityEthDonationAmountPercentage / 100` |  |

#### Group 2 Prizes -- an Alternative View

- ETH Transferred Directly To the Winner
	- Main Prize Winner (normally the Last Bidder)
	- `CharityWallet`

- ETH Transferred To the Prizes Wallet
	- Chrono-Warrior
	- Bidders Picked Via ETH Prize Raffle

- ETH Transferred To `StakingWalletCosmicSignatureNft`
	- CS NFT Stakers (not guaranteed to exist)

- CST
	- Each CS NFT Winner (see below)
	- Last Bidder (V4+ bid CST reward, independent of who claims the main prize, Comment-202411254 and Comment-202701039)
	- `MarketingWallet`

- CS NFT
	- Main Prize Winner (normally the Last Bidder) (in V3+, multiple NFTs)
	- Last CST Bidder (not guaranteed to exist)
	- Endurance Champion
	- Chrono-Warrior
	- Bidders Picked Via CST And CS NFT Prize Raffle
	- RW NFT Stakers (not guaranteed to exist)

#### Notes

- Prize Count likely equals the number of winners, each getting 1 prize of the given type. But if Prize Count is greater than 1, a winner can get multiple prizes of the given type, which would reduce the number of winners.

- In a division result, any fractional part is truncated. Therefore, for example, 299 / 100 equals 2.
