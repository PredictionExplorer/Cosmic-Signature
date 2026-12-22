// #region

"use strict";

// #endregion
// #region Imports

const { expect } = require("chai");
const hre = require("hardhat");
const c = require("../../../src/CosmicSignatureConstants.js");
const {
	maxBigInt,
	tryIncreaseValueExponentially,
	tryReduceValueExponentially,
	sqrtFloor,
	uint256ToInt256,
	int256ToUint256,
	u256,
} = require("../../../src/BigIntMathHelpers.js");

// #endregion
// #region `GameModel`

/**
Exact JS shadow model of the `CosmicSignatureGame` (V1 through V4) deterministic state machine.

The fuzz engine controls every block timestamp, so all prices, rewards, durations, champion
transitions, and `mainPrizeTime` values are exactly predictable. This class mirrors:
- `Bidding.sol` / `BiddingV2.sol` / `BiddingV3.sol` (`_bidWithEth`, `_bidWithCst`, `_bidCommon`, price getters, the V3 late bid price premium)
- `BidStatistics.sol` (`_updateChampionsIfNeeded`, `_updateChronoWarriorIfNeeded`, `tryGetCurrentChampions`)
- `MainPrizeCommon.sol` / `MainPrizeCommonV2.sol` (`_extendMainPrizeTime` clamping difference)
- `MainPrize.sol` / `MainPrizeV2.sol` / `MainPrizeV3.sol` (`claimMainPrize` authorization + `_prepareNextRound` + the V3 multi-NFT main prize)
- `SystemManagement.sol` / `SystemManagementV2.sol` / `SystemManagementV3.sol` (setters mutate the model config)

All state is bigint. The chrono-warrior duration sentinel `uint256(int256(-1))` is stored
as `-1n` internally and converted via `chronoWarriorDurationUint()` for chain comparisons.
*/
class GameModel {
	// #region Construction / chain sync

	constructor() {
		/**
		Game implementation version.
		@type {1 | 2 | 3 | 4}
		*/
		this.version = 1;

		// Configuration (owner-mutable).
		this.delayDurationBeforeRoundActivation = 0n;
		this.ethDutchAuctionDurationDivisor = 0n;
		this.ethDutchAuctionEndingBidPriceDivisor = 0n;
		this.ethBidPriceIncreaseDivisor = 0n;
		this.ethBidRefundAmountInGasToSwallowMaxLimit = 0n;
		this.cstDutchAuctionDurationDivisor = 0n; // V1 only
		this.cstDutchAuctionDuration = 0n; // V2 only (stored duration)
		this.cstDutchAuctionDurationChangeDivisor = 0n; // V2 only
		this.cstDutchAuctionBeginningBidPriceMinLimit = 0n;
		this.bidMessageLengthMaxLimit = 0n;
		this.bidCstRewardAmount = 0n; // V1 only
		this.bidCstRewardAmountMultiplier = 0n; // V2+
		this.cstPrizeAmount = 0n;
		this.chronoWarriorEthPrizeAmountPercentage = 0n;
		this.raffleTotalEthPrizeAmountForBiddersPercentage = 0n;
		this.numRaffleEthPrizesForBidders = 0n;
		this.numRaffleCosmicSignatureNftsForBidders = 0n;
		this.numRaffleCosmicSignatureNftsForRandomWalkNftStakers = 0n;
		this.cosmicSignatureNftStakingTotalEthRewardAmountPercentage = 0n;
		this.initialDurationUntilMainPrizeDivisor = 0n;
		this.mainPrizeTimeIncrementIncreaseDivisor = 0n;
		this.timeoutDurationToClaimMainPrize = 0n;
		this.mainEthPrizeAmountPercentage = 0n;
		this.marketingWalletCstContributionAmount = 0n;
		this.charityEthDonationAmountPercentage = 0n;
		this.roundLateBidDurationDivisor = 0n; // V3 only
		this.roundLateBidPricePremiumAmountBaseMultiplier = 0n; // V3 only
		this.roundLateBidPricePremiumAmountExponent = 0n; // V3 only
		this.cstBidPriceDeclineMultiplier = 0n; // V3 only
		this.cstBidPriceDeclineMultiplierChangeDivisor = 0n; // V3 only
		this.mainPrizeNumCosmicSignatureNfts = 0n; // V3 only
		/** @type {string} */
		this.charityAddress = "";
		/** @type {string} */
		this.marketingWalletAddress = "";
		/** @type {string} The prizes wallet registered for the current round. */
		this.prizesWalletAddress = "";

		// Round / bidding state.
		this.roundNum = 0n;
		this.roundActivationTime = 0n;
		this.mainPrizeTime = 0n;
		this.mainPrizeTimeIncrementInMicroSeconds = 0n;
		this.ethDutchAuctionBeginningBidPrice = 0n;
		this.nextEthBidPrice = 0n;
		this.cstDutchAuctionBeginningTimeStamp = 0n;
		this.cstDutchAuctionBeginningBidPrice = 0n;
		this.nextRoundFirstCstDutchAuctionBeginningBidPrice = 0n;
		/** @type {string} */
		this.lastBidderAddress = hre.ethers.ZeroAddress;
		/** @type {string} */
		this.lastCstBidderAddress = hre.ethers.ZeroAddress;

		// Champions.
		this.enduranceChampionAddress = hre.ethers.ZeroAddress;
		this.enduranceChampionStartTimeStamp = 0n;
		this.enduranceChampionDuration = 0n;
		this.prevEnduranceChampionDuration = 0n;
		this.chronoWarriorAddress = hre.ethers.ZeroAddress;
		/** Stored as a signed value; `-1n` is the on-chain `uint256(int256(-1))` sentinel. */
		this.chronoWarriorDuration = -1n;
		/** @type {number | null} Individual bid identities, independent of bidder addresses. */
		this.enduranceChampionBidIndex = null;
		/** @type {number | null} */
		this.chronoWarriorBidIndex = null;

		/** @type {Set<string>} Random Walk NFT ids (as decimal strings) used for bidding. */
		this.usedRandomWalkNfts = new Set();

		/**
		Per-round bid statistics. Key: round number as string.
		@type {Map<string, {
			bidderAddresses: string[], bidRaffleCumulativeWeights: bigint[],
			biddersInfo: Map<string, {totalSpentEthAmount: bigint, totalSpentCstAmount: bigint, lastBidTimeStamp: bigint}>,
			numCstBids: bigint, totalSpentEthAmount: bigint, totalSpentCstAmount: bigint,
			maxEthBidPrice: bigint, maxCstBidPrice: bigint,
			enduranceChampionDuration: bigint, chronoWarriorDuration: bigint, flags: bigint
		}>}
		*/
		this.rounds = new Map();
	}

	/**
	Reads every getter from the deployed game once, so the model starts exactly in sync.
	@param {import("ethers").Contract} game_ Game proxy with the ABI matching `version_`.
	@param {1 | 2 | 3 | 4} version_
	*/
	async initFromChain(game_, version_) {
		this.version = version_;
		this.delayDurationBeforeRoundActivation = await game_.delayDurationBeforeRoundActivation();
		this.ethDutchAuctionDurationDivisor = await game_.ethDutchAuctionDurationDivisor();
		this.ethDutchAuctionEndingBidPriceDivisor = await game_.ethDutchAuctionEndingBidPriceDivisor();
		this.ethBidPriceIncreaseDivisor = await game_.ethBidPriceIncreaseDivisor();
		this.ethBidRefundAmountInGasToSwallowMaxLimit = await game_.ethBidRefundAmountInGasToSwallowMaxLimit();
		if (version_ === 1) {
			this.cstDutchAuctionDurationDivisor = await game_.cstDutchAuctionDurationDivisor();
			this.bidCstRewardAmount = await game_.bidCstRewardAmount();
		} else {
			if (version_ <= 3) {
				this.cstDutchAuctionDuration = await game_.cstDutchAuctionDuration();
				this.cstDutchAuctionDurationChangeDivisor = await game_.cstDutchAuctionDurationChangeDivisor();
			}
			this.bidCstRewardAmountMultiplier = await game_.bidCstRewardAmountMultiplier();
		}
		if (version_ >= 3) {
			this.roundLateBidDurationDivisor = await game_.roundLateBidDurationDivisor();
			this.roundLateBidPricePremiumAmountBaseMultiplier = await game_.roundLateBidPricePremiumAmountBaseMultiplier();
			this.roundLateBidPricePremiumAmountExponent = await game_.roundLateBidPricePremiumAmountExponent();
			this.cstBidPriceDeclineMultiplier = await game_.cstBidPriceDeclineMultiplier();
			this.cstBidPriceDeclineMultiplierChangeDivisor = await game_.cstBidPriceDeclineMultiplierChangeDivisor();
			this.mainPrizeNumCosmicSignatureNfts = await game_.mainPrizeNumCosmicSignatureNfts();
		}
		this.cstDutchAuctionBeginningBidPriceMinLimit = await game_.cstDutchAuctionBeginningBidPriceMinLimit();
		this.bidMessageLengthMaxLimit = await game_.bidMessageLengthMaxLimit();
		this.cstPrizeAmount = await game_.cstPrizeAmount();
		this.chronoWarriorEthPrizeAmountPercentage = await game_.chronoWarriorEthPrizeAmountPercentage();
		this.raffleTotalEthPrizeAmountForBiddersPercentage = await game_.raffleTotalEthPrizeAmountForBiddersPercentage();
		this.numRaffleEthPrizesForBidders = await game_.numRaffleEthPrizesForBidders();
		this.numRaffleCosmicSignatureNftsForBidders = await game_.numRaffleCosmicSignatureNftsForBidders();
		this.numRaffleCosmicSignatureNftsForRandomWalkNftStakers = await game_.numRaffleCosmicSignatureNftsForRandomWalkNftStakers();
		this.cosmicSignatureNftStakingTotalEthRewardAmountPercentage = await game_.cosmicSignatureNftStakingTotalEthRewardAmountPercentage();
		this.initialDurationUntilMainPrizeDivisor = await game_.initialDurationUntilMainPrizeDivisor();
		this.mainPrizeTimeIncrementIncreaseDivisor = await game_.mainPrizeTimeIncrementIncreaseDivisor();
		this.timeoutDurationToClaimMainPrize = await game_.timeoutDurationToClaimMainPrize();
		this.mainEthPrizeAmountPercentage = await game_.mainEthPrizeAmountPercentage();
		this.marketingWalletCstContributionAmount = await game_.marketingWalletCstContributionAmount();
		this.charityEthDonationAmountPercentage = await game_.charityEthDonationAmountPercentage();
		this.charityAddress = (await game_.charityAddress()).toLowerCase();
		this.marketingWalletAddress = (await game_.marketingWallet()).toLowerCase();
		this.prizesWalletAddress = (await game_.prizesWallet()).toLowerCase();

		this.roundNum = await game_.roundNum();
		this.roundActivationTime = await game_.roundActivationTime();
		this.mainPrizeTime = await game_.mainPrizeTime();
		this.mainPrizeTimeIncrementInMicroSeconds = await game_.mainPrizeTimeIncrementInMicroSeconds();
		this.nextEthBidPrice = await game_.nextEthBidPrice();
		this.cstDutchAuctionBeginningTimeStamp = await game_.cstDutchAuctionBeginningTimeStamp();
		this.cstDutchAuctionBeginningBidPrice = await game_.cstDutchAuctionBeginningBidPrice();
		this.nextRoundFirstCstDutchAuctionBeginningBidPrice = await game_.nextRoundFirstCstDutchAuctionBeginningBidPrice();
		this.lastBidderAddress = (await game_.lastBidderAddress()).toLowerCase();
		if (version_ <= 3) {
			this.ethDutchAuctionBeginningBidPrice = await game_.ethDutchAuctionBeginningBidPrice();
		} else {
			const roundNum_ = (this.lastBidderAddress === hre.ethers.ZeroAddress) ? this.roundNum - 1n : this.roundNum;
			const firstBid_ = await game_.getBidInfoAt(roundNum_, 0n);
			this.ethDutchAuctionBeginningBidPrice = firstBid_.raffleCumulativeWeight * c.ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER;
		}
		this.lastCstBidderAddress = (await game_.lastCstBidderAddress()).toLowerCase();
		this.enduranceChampionAddress = (await game_.enduranceChampionAddress()).toLowerCase();
		this.enduranceChampionStartTimeStamp = await game_.enduranceChampionStartTimeStamp();
		this.enduranceChampionDuration = await game_.enduranceChampionDuration();
		this.prevEnduranceChampionDuration = await game_.prevEnduranceChampionDuration();
		this.chronoWarriorAddress = (await game_.chronoWarriorAddress()).toLowerCase();
		this.chronoWarriorDuration = uint256ToInt256(await game_.chronoWarriorDuration());
	}

	// #endregion
	// #region Round bid statistics

	/** @returns Round record for the current round, creating it lazily. */
	_currentRound() {
		const key_ = this.roundNum.toString();
		let round_ = this.rounds.get(key_);
		if (round_ === undefined) {
			round_ = {
				bidderAddresses: [], bidRaffleCumulativeWeights: [], biddersInfo: new Map(),
				numCstBids: 0n, totalSpentEthAmount: 0n, totalSpentCstAmount: 0n,
				maxEthBidPrice: 0n, maxCstBidPrice: 0n,
				enduranceChampionDuration: 0n, chronoWarriorDuration: 0n, flags: 0n,
			};
			this.rounds.set(key_, round_);
		}
		return round_;
	}

	// /**
	// @param {bigint} roundNum_
	// @param {string} bidderAddress_ Lowercase.
	// */
	// getBidderInfo(roundNum_, bidderAddress_) {
	// 	const round_ = this.rounds.get(roundNum_.toString());
	// 	const info_ = round_?.biddersInfo.get(bidderAddress_.toLowerCase());
	// 	return info_ ?? { totalSpentEthAmount: 0n, totalSpentCstAmount: 0n, lastBidTimeStamp: 0n };
	// }

	/** Mirrors the generated `biddersInfo` getter. */
	biddersInfo(roundNum_, bidderAddress_) {
		const round_ = this.rounds.get(roundNum_.toString());
		const info_ = round_?.biddersInfo.get(bidderAddress_.toLowerCase());
		return info_ ?? { totalSpentEthAmount: 0n, totalSpentCstAmount: 0n, lastBidTimeStamp: 0n };
	}

	_bidderInfoForUpdate(bidderAddress_) {
		const round_ = this._currentRound();
		const key_ = bidderAddress_.toLowerCase();
		let info_ = round_.biddersInfo.get(key_);
		if (info_ === undefined) {
			info_ = { totalSpentEthAmount: 0n, totalSpentCstAmount: 0n, lastBidTimeStamp: 0n };
			round_.biddersInfo.set(key_, info_);
		}
		return info_;
	}

	// /** Number of bids in the given round. */
	// getTotalNumBids(roundNum_) {
	// 	return BigInt(this.rounds.get(roundNum_.toString())?.bidderAddresses.length ?? 0);
	// }

	/** Mirrors the scalar fields returned by the generated `roundStats` getter. */
	roundStats(roundNum_) {
		const round_ = this.rounds.get(roundNum_.toString());
		return {
			numBids: BigInt(round_?.bidderAddresses.length ?? 0),
			numCstBids: round_?.numCstBids ?? 0n,
			totalSpentEthAmount: round_?.totalSpentEthAmount ?? 0n,
			totalSpentCstAmount: round_?.totalSpentCstAmount ?? 0n,
			maxEthBidPrice: round_?.maxEthBidPrice ?? 0n,
			maxCstBidPrice: round_?.maxCstBidPrice ?? 0n,
			enduranceChampionDuration: round_?.enduranceChampionDuration ?? 0n,
			chronoWarriorDuration: round_?.chronoWarriorDuration ?? 0n,
			flags: round_?.flags ?? 0n,
		};
	}

	getBidderAddresses(roundNum_) {
		return this.rounds.get(roundNum_.toString())?.bidderAddresses ?? [];
	}

	getBidRaffleCumulativeWeights(roundNum_) {
		return this.rounds.get(roundNum_.toString())?.bidRaffleCumulativeWeights ?? [];
	}

	_appendBidRaffleWeight(bidRaffleWeight_) {
		const round_ = this._currentRound();
		const cumulativeWeights_ = round_.bidRaffleCumulativeWeights;
		while (cumulativeWeights_.length < round_.bidderAddresses.length) {
			cumulativeWeights_.push(0n);
		}
		cumulativeWeights_.push((cumulativeWeights_.at(-1) ?? 0n) + bidRaffleWeight_);
	}

	// #endregion
	// #region Price / reward views (exact mirrors of on-chain getters)

	/** `uint256(int256(-1))` for chain comparisons. */
	chronoWarriorDurationUint() {
		return int256ToUint256(this.chronoWarriorDuration);
	}

	/** Whether the active code uses V1's fixed bid CST reward and divisor-based CST Dutch auction. */
	isV1Like() {
		return this.version === 1;
	}

	/** Mirrors `getMainPrizeTimeIncrement`. */
	getMainPrizeTimeIncrement() {
		return this.mainPrizeTimeIncrementInMicroSeconds / c.MICROSECONDS_PER_SECOND;
	}

	/** Mirrors `getInitialDurationUntilMainPrize`. */
	getInitialDurationUntilMainPrize() {
		return this.mainPrizeTimeIncrementInMicroSeconds / this.initialDurationUntilMainPrizeDivisor;
	}

	/** Mirrors `_getEthDutchAuctionDuration`. */
	getEthDutchAuctionDuration() {
		return this.mainPrizeTimeIncrementInMicroSeconds / this.ethDutchAuctionDurationDivisor;
	}

	/**
	Mirrors `getNextEthBidPriceAdvanced(0)` evaluated at block timestamp `ts_` (V3 wraps the V2 price
	with the late bid premium).
	The contract body is `unchecked`; the fuzz model treats any wrap in this pricing path as a bug unless
	a caller explicitly marks the operation as an accepted owner-adversarial scenario.
	*/
	getNextEthBidPrice(ts_) {
		return this.addLateBidPremiumIfNeeded(this.getNextEthBidPriceBase(ts_), ts_);
	}

	/** ETH bid price without the late bid premium at block timestamp `ts_`. */
	getNextEthBidPriceBase(ts_) {
		if (this.lastBidderAddress !== hre.ethers.ZeroAddress) {
			return this.nextEthBidPrice;
		}
		if (this.roundNum === 0n) {
			return c.FIRST_ROUND_INITIAL_ETH_BID_PRICE;
		}
		const price_ = this.ethDutchAuctionBeginningBidPrice;
		expect(price_, "ETH Dutch auction beginning bid price").to.be.greaterThan(0n);
		const elapsed_ = ts_ - this.roundActivationTime;
		if (elapsed_ <= 0n) {
			return price_;
		}
		const endingPrice_ = u256(price_ / this.ethDutchAuctionEndingBidPriceDivisor + 1n);
		const duration_ = this.getEthDutchAuctionDuration();
		if (elapsed_ < duration_) {
			const diff_ = u256(price_ - endingPrice_);
			return u256(price_ - u256(diff_ * elapsed_) / duration_);
		}
		return endingPrice_;
	}

	/** Mirrors V3 `getRoundLateBidDuration`. */
	getRoundLateBidDuration() {
		return this.mainPrizeTimeIncrementInMicroSeconds / this.roundLateBidDurationDivisor;
	}

	/**
	Mirrors V3 `_addRoundLateBidPricePremiumAmountIfNeeded` evaluated at block timestamp `ts_`.
	On V1/V2 (or with no bid in the round) returns `bidPrice_` unchanged.
	@param {bigint} bidPrice_
	@param {bigint} ts_
	@param {bigint} [mainPrizeTimeOverride_] Overrides `this.mainPrizeTime` (used by the burst price ladder).
	*/
	addLateBidPremiumIfNeeded(bidPrice_, ts_, mainPrizeTimeOverride_) {
		if (this.version < 3 || this.lastBidderAddress === hre.ethers.ZeroAddress) {
			return bidPrice_;
		}
		const roundLateBidDuration_ = this.getRoundLateBidDuration();
		const durationUntilMainPrize_ = (mainPrizeTimeOverride_ ?? this.mainPrizeTime) - ts_;
		let roundLateBidElapsedDuration_ = roundLateBidDuration_ - durationUntilMainPrize_;
		if (roundLateBidElapsedDuration_ <= 0n) {
			return bidPrice_;
		}
		if (durationUntilMainPrize_ < 0n) {
			roundLateBidElapsedDuration_ = roundLateBidDuration_;
		}
		// The contract body is `unchecked`, but the admin action keeps the premium parameters within
		// ranges where nothing wraps, so a wrap here is a harness/model failure.
		const premiumAmount_ = u256(
			u256(
				u256(roundLateBidElapsedDuration_ * this.roundLateBidPricePremiumAmountBaseMultiplier / this.mainPrizeTimeIncrementInMicroSeconds) **
					this.roundLateBidPricePremiumAmountExponent
			) * bidPrice_
		) >> (this.roundLateBidPricePremiumAmountExponent * c.ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_RESOLUTION_EXPONENT);
		return u256(bidPrice_ + premiumAmount_);
	}

	/**
	Exact prices for `count_` consecutive ETH bids in one block at timestamp `ts_`.
	Each bid increases the base price (`nextEthBidPrice = base + base / div + 1`) and extends the deadline
	before the next bid's premium is calculated.
	Does not mutate the model.
	@returns {bigint[]}
	*/
	planEthBidPriceLadder(ts_, count_) {
		const prices_ = [];
		let base_ = this.getNextEthBidPriceBase(ts_);
		let mainPrizeTime_ = this.mainPrizeTime;
		for (let index_ = 0; index_ < count_; ++ index_) {
			const price_ = this.addLateBidPremiumIfNeeded(base_, ts_, mainPrizeTime_);
			prices_.push(price_);
			base_ = tryIncreaseValueExponentially(base_, this.ethBidPriceIncreaseDivisor) + 1n;
			// All burst bids are non-first bids, so `_extendMainPrizeTime` runs for each of them.
			mainPrizeTime_ = this._getExtendedMainPrizeTime(mainPrizeTime_, ts_);
		}
		return prices_;
	}

	/** Mirrors `getEthPlusRandomWalkNftBidPrice` (contract body is `unchecked`). */
	getEthPlusRandomWalkNftBidPrice(ethBidPrice_) {
		return u256(ethBidPrice_ + (c.RANDOM_WALK_NFT_BID_PRICE_DIVISOR - 1n)) / c.RANDOM_WALK_NFT_BID_PRICE_DIVISOR;
	}

	/**
	CST Dutch auction total duration (V1: derived; V2: stored; V3: derived from
	the beginning price and `cstBidPriceDeclineMultiplier`).
	*/
	getCstDutchAuctionDuration() {
		if (this.isV1Like()) {
			return this.mainPrizeTimeIncrementInMicroSeconds / this.cstDutchAuctionDurationDivisor;
		}
		if (this.version >= 3) {
			const beginningPrice_ =
				(this.lastCstBidderAddress === hre.ethers.ZeroAddress) ?
				this.nextRoundFirstCstDutchAuctionBeginningBidPrice :
				this.cstDutchAuctionBeginningBidPrice;
			return u256(beginningPrice_ + (this.cstBidPriceDeclineMultiplier - 1n)) / this.cstBidPriceDeclineMultiplier;
		}
		return this.cstDutchAuctionDuration;
	}

	/**
	Mirrors `getNextCstBidPriceAdvanced(0)` evaluated at block timestamp `ts_` (V3 wraps its linear price
	with the late bid premium).
	*/
	getNextCstBidPrice(ts_) {
		return this.addLateBidPremiumIfNeeded(this.getNextCstBidPriceBase(ts_), ts_);
	}

	/** Mirrors the premium-free CST bid price evaluated at block timestamp `ts_`. */
	getNextCstBidPriceBase(ts_) {
		const beginningPrice_ =
			(this.lastCstBidderAddress === hre.ethers.ZeroAddress) ?
			this.nextRoundFirstCstDutchAuctionBeginningBidPrice :
			this.cstDutchAuctionBeginningBidPrice;
		const elapsed_ = ts_ - this.cstDutchAuctionBeginningTimeStamp;
		if (this.version >= 3) {
			const price_ = beginningPrice_ - elapsed_ * this.cstBidPriceDeclineMultiplier;
			return (price_ <= 0n) ? 0n : price_;
		}
		const duration_ = this.getCstDutchAuctionDuration();
		const remaining_ = duration_ - elapsed_;
		if (remaining_ <= 0n) {
			return 0n;
		}
		// Contract body is `unchecked`: the product wraps mod 2^256 before the division.
		return u256(beginningPrice_ * remaining_) / duration_;
	}

	/**
	Mirrors `getBidCstRewardAmountAdvanced(0)` evaluated at block timestamp `ts_`:
	V2's sqrt formula, or V3's linear formula. Before the first V3 bid, the getter uses
	the zero address bidder record's timestamp zero.
	*/
	getBidCstRewardAmount(ts_) {
		if (this.isV1Like()) {
			return this.bidCstRewardAmount;
		}
		const lastBidTimeStamp_ =
			(this.lastBidderAddress === hre.ethers.ZeroAddress) ?
			((this.version >= 3) ? 0n : this.roundActivationTime) :
			// this.getBidderInfo(this.roundNum, this.lastBidderAddress).lastBidTimeStamp;
			this.biddersInfo(this.roundNum, this.lastBidderAddress).lastBidTimeStamp;
		const elapsed_ = ts_ - lastBidTimeStamp_;
		if (elapsed_ <= 0n) {
			return 0n;
		}
		if (this.version >= 3) {
			// Contract body is `unchecked`: the product wraps mod 2^256 before the division.
			return u256(elapsed_ * this.bidCstRewardAmountMultiplier) / this.mainPrizeTimeIncrementInMicroSeconds;
		}
		// Contract body is `unchecked`: the product wraps mod 2^256 before the division.
		const radicand_ = u256(elapsed_ * this.bidCstRewardAmountMultiplier) / this.mainPrizeTimeIncrementInMicroSeconds;
		return sqrtFloor(radicand_);
	}

	/**
	Mirrors bid CST reward minting before `_bidCommon` updates `lastBidderAddress`.
	On V1/V2 the whole reward goes to the new bidder. In V3+ the whole reward goes to
	the previous bidder, and the first bid mints nothing.
	@param {bigint} totalRewardAmount_ The total reward, as returned by `getBidCstRewardAmount`.
	@returns {{lastBidderAddress: string | null, lastBidderAmount: bigint, newBidderAmount: bigint}}
	`lastBidderAddress` is `null` if no share is minted to a previous bidder.
	*/
	getBidCstRewardSplit(totalRewardAmount_) {
		if (this.version < 3) {
			return { lastBidderAddress: null, lastBidderAmount: 0n, newBidderAmount: totalRewardAmount_ };
		}
		if (this.lastBidderAddress === hre.ethers.ZeroAddress || totalRewardAmount_ <= 0n) {
			return { lastBidderAddress: null, lastBidderAmount: 0n, newBidderAmount: 0n };
		}
		return { lastBidderAddress: this.lastBidderAddress, lastBidderAmount: totalRewardAmount_, newBidderAmount: 0n };
	}

	/**
	Mirrors `tryGetCurrentChampions` evaluated at block timestamp `ts_`.
	@returns {{enduranceChampionAddress: string, enduranceChampionDuration: bigint, chronoWarriorAddress: string, chronoWarriorDuration: bigint}}
	*/
	tryGetCurrentChampions(ts_) {
		if (this.lastBidderAddress === hre.ethers.ZeroAddress) {
			return {
				enduranceChampionAddress: hre.ethers.ZeroAddress,
				enduranceChampionDuration: 0n,
				chronoWarriorAddress: hre.ethers.ZeroAddress,
				chronoWarriorDuration: 0n,
			};
		}
		let endurance_ = this.enduranceChampionAddress;
		let enduranceStart_ = this.enduranceChampionStartTimeStamp;
		let enduranceDuration_ = this.enduranceChampionDuration;
		let prevEnduranceDuration_ = this.prevEnduranceChampionDuration;
		let chrono_ = this.chronoWarriorAddress;
		let chronoDuration_ = this.chronoWarriorDuration;
		// const lastBidTs_ = this.getBidderInfo(this.roundNum, this.lastBidderAddress).lastBidTimeStamp;
		const lastBidTs_ = this.biddersInfo(this.roundNum, this.lastBidderAddress).lastBidTimeStamp;
		const lastBidDuration_ = ts_ - lastBidTs_;
		if (endurance_ === hre.ethers.ZeroAddress) {
			endurance_ = this.lastBidderAddress;
			enduranceStart_ = lastBidTs_;
			enduranceDuration_ = lastBidDuration_;
		} else if (lastBidDuration_ > enduranceDuration_) {
			{
				const chronoEnd_ = lastBidTs_ + enduranceDuration_;
				const chronoStart_ = enduranceStart_ + prevEnduranceDuration_;
				const dur_ = chronoEnd_ - chronoStart_;
				if (dur_ > chronoDuration_) {
					chrono_ = endurance_;
					chronoDuration_ = dur_;
				}
			}
			prevEnduranceDuration_ = enduranceDuration_;
			endurance_ = this.lastBidderAddress;
			enduranceStart_ = lastBidTs_;
			enduranceDuration_ = lastBidDuration_;
		}
		{
			const chronoStart_ = enduranceStart_ + prevEnduranceDuration_;
			const dur_ = ts_ - chronoStart_;
			if (dur_ > chronoDuration_) {
				chrono_ = endurance_;
				chronoDuration_ = dur_;
			}
		}
		return {
			enduranceChampionAddress: endurance_,
			enduranceChampionDuration: enduranceDuration_,
			chronoWarriorAddress: chrono_,
			chronoWarriorDuration: int256ToUint256(chronoDuration_),
		};
	}

	// #endregion
	// #region Champion state transitions (exact mirrors of `BidStatistics`)

	/** Mirrors `_updateChampionsIfNeeded` (requires `lastBidderAddress != 0`). */
	_updateChampionsIfNeeded(ts_) {
		// const lastBidTs_ = this.getBidderInfo(this.roundNum, this.lastBidderAddress).lastBidTimeStamp;
		const lastBidTs_ = this.biddersInfo(this.roundNum, this.lastBidderAddress).lastBidTimeStamp;
		const lastBidDuration_ = ts_ - lastBidTs_;
		if (this.enduranceChampionAddress === hre.ethers.ZeroAddress) {
			this.enduranceChampionAddress = this.lastBidderAddress;
			this.enduranceChampionBidIndex = this._currentRound().bidderAddresses.length - 1;
			this.enduranceChampionStartTimeStamp = lastBidTs_;
			this.enduranceChampionDuration = lastBidDuration_;
		} else if (lastBidDuration_ > this.enduranceChampionDuration) {
			this._updateChronoWarriorIfNeeded(lastBidTs_ + this.enduranceChampionDuration);
			this.prevEnduranceChampionDuration = this.enduranceChampionDuration;
			this.enduranceChampionAddress = this.lastBidderAddress;
			this.enduranceChampionBidIndex = this._currentRound().bidderAddresses.length - 1;
			this.enduranceChampionStartTimeStamp = lastBidTs_;
			this.enduranceChampionDuration = lastBidDuration_;
		}
	}

	/** Mirrors `_updateChronoWarriorIfNeeded`. */
	_updateChronoWarriorIfNeeded(chronoEndTimeStamp_) {
		const chronoStart_ = this.enduranceChampionStartTimeStamp + this.prevEnduranceChampionDuration;
		const chronoDuration_ = chronoEndTimeStamp_ - chronoStart_;
		if (chronoDuration_ > this.chronoWarriorDuration) {
			this.chronoWarriorAddress = this.enduranceChampionAddress;
			this.chronoWarriorBidIndex = this.enduranceChampionBidIndex;
			this.chronoWarriorDuration = chronoDuration_;
		}
	}

	// #endregion
	// #region Bid application

	/**
	Mirrors `_extendMainPrizeTime` without changing the model.
	Comment-202606175 applies.
	*/
	_getExtendedMainPrizeTime(mainPrizeTime_, ts_) {
		const base_ = (this.version === 2 || this.version === 3) ? mainPrizeTime_ : maxBigInt(mainPrizeTime_, ts_);
		return base_ + this.getMainPrizeTimeIncrement();
	}

	/** Mirrors `_bidCommon` (after bid-type-specific logic). */
	_bidCommon(bidderAddress_, ts_) {
		const isFirstBid_ = this.lastBidderAddress === hre.ethers.ZeroAddress;
		if (isFirstBid_) {
			this.cstDutchAuctionBeginningTimeStamp = ts_;
			this.mainPrizeTime = ts_ + this.getInitialDurationUntilMainPrize();
		} else {
			this._updateChampionsIfNeeded(ts_);
			this.mainPrizeTime = this._getExtendedMainPrizeTime(this.mainPrizeTime, ts_);
		}
		this.lastBidderAddress = bidderAddress_.toLowerCase();
		const round_ = this._currentRound();
		round_.bidderAddresses.push(bidderAddress_.toLowerCase());
		this._bidderInfoForUpdate(bidderAddress_).lastBidTimeStamp = ts_;
		return isFirstBid_;
	}

	/**
	Plans an ETH bid without mutating state.
	@param {bigint} ts_ Planned block timestamp.
	@param {bigint} msgValue_
	@param {bigint} gasPrice_ Exact tx gas price (the engine sends bids with an explicit legacy gas price).
	@param {bigint | null} randomWalkNftId_ `null` for a plain ETH bid.
	@returns Expected outcome (does not validate revert conditions; callers pre-check applicability).
	*/
	planEthBid(ts_, msgValue_, gasPrice_, randomWalkNftId_) {
		const ethBidPriceBase_ = this.getNextEthBidPriceBase(ts_);
		const ethBidPrice_ = this.addLateBidPremiumIfNeeded(ethBidPriceBase_, ts_);
		const reward_ =
			(this.version >= 3 && this.lastBidderAddress === hre.ethers.ZeroAddress) ?
			0n :
			this.getBidCstRewardAmount(ts_);
		const rewardSplit_ = this.getBidCstRewardSplit(reward_);
		const basePaidPrice_ = (randomWalkNftId_ === null) ? ethBidPrice_ : this.getEthPlusRandomWalkNftBidPrice(ethBidPrice_);
		// `paidEthPrice_` is the value the contract records (BidPlaced event + `totalSpentEthAmount`);
		// `netEthPaid_` is the ETH the bidder actually loses (== what the game keeps).
		let paidEthPrice_ = basePaidPrice_;
		let netEthPaid_ = basePaidPrice_;
		let refundAmount_ = 0n;
		let swallowed_ = false;
		const overpaid_ = msgValue_ - basePaidPrice_;
		if (overpaid_ > 0n) {
			// // Comment-202607014 applies.
			// const swallowLimit_ =
			// 	(gasPrice_ > 0n) ?
			// 	(this.ethBidRefundAmountInGasToSwallowMaxLimit * gasPrice_) :
			// 	MAX_UINT256;

			const swallowLimit_ = this.ethBidRefundAmountInGasToSwallowMaxLimit * gasPrice_;
			if (overpaid_ <= swallowLimit_) {
				swallowed_ = true;
				// The swallowed overpay is kept by the game (never refunded), so the bidder loses `msg.value`.
				netEthPaid_ = msgValue_;
				paidEthPrice_ = msgValue_;
			} else {
				refundAmount_ = overpaid_;
			}
		}
		return { ethBidPriceBase: ethBidPriceBase_, ethBidPrice: ethBidPrice_, paidEthPrice: paidEthPrice_, netEthPaid: netEthPaid_, refundAmount: refundAmount_, swallowed: swallowed_, insufficient: overpaid_ < 0n, bidCstRewardAmount: reward_, bidCstRewardSplit: rewardSplit_ };
	}

	/**
	Applies a successful ETH bid (mirrors `_bidWithEth`).
	@returns Same expectations as `planEthBid` plus V2 `newCstDutchAuctionDuration`.
	*/
	applyEthBid(bidderAddress_, ts_, msgValue_, gasPrice_, randomWalkNftId_) {
		const plan_ = this.planEthBid(ts_, msgValue_, gasPrice_, randomWalkNftId_);
		expect(plan_.insufficient, "model: applying an insufficient ETH bid").to.equal(false);
		if (randomWalkNftId_ !== null) {
			this.usedRandomWalkNfts.add(randomWalkNftId_.toString());
		}
		this._bidderInfoForUpdate(bidderAddress_).totalSpentEthAmount += plan_.paidEthPrice;

		// In V4, keep calculating the expected price independently of the stored raffle weights.
		if (this.lastBidderAddress === hre.ethers.ZeroAddress) {
			this.ethDutchAuctionBeginningBidPrice = plan_.ethBidPriceBase * c.ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER;
		}

		this.nextEthBidPrice = tryIncreaseValueExponentially(plan_.ethBidPriceBase, this.ethBidPriceIncreaseDivisor) + 1n;
		let newCstDutchAuctionDuration_ = null;
		let newCstBidPriceDeclineMultiplier_ = null;
		if (this.version >= 3) {
			const increasedCstBidPriceDeclineMultiplier_ =
				tryIncreaseValueExponentially(this.cstBidPriceDeclineMultiplier, this.cstBidPriceDeclineMultiplierChangeDivisor);
			const cstDutchAuctionBeginningBidPrice_ =
				(this.lastCstBidderAddress === hre.ethers.ZeroAddress) ?
				this.nextRoundFirstCstDutchAuctionBeginningBidPrice :
				this.cstDutchAuctionBeginningBidPrice;
			newCstBidPriceDeclineMultiplier_ =
				(increasedCstBidPriceDeclineMultiplier_ * c.CST_DUTCH_AUCTION_DURATION_MIN_LIMIT <= cstDutchAuctionBeginningBidPrice_) ?
				increasedCstBidPriceDeclineMultiplier_ :
				this.cstBidPriceDeclineMultiplier;
			this.cstBidPriceDeclineMultiplier = newCstBidPriceDeclineMultiplier_;
		} else if (this.version >= 2) {
			newCstDutchAuctionDuration_ =
				tryReduceValueExponentially(this.cstDutchAuctionDuration, this.cstDutchAuctionDurationChangeDivisor);
			this.cstDutchAuctionDuration = newCstDutchAuctionDuration_;
		}
		if (this.version >= 3) {
			this._appendBidRaffleWeight(plan_.ethBidPriceBase);
			const round_ = this._currentRound();
			round_.totalSpentEthAmount += plan_.paidEthPrice;
			round_.maxEthBidPrice = maxBigInt(round_.maxEthBidPrice, plan_.paidEthPrice);
		}
		this._bidCommon(bidderAddress_, ts_);
		return {
			...plan_,
			newCstDutchAuctionDuration: newCstDutchAuctionDuration_,
			newCstBidPriceDeclineMultiplier: newCstBidPriceDeclineMultiplier_,
			mainPrizeTime: this.mainPrizeTime,
			bidRaffleCumulativeWeight: this._currentRound().bidRaffleCumulativeWeights.at(-1) ?? null,
		};
	}

	/**
	Applies a successful CST bid (mirrors `_bidWithCst`).
	@returns {{paidCstPrice: bigint, bidCstRewardAmount: bigint, newCstDutchAuctionDuration: bigint | null, mainPrizeTime: bigint}}
	*/
	applyCstBid(bidderAddress_, ts_) {
		expect(
			this.version < 3 || this.lastBidderAddress !== hre.ethers.ZeroAddress,
			"model: applying a first-in-round CST bid"
		).to.equal(true);
		const cstBidPriceBase_ = this.getNextCstBidPriceBase(ts_);
		const paidCstPrice_ = this.addLateBidPremiumIfNeeded(cstBidPriceBase_, ts_);
		const reward_ = this.getBidCstRewardAmount(ts_);
		const rewardSplit_ = this.getBidCstRewardSplit(reward_);
		if (this.version >= 3) {
			const bidRaffleWeight_ = this.getNextEthBidPriceBase(ts_);
			this._appendBidRaffleWeight(bidRaffleWeight_);
			const round_ = this._currentRound();
			++ round_.numCstBids;
			round_.totalSpentCstAmount += paidCstPrice_;
			round_.maxCstBidPrice = maxBigInt(round_.maxCstBidPrice, paidCstPrice_);
		}
		this._bidderInfoForUpdate(bidderAddress_).totalSpentCstAmount += paidCstPrice_;
		this.cstDutchAuctionBeginningTimeStamp = ts_;
		let newCstBidPriceDeclineMultiplier_ = null;
		let beginningBidPriceMinLimit_ = this.cstDutchAuctionBeginningBidPriceMinLimit;
		if (this.version >= 3) {
			newCstBidPriceDeclineMultiplier_ =
				tryReduceValueExponentially(this.cstBidPriceDeclineMultiplier, this.cstBidPriceDeclineMultiplierChangeDivisor);
			this.cstBidPriceDeclineMultiplier = newCstBidPriceDeclineMultiplier_;
			beginningBidPriceMinLimit_ = maxBigInt(
				beginningBidPriceMinLimit_,
				newCstBidPriceDeclineMultiplier_ * c.CST_DUTCH_AUCTION_DURATION_MIN_LIMIT
			);
		}
		const newBeginningBidPrice_ =
			maxBigInt(cstBidPriceBase_ * c.CST_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER, beginningBidPriceMinLimit_);
		this.cstDutchAuctionBeginningBidPrice = newBeginningBidPrice_;
		if (this.lastCstBidderAddress === hre.ethers.ZeroAddress) {
			this.nextRoundFirstCstDutchAuctionBeginningBidPrice = newBeginningBidPrice_;
		}
		this.lastCstBidderAddress = bidderAddress_.toLowerCase();
		let newCstDutchAuctionDuration_ = null;
		if (this.version === 2) {
			newCstDutchAuctionDuration_ = tryIncreaseValueExponentially(this.cstDutchAuctionDuration, this.cstDutchAuctionDurationChangeDivisor);
			this.cstDutchAuctionDuration = newCstDutchAuctionDuration_;
		}
		this._bidCommon(bidderAddress_, ts_);
		return {
			paidCstPrice: paidCstPrice_,
			bidCstRewardAmount: reward_,
			bidCstRewardSplit: rewardSplit_,
			newCstDutchAuctionDuration: newCstDutchAuctionDuration_,
			newCstBidPriceDeclineMultiplier: newCstBidPriceDeclineMultiplier_,
			mainPrizeTime: this.mainPrizeTime,
			bidRaffleCumulativeWeight: this._currentRound().bidRaffleCumulativeWeights.at(-1) ?? null,
		};
	}

	// #endregion
	// #region Claim application

	/**
	Whether `claimerAddress_` may claim at `ts_`, and the exact expected error if not.
	@returns {{ok: boolean, errorName?: string}}
	*/
	checkClaimAuthorization(claimerAddress_, ts_) {
		if (claimerAddress_.toLowerCase() === this.lastBidderAddress && this.lastBidderAddress !== hre.ethers.ZeroAddress) {
			if (ts_ < this.mainPrizeTime) {
				return { ok: false, errorName: "MainPrizeEarlyClaim" };
			}
			return { ok: true };
		}
		if (this.lastBidderAddress === hre.ethers.ZeroAddress) {
			return { ok: false, errorName: "NoBidsPlacedInCurrentRound" };
		}
		const durationUntilPermitted_ = (this.mainPrizeTime - ts_) + this.timeoutDurationToClaimMainPrize;
		if (durationUntilPermitted_ > 0n) {
			return { ok: false, errorName: "MainPrizeClaimDenied" };
		}
		return { ok: true };
	}

	/**
	Applies a successful `claimMainPrize` and returns the exact expected prize breakdown.
	Raffle winner identities are random on-chain; only counts/amounts/membership are predicted.
	@param {string} claimerAddress_
	@param {bigint} ts_ Claim block timestamp.
	@param {bigint} gameEthBalance_ Game ETH balance just before the claim transaction.
	@param {bigint} numStakedCosmicSignatureNfts_
	@param {bigint} numStakedRandomWalkNfts_
	*/
	applyClaim(claimerAddress_, ts_, gameEthBalance_, numStakedCosmicSignatureNfts_, numStakedRandomWalkNfts_) {
		const claimer_ = claimerAddress_.toLowerCase();

		// Champion finalization (mirrors `claimMainPrize` pre-distribution updates).
		this._updateChampionsIfNeeded(ts_);
		this._updateChronoWarriorIfNeeded(ts_);

		if (this.version >= 3) {
			const round_ = this._currentRound();
			round_.enduranceChampionDuration = this.enduranceChampionDuration;
			round_.chronoWarriorDuration = int256ToUint256(this.chronoWarriorDuration);

			// Compare individual bids, so two winning bids from the same wallet do not set the flag.
			expect(this.enduranceChampionBidIndex, "model: missing final Endurance Champion bid").to.not.equal(null);
			expect(this.chronoWarriorBidIndex, "model: missing final Chrono-Warrior bid").to.not.equal(null);
			round_.flags = (this.enduranceChampionBidIndex === this.chronoWarriorBidIndex) ?
				c.SAME_BID_EARNED_ENDURANCE_CHAMPION_AND_CHRONO_WARRIOR_TITLES : 0n;
		}

		const mainEthPrizeAmount_ = gameEthBalance_ * this.mainEthPrizeAmountPercentage / 100n;
		const chronoWarriorEthPrizeAmount_ = gameEthBalance_ * this.chronoWarriorEthPrizeAmountPercentage / 100n;
		const charityEthDonationAmount_ = gameEthBalance_ * this.charityEthDonationAmountPercentage / 100n;
		const stakingTotalEthRewardAmount_ = gameEthBalance_ * this.cosmicSignatureNftStakingTotalEthRewardAmountPercentage / 100n;
		const raffleTotalEthPrizeAmount_ = gameEthBalance_ * this.raffleTotalEthPrizeAmountForBiddersPercentage / 100n;
		const raffleEthPrizeAmountPerBidder_ = raffleTotalEthPrizeAmount_ / this.numRaffleEthPrizesForBidders;
		const ethDepositsTotalAmount_ = chronoWarriorEthPrizeAmount_ + raffleEthPrizeAmountPerBidder_ * this.numRaffleEthPrizesForBidders;
		const stakingDepositSucceeds_ = numStakedCosmicSignatureNfts_ > 0n;
		const numLuckyStakers_ = (numStakedRandomWalkNfts_ > 0n) ? this.numRaffleCosmicSignatureNftsForRandomWalkNftStakers : 0n;
		const hasLastCstBidder_ = this.lastCstBidderAddress !== hre.ethers.ZeroAddress;
		// Counts the CST prize entries in Comment-202606011, excluding the marketing wallet.
		const numCstPrizeMints_ = 1n + (hasLastCstBidder_ ? 1n : 0n) + 2n + this.numRaffleCosmicSignatureNftsForBidders + numLuckyStakers_;
		// Comment-202511104: before V3, one CS NFT per CST prize mint; in V3+, the main prize beneficiary
		// receives `mainPrizeNumCosmicSignatureNfts` CS NFTs instead of 1.
		const mainPrizeNumCosmicSignatureNfts_ = (this.version >= 3) ? this.mainPrizeNumCosmicSignatureNfts : 1n;
		const numNftMints_ = numCstPrizeMints_ + (mainPrizeNumCosmicSignatureNfts_ - 1n);

		const breakdown_ = {
			roundNum: this.roundNum,
			claimerAddress: claimer_,
			mainEthPrizeAmount: mainEthPrizeAmount_,
			chronoWarriorEthPrizeAmount: chronoWarriorEthPrizeAmount_,
			charityEthDonationAmount: charityEthDonationAmount_,
			stakingTotalEthRewardAmount: stakingTotalEthRewardAmount_,
			stakingDepositSucceeds: stakingDepositSucceeds_,
			raffleEthPrizeAmountPerBidder: raffleEthPrizeAmountPerBidder_,
			ethDepositsTotalAmount: ethDepositsTotalAmount_,
			numLuckyStakers: numLuckyStakers_,
			hasLastCstBidder: hasLastCstBidder_,
			lastCstBidderAddress: this.lastCstBidderAddress,
			enduranceChampionAddress: this.enduranceChampionAddress,
			chronoWarriorAddress: this.chronoWarriorAddress,
			numCstPrizeMints: numCstPrizeMints_,
			mainPrizeNumCosmicSignatureNfts: mainPrizeNumCosmicSignatureNfts_,
			numNftMints: numNftMints_,
			cstPrizeAmount: this.cstPrizeAmount,
			marketingWalletCstContributionAmount: this.marketingWalletCstContributionAmount,
			numRaffleEthPrizesForBidders: this.numRaffleEthPrizesForBidders,
			numRaffleCosmicSignatureNftsForBidders: this.numRaffleCosmicSignatureNftsForBidders,
			bidderAddresses: this.getBidderAddresses(this.roundNum),
		};

		// `_prepareNextRound`.
		this.lastBidderAddress = hre.ethers.ZeroAddress;
		this.lastCstBidderAddress = hre.ethers.ZeroAddress;
		this.enduranceChampionAddress = hre.ethers.ZeroAddress;
		this.enduranceChampionBidIndex = null;
		this.prevEnduranceChampionDuration = 0n;
		this.chronoWarriorAddress = hre.ethers.ZeroAddress;
		this.chronoWarriorBidIndex = null;
		this.chronoWarriorDuration = -1n;
		this.roundNum += 1n;
		this.mainPrizeTimeIncrementInMicroSeconds =
			tryIncreaseValueExponentially(this.mainPrizeTimeIncrementInMicroSeconds, this.mainPrizeTimeIncrementIncreaseDivisor);
		// Comment-202606235: V2+ intentionally accepts this owner-adversarial wrap so a bad delay cannot brick claims.
		this.roundActivationTime = u256(
			ts_ + this.delayDurationBeforeRoundActivation,
			"roundActivationTime owner-delay update",
			this.version >= 2
		);

		return breakdown_;
	}

	// #endregion
	// #region Admin / upgrade application

	/**
	Mirrors `halveEthDutchAuctionEndingBidPrice` state changes (caller pre-validates conditions).
	@param {bigint} ts_
	*/
	applyHalveEthDutchAuctionEndingBidPrice(ts_) {
		const elapsed_ = ts_ - this.roundActivationTime;
		const duration_ = this.getEthDutchAuctionDuration();
		expect(elapsed_ > duration_, "model: halveEthDutchAuctionEndingBidPrice called too early").to.equal(true);
		let newEndingBidPriceDivisor_ = this.ethDutchAuctionEndingBidPriceDivisor;
		const currentEthBidPrice_ = this.ethDutchAuctionBeginningBidPrice / newEndingBidPriceDivisor_ + 1n;
		newEndingBidPriceDivisor_ *= 2n;
		const endingBidPrice_ = this.ethDutchAuctionBeginningBidPrice / newEndingBidPriceDivisor_ + 1n;
		const numerator_ = (this.ethDutchAuctionBeginningBidPrice - currentEthBidPrice_) * this.mainPrizeTimeIncrementInMicroSeconds;
		const denominator_ = (this.ethDutchAuctionBeginningBidPrice - endingBidPrice_) * elapsed_;
		const newDurationDivisor_ = numerator_ / denominator_ + 1n;
		this.ethDutchAuctionDurationDivisor = newDurationDivisor_;
		this.ethDutchAuctionEndingBidPriceDivisor = newEndingBidPriceDivisor_;
		return { newDurationDivisor: newDurationDivisor_, newEndingBidPriceDivisor: newEndingBidPriceDivisor_ };
	}

	/** Applies the V2 `reinitialize` state changes (run as the upgrade call). */
	applyUpgradeToV2() {
		this.version = 2;
		this.cstDutchAuctionDuration = c.INITIAL_CST_DUTCH_AUCTION_DURATION;
		this.cstDutchAuctionDurationChangeDivisor = c.DEFAULT_CST_DUTCH_AUCTION_DURATION_CHANGE_DIVISOR;
		this.bidCstRewardAmountMultiplier = c.DEFAULT_BID_CST_REWARD_AMOUNT_RADICAND_MULTIPLIER;
		this.timeoutDurationToClaimMainPrize = c.DEFAULT_TIMEOUT_DURATION_TO_CLAIM_MAIN_PRIZE_V2;
		this.cstDutchAuctionDurationDivisor = 0n;
		this.bidCstRewardAmount = 0n;
	}

	/** Applies the V3 `reinitialize` state changes (run as the upgrade call). */
	applyUpgradeToV3() {
		this.version = 3;
		// V3 stops using the V2 auction-duration fields but leaves their storage values intact.
		this.cstDutchAuctionBeginningBidPriceMinLimit = c.DEFAULT_CST_DUTCH_AUCTION_BEGINNING_BID_PRICE_MIN_LIMIT_V3;
		this.cstBidPriceDeclineMultiplier = c.INITIAL_CST_BID_PRICE_DECLINE_MULTIPLIER;
		this.cstBidPriceDeclineMultiplierChangeDivisor = c.DEFAULT_CST_BID_PRICE_DECLINE_MULTIPLIER_CHANGE_DIVISOR;
		this.roundLateBidDurationDivisor = c.DEFAULT_ROUND_LATE_BID_DURATION_DIVISOR;
		this.roundLateBidPricePremiumAmountBaseMultiplier = c.DEFAULT_ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_BASE_MULTIPLIER;
		this.roundLateBidPricePremiumAmountExponent = c.DEFAULT_ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_EXPONENT;
		this.bidCstRewardAmountMultiplier = c.DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER;
		this.mainPrizeNumCosmicSignatureNfts = c.DEFAULT_MAIN_PRIZE_NUM_COSMIC_SIGNATURE_NFTS;
		this.mainEthPrizeAmountPercentage = c.DEFAULT_MAIN_ETH_PRIZE_AMOUNT_PERCENTAGE_V3;
		this.charityEthDonationAmountPercentage = c.DEFAULT_CHARITY_ETH_DONATION_AMOUNT_PERCENTAGE_V3;
		this.raffleTotalEthPrizeAmountForBiddersPercentage = c.DEFAULT_RAFFLE_TOTAL_ETH_PRIZE_AMOUNT_FOR_BIDDERS_PERCENTAGE_V3;
		this.cosmicSignatureNftStakingTotalEthRewardAmountPercentage = c.DEFAULT_COSMIC_SIGNATURE_NFT_STAKING_TOTAL_ETH_REWARD_AMOUNT_PERCENTAGE_V3;
		this.chronoWarriorEthPrizeAmountPercentage = c.DEFAULT_CHRONO_WARRIOR_ETH_PRIZE_AMOUNT_PERCENTAGE_V3;
	}

	// #endregion
}

// #endregion
// #region

module.exports = {
	GameModel,
};

// #endregion
