// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

// #endregion
// #region

/// @title Constants.
/// @author The Cosmic Signature Development Team.
/// @notice Most of these constants are used to initialize state variables.
/// @dev If a state variable will be automatically updated during the normal operations,
/// the constant to initialize it from is named `INITIAL_...`; otherwise: `DEFAULT_...`.
library CosmicSignatureConstants {
	// #region System Management

	// Empty.

	// #endregion
	// #region ETH Donations

	// Empty.

	// #endregion
	// #region Bid Statistics

	/// @notice
	/// [Comment-202610069]
	/// This bit is to be set in `ICosmicSignatureGameStorage.RoundStats.flags`.
	/// [/Comment-202610069]
	/// It indicates that the same individual bid earned both Endurance Champion and Chrono-Warrior titles.
	uint256 internal constant SAME_BID_EARNED_ENDURANCE_CHAMPION_AND_CHRONO_WARRIOR_TITLES = 1 << 2;

	// #endregion
	// #region Bidding

	/// @notice Default `CosmicSignatureGameStorage.delayDurationBeforeRoundActivation`.
	uint256 internal constant DEFAULT_DELAY_DURATION_BEFORE_ROUND_ACTIVATION = (1 hours) / 2;

	/// @notice Initial `CosmicSignatureGameStorage.roundActivationTime`.
	/// @dev
	/// [Comment-202503135]
	/// This must be in the future -- to configure our contract after the deployment
	/// without calling `setRoundActivationTime` and to ensure that hackers won't attempt to bid
	/// before the deployment script is done configuring the contract.
	/// [/Comment-202503135]
	uint256 internal constant INITIAL_ROUND_ACTIVATION_TIME = /*1_702_512_000*/ TIMESTAMP_9000_01_01;

	uint256 internal constant INITIAL_ETH_DUTCH_AUCTION_DURATION = (2 days);

	/// @notice Default `CosmicSignatureGameStorage.ethDutchAuctionDurationDivisor`.
	/// Comment-202508288 relates.
	uint256 internal constant DEFAULT_ETH_DUTCH_AUCTION_DURATION_DIVISOR = (INITIAL_MAIN_PRIZE_TIME_INCREMENT * MICROSECONDS_PER_SECOND + INITIAL_ETH_DUTCH_AUCTION_DURATION / 2) / INITIAL_ETH_DUTCH_AUCTION_DURATION;

	/// @notice First bidding round initial (first bid) ETH bid price.
	/// [Comment-202508094]
	/// It's impossible to reconfigure the very first bid price after the contract has been deployed.
	/// [/Comment-202508094]
	uint256 internal constant FIRST_ROUND_INITIAL_ETH_BID_PRICE = 0.0001 ether;

	/// @notice Comment-202503084 relates.
	uint256 internal constant ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER = 2;

	/// @notice Default `CosmicSignatureGameStorage.ethDutchAuctionEndingBidPriceDivisor`.
	/// Comment-202501063 applies.
	uint256 internal constant DEFAULT_ETH_DUTCH_AUCTION_ENDING_BID_PRICE_DIVISOR = 100 * ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER;

	/// @notice Default `CosmicSignatureGameStorage.ethBidPriceIncreaseDivisor`.
	uint256 internal constant DEFAULT_ETH_BID_PRICE_INCREASE_DIVISOR = 100;

	/// @notice
	/// [Comment-202412036]
	/// An ETH + Random Walk NFT bid gets a 50% discount on the bid price.
	/// [/Comment-202412036]
	uint256 internal constant RANDOM_WALK_NFT_BID_PRICE_DIVISOR = 2;

	/// @notice Default `CosmicSignatureGameStorage.ethBidRefundAmountInGasToSwallowMaxLimit`.
	/// [Comment-202502052]
	/// This configures the logic that prevents refunding excess ETH that a bidder sent to us if the refund is too small
	/// to justify the ETH transfer transaction fee.
	/// This is expressed in gas.
	/// We will multiply this by `tx.gasprice` and if the refund is greater than the result,
	/// we will transfer the refund back to the bidder. Otherwise, the excess ETH will simply stay in the Game contract balance.
	/// [Comment-202606216]
	/// Issue. On Arbitrum Sepolia and, likely, on Arbitrum One, at least during a gas estimate call, `tx.gasprice` is zero.
	/// Comment-202607014 relates.
	/// [/Comment-202606216]
	/// This value equals the amount of gas consumed by the logic near Comment-202506219.
	/// todo-2 This value might need tweaking after a blockchain upgrade.
	/// [/Comment-202502052]
	uint256 internal constant DEFAULT_ETH_BID_REFUND_AMOUNT_IN_GAS_TO_SWALLOW_MAX_LIMIT = 6843;

	/// @notice
	/// [Comment-202611053]
	/// Minimum allowed CST Dutch auction duration when a CST bid restarts it.
	/// Without this limit, a potentially possible CST bid at a low price can restart the Dutch auction at a beginning price
	/// that becomes too low or zero in a second or two, allowing many low or free CST bids short one after another
	/// before the reductions of `cstBidPriceDeclineMultiplier` lengthen the auction enough. To clarify,
	/// when CST Dutch auction duration is too short and there are few bidders, the bidders will likely be unable
	/// to place bids fast enough before bid price becomes too low, so a longer minimum allowed CST Dutch auction duration
	/// gives them more time.
	/// On a CST bid, the next CST Dutch auction beginning bid price is at least `cstBidPriceDeclineMultiplier` times this duration.
	/// ETH bids skip `cstBidPriceDeclineMultiplier` increases that would make CST Dutch auction duration under this limit.
	/// The first CST Dutch auction of a round can still be shorter because `nextRoundFirstCstDutchAuctionBeginningBidPrice` floor
	/// was calculated when `cstBidPriceDeclineMultiplier` could be smaller.
	/// [/Comment-202611053]
	/// @dev
	/// [Comment-202611052]
	/// According to Comment-202611053, ETH bids limit increases of `cstBidPriceDeclineMultiplier`
	/// using the applicable CST Dutch auction beginning bid price
	/// (`cstDutchAuctionBeginningBidPrice` or `nextRoundFirstCstDutchAuctionBeginningBidPrice`),
	/// which, according to Comment-202605199, itself is limited.
	/// The `CST_DUTCH_AUCTION_DURATION_MIN_LIMIT`-based price floor
	/// cannot itself cause unbounded `cstBidPriceDeclineMultiplier` growth. Therefore, under realistic conditions,
	/// the arithmetic involving `cstBidPriceDeclineMultiplier` cannot overflow.
	/// Comment-202605199 relates.
	/// Comment-202412033 relates.
	/// [/Comment-202611052]
	/// I feel that it's unnecessary to make this configurable or scale this with `mainPrizeTimeIncrementInMicroSeconds`.
	uint256 internal constant CST_DUTCH_AUCTION_DURATION_MIN_LIMIT = 3 minutes;

	/// @notice Comment-202411066 relates.
	uint256 internal constant CST_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER = 2;

	/// @notice Default `CosmicSignatureGameStorage.cstDutchAuctionBeginningBidPriceMinLimit`.
	/// Initial `CosmicSignatureGameStorage.nextRoundFirstCstDutchAuctionBeginningBidPrice`.
	uint256 internal constant DEFAULT_CST_DUTCH_AUCTION_BEGINNING_BID_PRICE_MIN_LIMIT_V3 = INITIAL_BID_CST_REWARD_AMOUNT_PER_MINUTE;

	/// @notice Initial `CosmicSignatureGameStorage.cstBidPriceDeclineMultiplier`.
	uint256 internal constant INITIAL_CST_BID_PRICE_DECLINE_MULTIPLIER = (DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER + INITIAL_MAIN_PRIZE_TIME_INCREMENT * MICROSECONDS_PER_SECOND / 2) / (INITIAL_MAIN_PRIZE_TIME_INCREMENT * MICROSECONDS_PER_SECOND);

	/// @notice Default `CosmicSignatureGameStorage.cstBidPriceDeclineMultiplierChangeDivisor`.
	/// @dev
	/// [Comment-202607301]
	/// This should be reasonably small -- to discourage a lot of bids of the same type in a row.
	/// [/Comment-202607301]
	uint256 internal constant DEFAULT_CST_BID_PRICE_DECLINE_MULTIPLIER_CHANGE_DIVISOR = 100;

	/// @dev
	/// [Comment-202607117]
	/// Relevant logic is prototyped and explained near Comment-202607119.
	/// [/Comment-202607117]
	uint256 internal constant INITIAL_ROUND_LATE_BID_DURATION = 20 minutes;

	/// @notice Default `CosmicSignatureGameStorage.roundLateBidDurationDivisor`.
	/// Comment-202508288 relates.
	/// @dev Comment-202607117 applies.
	uint256 internal constant DEFAULT_ROUND_LATE_BID_DURATION_DIVISOR = (INITIAL_MAIN_PRIZE_TIME_INCREMENT * MICROSECONDS_PER_SECOND + INITIAL_ROUND_LATE_BID_DURATION / 2) / INITIAL_ROUND_LATE_BID_DURATION;

	/// @notice Default `CosmicSignatureGameStorage.roundLateBidPricePremiumAmountBaseMultiplier`.
	/// @dev Comment-202607117 applies.
	uint256 internal constant DEFAULT_ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_BASE_MULTIPLIER = 3567993 << ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_RESOLUTION_EXPONENT;

	/// @dev Comment-202607117 applies.
	uint256 internal constant ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_RESOLUTION_EXPONENT = 13;

	/// @notice Default `CosmicSignatureGameStorage.roundLateBidPricePremiumAmountExponent`.
	/// @dev Comment-202607117 applies.
	uint256 internal constant DEFAULT_ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_EXPONENT = 8;

	/// @notice Default `CosmicSignatureGameStorage.bidMessageLengthMaxLimit`.
	/// Comment-202409143 applies.
	uint256 internal constant DEFAULT_BID_MESSAGE_LENGTH_MAX_LIMIT = 280;

	uint256 internal constant INITIAL_BID_CST_REWARD_AMOUNT_PER_MINUTE = 1 ether;

	/// @notice Default `CosmicSignatureGameStorage.bidCstRewardAmountMultiplier`.
	uint256 internal constant DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER = (INITIAL_BID_CST_REWARD_AMOUNT_PER_MINUTE * INITIAL_MAIN_PRIZE_TIME_INCREMENT * MICROSECONDS_PER_SECOND + (1 minutes) / 2) / (1 minutes);

	// #endregion
	// #region Secondary Prizes

	/// @notice Default `CosmicSignatureGameStorage.cstPrizeAmount`.
	uint256 internal constant DEFAULT_CST_PRIZE_AMOUNT = 1_000 ether;

	/// @notice Default `CosmicSignatureGameStorage.chronoWarriorEthPrizeAmountPercentage`.
	uint256 internal constant DEFAULT_CHRONO_WARRIOR_ETH_PRIZE_AMOUNT_PERCENTAGE_V3 = 15;

	/// @notice Default `CosmicSignatureGameStorage.raffleTotalEthPrizeAmountForBiddersPercentage`.
	uint256 internal constant DEFAULT_RAFFLE_TOTAL_ETH_PRIZE_AMOUNT_FOR_BIDDERS_PERCENTAGE_V3 = 5;

	/// @notice Default `CosmicSignatureGameStorage.numRaffleEthPrizesForBidders`.
	uint256 internal constant DEFAULT_NUM_RAFFLE_ETH_PRIZES_FOR_BIDDERS = 3;

	/// @notice Default `CosmicSignatureGameStorage.numRaffleCosmicSignatureNftsForBidders`.
	uint256 internal constant DEFAULT_NUM_RAFFLE_COSMIC_SIGNATURE_NFTS_FOR_BIDDERS = 10;

	/// @notice Default `CosmicSignatureGameStorage.numRaffleCosmicSignatureNftsForRandomWalkNftStakers`.
	uint256 internal constant DEFAULT_NUM_RAFFLE_COSMIC_SIGNATURE_NFTS_FOR_RANDOM_WALK_NFT_STAKERS = 10;

	/// @notice Default `CosmicSignatureGameStorage.cosmicSignatureNftStakingTotalEthRewardAmountPercentage`.
	uint256 internal constant DEFAULT_COSMIC_SIGNATURE_NFT_STAKING_TOTAL_ETH_REWARD_AMOUNT_PERCENTAGE_V3 = 5;

	// #endregion
	// #region Main Prize

	/// @notice Default `CosmicSignatureGameStorage.initialDurationUntilMainPrizeDivisor`.
	/// Comment-202508288 relates.
	uint256 internal constant DEFAULT_INITIAL_DURATION_UNTIL_MAIN_PRIZE_DIVISOR = (INITIAL_MAIN_PRIZE_TIME_INCREMENT * MICROSECONDS_PER_SECOND + (1 days) / 2) / (1 days);

	/// @notice Initial `CosmicSignatureGameStorage.mainPrizeTimeIncrementInMicroSeconds`, in seconds.
	uint256 internal constant INITIAL_MAIN_PRIZE_TIME_INCREMENT = 1 hours;

	/// @notice Default `CosmicSignatureGameStorage.mainPrizeTimeIncrementIncreaseDivisor`.
	uint256 internal constant DEFAULT_MAIN_PRIZE_TIME_INCREMENT_INCREASE_DIVISOR = 100;

	/// @notice Default `CosmicSignatureGameStorage.timeoutDurationToClaimMainPrize`.
	/// See also: `DEFAULT_TIMEOUT_DURATION_TO_WITHDRAW_PRIZES`.
	uint256 internal constant DEFAULT_TIMEOUT_DURATION_TO_CLAIM_MAIN_PRIZE_V2 = 2 days;

	/// @notice Default `CosmicSignatureGameStorage.mainEthPrizeAmountPercentage`.
	uint256 internal constant DEFAULT_MAIN_ETH_PRIZE_AMOUNT_PERCENTAGE_V3 = 20;

	/// @notice Default `CosmicSignatureGameStorage.mainPrizeNumCosmicSignatureNfts`.
	uint256 internal constant DEFAULT_MAIN_PRIZE_NUM_COSMIC_SIGNATURE_NFTS = 3;

	// #endregion
	// #region Cosmic Signature Game

	uint256 internal constant COSMIC_SIGNATURE_GAME_VERSION_NUMBER = 4;

	// #endregion
	// #region Cosmic Signature Token

	// Empty.

	// #endregion
	// #region Random Walk NFT

	// Empty.

	// #endregion
	// #region Cosmic Signature NFT

	/// @notice Cosmic Signature NFT name length max limit.
	/// Comment-202409143 applies.
	uint256 internal constant COSMIC_SIGNATURE_NFT_NFT_NAME_LENGTH_MAX_LIMIT = 32;

	/// @notice Default `CosmicSignatureNft.nftBaseUri`.
	string internal constant COSMIC_SIGNATURE_NFT_DEFAULT_NFT_BASE_URI = "https://nfts.cosmicsignature.com/metadata/";

	/// @notice Default `CosmicSignatureNft.nftGenerationScriptUri`.
	string internal constant COSMIC_SIGNATURE_NFT_DEFAULT_NFT_GENERATION_SCRIPT_URI = "ipfs://bafybeig7qgsl2c3hnxrt2mnbarestfzof7u3s3o2rw7c6fitryx3ruxora";

	// #endregion
	// #region Prizes Wallet

	/// @notice Default `PrizesWalletV2.timeoutDurationToWithdrawPrizes`.
	/// Comment-202506139 applies.
	/// See also: `DEFAULT_TIMEOUT_DURATION_TO_CLAIM_MAIN_PRIZE_V2`.
	uint256 internal constant DEFAULT_TIMEOUT_DURATION_TO_WITHDRAW_PRIZES = 5 weeks;

	// #endregion
	// #region NFT Staking

	// Empty.

	// #endregion
	// #region Marketing

	/// @notice Default `CosmicSignatureGameStorage.marketingWalletCstContributionAmount`.
	uint256 internal constant DEFAULT_MARKETING_WALLET_CST_CONTRIBUTION_AMOUNT = 3_000 ether;

	// #endregion
	// #region Charity

	/// @notice Default `CosmicSignatureGameStorage.charityEthDonationAmountPercentage`.
	uint256 internal constant DEFAULT_CHARITY_ETH_DONATION_AMOUNT_PERCENTAGE_V3 = 5;

	// #endregion
	// #region DAO

	/// @notice Default `CosmicSignatureDao.votingDelay()`.
	/// @dev
	/// [Comment-202508041]
	/// OpenZeppelin logic acts as if this value was greater by 1.
	/// That could be because of Comment-202508043.
	/// [/Comment-202508041]
	uint48 internal constant DAO_DEFAULT_VOTING_DELAY =
		// 1 minutes;
		2 days;

	/// @notice Default `CosmicSignatureDao.votingPeriod()`.
	uint32 internal constant DAO_DEFAULT_VOTING_PERIOD =
		// 3 minutes;
		2 weeks;

	/// @notice Default `CosmicSignatureDao.proposalThreshold()`.
	uint256 internal constant DAO_DEFAULT_PROPOSAL_THRESHOLD = 100 ether;

	/// @notice Default `CosmicSignatureDao.quorum()`.
	/// @dev I've reduced this from the recommended 4% -- to increase the chance that there will be a sufficient quorum.
	/// Another reason is because marketing wallet holds some CST amount, and it's not supposed to vote.
	/// todo-1 Isn't marketing wallet supposed to delegate to itself to be eligible to vote? So delete the above line? Or rephrase?
	/// todo-1 Cross-ref with the assert that checks that the bidder is not marketing wallet?
	uint256 internal constant DAO_DEFAULT_VOTES_QUORUM_PERCENTAGE = 3;

	// #endregion
	// #region Time

	uint256 internal constant NANOSECONDS_PER_SECOND = BILLION;
	uint256 internal constant MICROSECONDS_PER_SECOND = MILLION;
	uint256 internal constant MILLISECONDS_PER_SECOND = THOUSAND;
	uint256 internal constant MINUTES_PER_HOUR = (1 hours) / (1 minutes);
	uint256 internal constant HOURS_PER_DAY = (1 days) / (1 hours);
	uint256 internal constant NANOSECONDS_PER_MINUTE = NANOSECONDS_PER_SECOND * (1 minutes);
	uint256 internal constant NANOSECONDS_PER_HOUR = NANOSECONDS_PER_SECOND * (1 hours);
	uint256 internal constant NANOSECONDS_PER_DAY = NANOSECONDS_PER_SECOND * (1 days);
	uint256 internal constant MICROSECONDS_PER_MINUTE = MICROSECONDS_PER_SECOND * (1 minutes);
	uint256 internal constant MICROSECONDS_PER_HOUR = MICROSECONDS_PER_SECOND * (1 hours);
	uint256 internal constant MICROSECONDS_PER_DAY = MICROSECONDS_PER_SECOND * (1 days);
	uint256 internal constant MILLISECONDS_PER_MINUTE = MILLISECONDS_PER_SECOND * (1 minutes);
	uint256 internal constant MILLISECONDS_PER_HOUR = MILLISECONDS_PER_SECOND * (1 hours);
	uint256 internal constant MILLISECONDS_PER_DAY = MILLISECONDS_PER_SECOND * (1 days);

	/// @notice This is equivalent to the midnight of 9000-01-01.
	/// @dev JavaScript  code to calculate and test this.
	///		const n = /*Math.trunc*/((new Date(9000, 1 - 1, 1)).getTime() / 1000);
	///		console.info(n);
	///		const d = new Date(n * 1000);
	///		console.info(d);
	uint256 internal constant TIMESTAMP_9000_01_01 = 221_845_392_000;

	// #endregion
	// #region Common

	/// @notice Represents one thousand. Useful for calculations involving thousands.
	uint256 internal constant THOUSAND = 1e3;

	/// @notice Represents one million. Useful for calculations involving millions.
	uint256 internal constant MILLION = THOUSAND * THOUSAND;

	/// @notice Represents one billion. Useful for calculations involving billions.
	uint256 internal constant BILLION = THOUSAND * MILLION;

	// #endregion
}

// #endregion
