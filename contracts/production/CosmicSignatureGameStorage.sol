// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

// #endregion
// #region

import { CosmicSignatureToken } from "./CosmicSignatureToken.sol";
import { RandomWalkNFT } from "../external/RandomWalkNFT.sol";
import { CosmicSignatureNft } from "./CosmicSignatureNft.sol";
import { PrizesWalletV2 } from "./PrizesWalletV2.sol";
import { StakingWalletRandomWalkNft } from "./StakingWalletRandomWalkNft.sol";
import { StakingWalletCosmicSignatureNft } from "./StakingWalletCosmicSignatureNft.sol";
import { ICosmicSignatureGameStorage } from "./interfaces/ICosmicSignatureGameStorage.sol";

// #endregion
// #region

abstract contract CosmicSignatureGameStorage is ICosmicSignatureGameStorage {
	// #region System Management

	// Empty.

	// #endregion
	// #region ETH Donations

	/// @notice Details about ETH donations with additional info made to the Game.
	/// @dev Comment-202503111 relates and/or applies.
	EthDonationWithInfoRecord[] public ethDonationWithInfoRecords;

	// #endregion
	// #region Bid Statistics

	// /// @dev todo-9 Rename to `lastBidTypeCode`.
	// BidType public lastBidType;

	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from lastBidderAddress
	address private _retiredLastBidderAddress;

	/// @notice The address of the account that placed the last CST bid.
	/// This will remain zero if nobody bids with CST during the current bidding round.
	address public lastCstBidderAddress;

	/// @dev
	/// [Comment-202411098]
	/// Our logic not necessarily uses some of this info, especially about past bidding rounds.
	/// But the project founders consider using this info for other purposes.
	/// [/Comment-202411098]
	/// [Comment-202610054]
	/// Issue. It could make sense to combine `roundStats` and `biddersInfo`,
	/// but doing so would break storage layout compatibility, so Comment-202609134 applies.
	/// [/Comment-202610054]
	mapping(uint256 roundNum => RoundStats) public roundStats;

	/// @dev Comment-202411098 applies.
	/// Comment-202610054 applies.
	mapping(uint256 roundNum => mapping(address bidderAddress => BidderInfo)) public biddersInfo;

	/// @notice Endurance Champion is the participant who remained the last bidder for the longest single continuous duration
	/// during the bidding round.
	/// It makes no difference if they bid multiple times in a row. The durations do not get added up.
	/// [Comment-202511053]
	/// For details and possibly better definitions of Endurance Champion and Chrono-Warrior,
	/// see `docs/endurance-chrono-README.md` relative to the project root folder.
	/// [/Comment-202511053]
	/// Comment-202501308 relates.
	/// @dev
	/// [Comment-202411099]
	/// Relevant logic prototype:
	/// https://github.com/PredictionExplorer/cosmic-signature-logic-prototyping/blob/main/contracts/ChampionFinder.sol
	/// [/Comment-202411099]
	address public enduranceChampionAddress;

	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from enduranceChampionStartTimeStamp
	uint256 private _retiredEnduranceChampionStartTimeStamp;

	/// @notice The current Endurance Champion's bid duration from when the bid was made
	/// until the next bid or until the main prize claim.
	/// [Comment-202501308]
	/// This is valid only when `enduranceChampionAddress` is nonzero.
	/// [/Comment-202501308]
	uint256 public enduranceChampionDuration;

	/// @notice When the current Endurance Champion's bid duration matched the previous champion's `enduranceChampionDuration`.
	/// For the first champion in a round, this is the bid timestamp.
	/// Comment-202501308 applies.
	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from prevEnduranceChampionDuration
	uint256 public chronoStartTimeStamp;

	/// @notice Chrono-Warrior is the participant who remained Endurance Champion for the longest continuous duration
	/// during the bidding round.
	/// Comment-202511053 applies.
	/// Comment-202503074 relates.
	/// @dev Comment-202411099 applies.
	address public chronoWarriorAddress;

	/// @notice
	/// [Comment-202503074]
	/// This is valid only if `chronoWarriorAddress` is a nonzero.
	/// [/Comment-202503074]
	uint256 public chronoWarriorDuration;

	// #endregion
	// #region Bidding

	/// @notice Bidding round counter.
	/// It starts with zero.
	/// @dev Comment-202503092 applies.
	uint256 public roundNum;

	/// @notice Delay duration from when the main prize gets claimed until the next bidding round activates.
	/// Comment-202411064 applies.
	/// [Comment-202412312]
	/// We do not automatically increase this.
	/// Comment-202411067 relates.
	/// [/Comment-202412312]
	/// @dev
	/// [Comment-202503106]
	/// We allow the contract owner to change this even after a bid was placed in the current bidding round.
	/// Comment-202606235 relates.
	/// Comment-202411236 relates.
	/// [/Comment-202503106]
	/// Comment-202503092 applies.
	uint256 public delayDurationBeforeRoundActivation;

	/// @notice The current bidding round activation time.
	/// Starting at this point in time, people will be allowed to place bids.
	/// [Comment-202411064]
	/// This is a configurable parameter.
	/// [/Comment-202411064]
	/// [Comment-202411172]
	/// At the same time, this is a variable that the logic changes.
	/// [/Comment-202411172]
	/// @dev Comment-202503135 relates.
	/// [Comment-202411236]
	/// We allow the contract owner to change this under the conditions described in Comment-202503108.
	/// This design leaves the door open for the contract owner to change this to a point in the future,
	/// change some parameters, and then restore this.
	/// Comment-202508105 relates.
	/// Comment-202503106 relates.
	/// [/Comment-202411236]
	/// [Comment-202503092]
	/// Conceptually, every point in time is within a bidding round, which number or index is specified by `roundNum`.
	/// The first bidding round begins on the Game contract deployment, which is when `roundNum` is initialized with zero.
	/// Another bidding round begins when main prize gets claimed, which is when `roundNum` is incremented.
	/// However, each bidding round, including the first one, becomes active at some point after it begins,
	/// as specified by `roundActivationTime`.
	/// The delay duration from when another (not the first) bidding round begins and until it activates
	/// is specified by `delayDurationBeforeRoundActivation`.
	/// [/Comment-202503092]
	uint256 public roundActivationTime;

	/// @notice
	/// [Comment-202501025]
	/// We divide `mainPrizeTimeIncrementInMicroSeconds` by this.
	/// [/Comment-202501025]
	/// Comment-202508288 relates.
	/// Comment-202411064 applies.
	/// See also: `halveEthDutchAuctionEndingPrice`.
	uint256 public ethDutchAuctionDurationDivisor;

	/// @dev Retired. Keeping the snapshot name so the same annotation also supports upgrades from deployed V3.
	/// ToDo-2 In V5, rename this variable to `_retiredEthDutchAuctionOpeningPrice`.
	/// ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from ethDutchAuctionBeginningBidPrice
	uint256 private ethDutchAuctionOpeningPrice;

	/// @notice
	/// [Comment-202501063]
	/// The ETH Dutch auction ending price is the opening price (Comment-202503084)
	/// divided by this divisor, plus 1 wei (Comment-202501301 and Comment-202508103).
	/// [/Comment-202501063]
	/// Comment-202411064 applies.
	/// See also: `halveEthDutchAuctionEndingPrice`.
	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from ethDutchAuctionEndingBidPriceDivisor
	uint256 public ethDutchAuctionEndingPriceDivisor;

	/// @notice
	/// [Comment-202411065]
	/// Next ETH bid price.
	/// We increase this based on `ethBidPriceIncreaseDivisor`.
	/// [/Comment-202411065]
	/// [Comment-202501022]
	/// This value is valid only after the first ETH bid has been placed in the current bidding round.
	/// [/Comment-202501022]
	uint256 public nextEthBidPrice;

	/// @notice Comment-202411065 relates.
	/// Comment-202411064 applies.
	uint256 public ethBidPriceIncreaseDivisor;

	/// @notice Comment-202502052 applies.
	/// Comment-202411064 applies.
	uint256 public ethBidRefundAmountInGasToSwallowMaxLimit;

	/// @notice When the current CST Dutch auction opened.
	/// Comment-202501022 applies.
	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from cstDutchAuctionBeginningTimeStamp
	uint256 public cstDutchAuctionOpeningTimeStamp;

	/// @dev
	/// [ToDo-202607169-1]
	/// In the next contract version, revisit OpenZeppelin annotations
	/// that acknowledge storage variable renames or type changes.
	/// [/ToDo-202607169-1]
	/// @custom:oz-renamed-from cstDutchAuctionDuration
	uint256 private _retiredCstDutchAuctionDuration;

	/// @notice
	/// [Comment-202411066]
	/// CST Dutch auction opening price.
	/// We calculate this based on `CosmicSignatureConstants.CST_DUTCH_AUCTION_OPENING_PRICE_MULTIPLIER`.
	/// We don't let this fall below `cstDutchAuctionOpeningPriceMinLimit`,
	/// which relieves us from the annoyance of possible marginal cases, such as a bidding round lasting forever.
	/// [/Comment-202411066]
	/// Comment-202611053 relates and/or applies.
	/// This variable becomes valid when someone places a CST bid in the current bidding round.
	/// @dev
	/// [Comment-202605199]
	/// This value is based on an actually paid CST base price or the applicable price floors.
	/// The arithmetic involving it cannot overflow.
	/// Comment-202611052 relates.
	/// Comment-202412033 relates.
	/// [/Comment-202605199]
	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from cstDutchAuctionBeginningBidPrice
	uint256 public cstDutchAuctionOpeningPrice;

	/// @notice Opening price of the next round's first CST Dutch auction.
	/// Comment-202504212 applies.
	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from nextRoundFirstCstDutchAuctionBeginningBidPrice
	uint256 public nextRoundFirstCstDutchAuctionOpeningPrice;

	/// @notice Comment-202411066 relates.
	/// Comment-202411064 applies.
	/// Comment-202504212 relates.
	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from cstDutchAuctionBeginningBidPriceMinLimit
	uint256 public cstDutchAuctionOpeningPriceMinLimit;

	/// @notice Each Random Walk NFT is allowed to be used for bidding only once.
	/// If an item at a particular index is a nonzero it means the NFT with that ID has already been used for bidding.
	/// See also: `StakingWalletNftBase.usedNfts`.
	mapping(uint256 nftId => uint256 nftWasUsed) public usedRandomWalkNfts;

	/// @notice The maximum allowed length of a bid message.
	/// [Comment-202409143]
	/// This limits the number of bytes, which can be fewer UTF-8 characters.
	/// [/Comment-202409143]
	/// Comment-202411064 applies.
	/// @dev One might want to make this non-configurable.
	/// But I feel that by keeping this configurable we leave the door open to change message format
	/// and the logic the Front End and the Back End employ to process the message.
	uint256 public bidMessageLengthMaxLimit;

	/// @notice Multiplier used to calculate the previous bidder's CST reward.
	/// Comment-202411064 applies.
	/// @dev Note that a zero or too small value could allow a CST bid to open a round,
	/// which would result in undefined behavior (Comment-202501044).
	uint256 public bidCstRewardAmountMultiplier;

	// #endregion
	// #region Secondary Prizes

	/// @notice CST prize amount used to award: Main Prize Winner; the Last CST Bidder; Endurance Champion;
	/// Chrono-Warrior; a bidder who won CST and Cosmic Signature NFT raffle; a Random Walk NFT staker.
	/// Comment-202411064 applies.
	uint256 public cstPrizeAmount;

	/// @notice The percentage of ETH in the Game contract account to be paid to Chrono-Warrior.
	/// Comment-202411064 applies.
	uint256 public chronoWarriorEthPrizeAmountPercentage;

	/// @notice The percentage of ETH in the Game contract account to be used for raffle ETH prizes to be distributed to bidders.
	/// Comment-202411064 applies.
	uint256 public raffleTotalEthPrizeAmountForBiddersPercentage;

	/// @notice The number of raffle ETH prizes to be distributed to bidders.
	/// Comment-202411064 applies.
	uint256 public numRaffleEthPrizesForBidders;

	/// @notice The number of raffle Cosmic Signature NFTs to be minted and distributed to bidders.
	/// The same winners will also receive newly minted CST prizes.
	/// Comment-202411064 applies.
	uint256 public numRaffleCosmicSignatureNftsForBidders;

	/// @notice The number of raffle Cosmic Signature NFTs to be minted and distributed to random Random Walk NFT stakers.
	/// The same winners will also receive newly minted CST prizes.
	/// Comment-202411064 applies.
	uint256 public numRaffleCosmicSignatureNftsForRandomWalkNftStakers;

	/// @notice The percentage of ETH in the Game contract account to reward Cosmic Signature NFT stakers.
	/// Comment-202411064 applies.
	uint256 public cosmicSignatureNftStakingTotalEthRewardAmountPercentage;

	// #endregion
	// #region Main Prize

	/// @notice Comment-202501025 applies.
	/// Comment-202412152 relates.
	/// Comment-202508288 relates.
	/// Comment-202411064 applies.
	uint256 public initialDurationUntilMainPrizeDivisor;

	/// @notice
	/// [Comment-202412152]
	/// The time when the last bidder will be permitted to claim the main prize.
	/// The first bid sets this to `block.timestamp` plus `getInitialDurationUntilMainPrize()`.
	/// Each subsequent bid adds `getMainPrizeTimeIncrement()` to the later of this time and `block.timestamp`.
	/// [/Comment-202412152]
	/// Comment-202501022 applies.
	/// @dev Comment-202606175 relates.
	uint256 public mainPrizeTime;

	/// @notice Comment-202412152 relates.
	/// Comment-202501025 relates.
	/// Comment-202411064 applies.
	/// Comment-202411172 applies.
	/// [Comment-202411067]
	/// We slightly exponentially increase this on every main prize claim, based on `mainPrizeTimeIncrementIncreaseDivisor`.
	/// Comment-202412312 relates.
	/// [/Comment-202411067]
	uint256 public mainPrizeTimeIncrementInMicroSeconds;

	/// @notice Comment-202501025 applies.
	/// Comment-202411067 relates.
	/// Comment-202411064 applies.
	uint256 public mainPrizeTimeIncrementIncreaseDivisor;

	/// @notice Anybody can claim the main prize once this timeout has elapsed since `mainPrizeTime`.
	/// Comment-202411064 applies.
	/// Comment-202412312 applies.
	/// See also: `PrizesWalletV2.timeoutDurationToWithdrawPrizes`.
	/// @dev Comment-202606175 relates.
	uint256 public timeoutDurationToClaimMainPrize;

	/// @notice The percentage of ETH in the Game contract account to be paid to the main prize beneficiary.
	/// Comment-202411064 applies.
	uint256 public mainEthPrizeAmountPercentage;

	// #endregion
	// #region Cosmic Signature Token

	/// @notice The `CosmicSignatureToken` contract address.
	/// Comment-202411064 applies.
	CosmicSignatureToken public token;

	// #endregion
	// #region Random Walk NFT

	/// @notice The `RandomWalkNFT` contract address.
	/// Comment-202411064 applies.
	RandomWalkNFT public randomWalkNft;

	// #endregion
	// #region Cosmic Signature NFT

	/// @notice The `CosmicSignatureNft` contract address.
	/// Comment-202411064 applies.
	CosmicSignatureNft public nft;

	// #endregion
	// #region Prizes Wallet

	/// @notice Comment-202411064 applies.
	PrizesWalletV2 public prizesWallet;

	// #endregion
	// #region NFT Staking

	/// @notice Comment-202411064 applies.
	StakingWalletRandomWalkNft public stakingWalletRandomWalkNft;

	/// @notice Comment-202411064 applies.
	StakingWalletCosmicSignatureNft public stakingWalletCosmicSignatureNft;

	// #endregion
	// #region Marketing

	/// @notice The `MarketingWallet` contract address.
	/// Comment-202411064 applies.
	/// @dev It's unnecessary to make this variable strongly typed.
	address public marketingWallet;

	/// @notice On main prize claim, we mint this CST amount to `marketingWallet`.
	/// Comment-202411064 applies.
	uint256 public marketingWalletCstContributionAmount;

	// #endregion
	// #region Charity

	/// @notice Comment-202411064 applies.
	/// @dev
	/// [Comment-202411078]
	/// On main prize claim, we transfer ETH directly to this address.
	/// This is intended to be our own `CharityWallet`.
	/// But even if this was a 3rd party address, it could be safe to assume that it doesn't host a malitios contract.
	/// A malitios contract can inflict damage, such as use an excessive amount of gas.
	/// Therefore if this is a 3rd party address it's important that someone conducted due-diligence on it.
	/// Comment-202411077 relates.
	/// [/Comment-202411078]
	address public charityAddress;

	/// @notice The percentage of ETH in the Game contract account to be donated to charity.
	/// Comment-202411064 applies.
	uint256 public charityEthDonationAmountPercentage;

	// #endregion
	// #region DAO

	// Empty.

	// #endregion
	// #region Bidding V2

	/// @dev ToDo-202607169-1 applies.
	/// @custom:oz-renamed-from cstDutchAuctionDurationChangeDivisor
	uint256 private _retiredCstDutchAuctionDurationChangeDivisor;

	// #endregion
	// #region Bidding V3

	/// @notice
	/// [Comment-202608181]
	/// By how much the base CST bid price declines per second.
	/// A typical ETH bid increases this and a typical CST bid reduces this, based on `cstBidPriceDeclineMultiplierChangeDivisor`.
	/// [Comment-202608312]
	/// As a result, bidders are encouraged to place about the same number of ETH and CST bids.
	/// But an unintended consequence is that a typical ETH bid causes a small instant reduction of CST bid price, which is OK.
	/// [/Comment-202608312]
	/// [/Comment-202608181]
	/// Comment-202611053 relates and/or applies.
	/// Comment-202411064 applies.
	/// Comment-202411172 applies.
	/// @dev Comment-202611052 applies.
	/// One might want to make this non-configurable. But when we increase `div` in the Comment-202606059 formula,
	/// we also must increase `var` if `var < div`.
	uint256 public cstBidPriceDeclineMultiplier;

	/// @notice Comment-202608181 relates.
	/// Comment-202411064 applies.
	/// @dev Comment-202607301 applies.
	uint256 public cstBidPriceDeclineMultiplierChangeDivisor;

	/// @notice This controls the duration before `mainPrizeTime` during which a premium is to be added to a bid price.
	/// The premium follows a power curve as the current time approaches `mainPrizeTime`,
	/// and is capped at its deadline value afterwards.
	/// Comment-202501025 applies.
	/// Comment-202508288 relates.
	/// Comment-202411064 applies.
	/// @dev Comment-202607117 applies.
	uint256 public roundLateBidDurationDivisor;

	/// @notice Comment-202411064 applies.
	/// @dev Comment-202607117 applies.
	uint256 public roundLateBidPricePremiumAmountBaseMultiplier;

	/// @notice Comment-202411064 applies.
	/// @dev Comment-202607117 applies.
	uint256 public roundLateBidPricePremiumAmountExponent;

	// #endregion
	// #region Main Prize V3

	/// @notice The number of Cosmic Signature NFTs to be minted to the main prize beneficiary.
	/// Comment-202411064 applies.
	uint256 public mainPrizeNumCosmicSignatureNfts;

	// #endregion
	// #region Gap

	/// @dev
	/// [Comment-202412142]
	/// Reserved storage space.
	/// This technique is described at https://docs.openzeppelin.com/upgrades-plugins/writing-upgradeable#storage-gaps .
	/// [/Comment-202412142]
	/// [Comment-202412148]
	/// Although this is probably not needed here that much because this contract is the last in the inheritance list
	/// among those containing storage variables.
	/// [/Comment-202412148]
	// solhint-disable-next-line var-name-mixedcase
	uint256[(1 << 30) - 1 - 6] private __gap_persistent;

	// todo-1 Transient storage is not yet supported for reference types.
	/// @dev Comment-202412142 applies.
	/// Comment-202412148 applies.
	// uint256[1 << 30] private transient __gap_transient;
	// solhint-disable-next-line var-name-mixedcase
	uint256 private transient __gap_transient;

	// #endregion
}

// #endregion
