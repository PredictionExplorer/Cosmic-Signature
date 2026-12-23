// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

// #endregion
// #region

// // #enable_asserts // #disable_smtchecker import "hardhat/console.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";
import { ReentrancyGuardTransientUpgradeable } from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardTransientUpgradeable.sol";
import { OwnableUpgradeableWithReservedStorageGaps } from "./OwnableUpgradeableWithReservedStorageGaps.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { IERC721 } from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import { CosmicSignatureConstants } from "./libraries/CosmicSignatureConstants.sol";
import { CosmicSignatureErrors } from "./libraries/CosmicSignatureErrors.sol";
import { CosmicSignatureHelpers } from "./libraries/CosmicSignatureHelpers.sol";
import { BidRaffleWeightHelpers } from "./libraries/BidRaffleWeightHelpers.sol";
import { ICosmicSignatureToken } from "./interfaces/ICosmicSignatureToken.sol";
import { CosmicSignatureGameStorage } from "./CosmicSignatureGameStorage.sol";
import { BiddingCommon } from "./BiddingCommon.sol";
import { MainPrizeCommon } from "./MainPrizeCommon.sol";
import { BidStatistics } from "./BidStatistics.sol";
import { IBidding } from "./interfaces/IBidding.sol";

// #endregion
// #region

abstract contract Bidding is
	ReentrancyGuardTransientUpgradeable,
	OwnableUpgradeableWithReservedStorageGaps,
	CosmicSignatureGameStorage,
	BiddingCommon,
	MainPrizeCommon,
	BidStatistics,
	IBidding {
	// #region `receive`

	receive() external payable override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithEth((-1), "", 0);
	}

	// #endregion
	// #region `halveEthDutchAuctionEndingBidPrice`

	/// @dev
	/// Symbols Accessed Here:
	///    `onlyOwner`.
	///    // `CosmicSignatureErrors.EthDutchAuctionEndingBidPriceHalvingError`.
	///    `CosmicSignatureErrors.InvalidOperationInCurrentState`.
	///    // `roundActivationTime`.
	///    // `ethDutchAuctionDurationDivisor`.
	///    `ethDutchAuctionEndingBidPriceDivisor`.
	///    `mainPrizeTimeIncrementInMicroSeconds`.
	///    `_onlyNonFirstRound`.
	///       [Comment-202508134]
	///       Given Comment-202508094, this logic can't work on the very first bidding round.
	///       [/Comment-202508134]
	///     // `_onlyRoundIsInactive`
	///    `_onlyBeforeBidPlacedInRound`.
	///    `_setEthDutchAuctionDurationDivisor`.
	///    `_setEthDutchAuctionEndingBidPriceDivisor`.
	///    `_getEthDutchAuctionBeginningBidPrice`.
	///    `getEthDutchAuctionDurations`.
	function halveEthDutchAuctionEndingBidPrice() external override onlyOwner() _onlyNonFirstRound() /*_onlyRoundIsInactive()*/ _onlyBeforeBidPlacedInRound() {
		// Check out comments near this method declaration in `IBidding`.
		// It's possible to implement this logic in an external script, but it's more robust in a method.
		//
		// [Comment-202508102]
		// This method changes `ethDutchAuctionDurationDivisor` and `ethDutchAuctionEndingBidPriceDivisor`.
		// After the current bidding round ends, the contract owner must restore those parameters by calling respective setters.
		// [/Comment-202508102]
		//
		// [Comment-202508105]
		// In some way, this method resembles other contract parameter setters, however contrary to Comment-202411236,
		// it would be incorrect for the caller to set `roundActivationTime` to a point in the future before calling this method
		// because this method uses `roundActivationTime`. In fact, the validation near Comment-202508096 would fail
		// if `roundActivationTime` is in the future.
		// [/Comment-202508105]

		(uint256 ethDutchAuctionDuration_, int256 ethDutchAuctionElapsedDuration_) = getEthDutchAuctionDurations();
		// // #enable_asserts // #disable_smtchecker console.log("202508107", ethDutchAuctionDuration_, uint256(ethDutchAuctionElapsedDuration_));

		// [Comment-202508096]
		// Validating that the ETH Dutch auction has ended some duration ago.
		// The most correct requirement would be that the ETH bid price returned by `getNextEthBidPrice`
		// has reached its minimum in a past block.
		// This condition isn't necessarily a perfect substiturte for that in case a block spans multiple seconds, and that's OK.
		// [/Comment-202508096]
		if ( ! (ethDutchAuctionElapsedDuration_ > int256(ethDutchAuctionDuration_)) ) {
			revert CosmicSignatureErrors.InvalidOperationInCurrentState(/* "Too early." */);
		}

		uint256 ethDutchAuctionBeginningBidPrice_ = _getEthDutchAuctionBeginningBidPrice();
		uint256 newEthDutchAuctionEndingBidPriceDivisor_ = ethDutchAuctionEndingBidPriceDivisor;

		// This is what `_getNextEthBidPriceBaseAdvanced` returns when `ethDutchAuctionElapsedDuration_ >= ethDutchAuctionDuration_`.
		// We have validated a tighter condition near Comment-202508096.
		// Comment-202501301 applies.
		// Comment-202508103 applies.
		uint256 currentEthBidPrice_;
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			currentEthBidPrice_ = ethDutchAuctionBeginningBidPrice_ / newEthDutchAuctionEndingBidPriceDivisor_ + 1;
		}

		// [Comment-202508192]
		// Doubling this.
		// This can potentially overflow.
		// [/Comment-202508192]
		newEthDutchAuctionEndingBidPriceDivisor_ *= 2;

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// The new ETH Dutch auction ending bid price, which is approximately a half of `currentEthBidPrice_`.
			// Comment-202501301 applies.
			// Comment-202508103 applies.
			uint256 ethDutchAuctionEndingBidPrice_ = ethDutchAuctionBeginningBidPrice_ / newEthDutchAuctionEndingBidPriceDivisor_ + 1;

			// [Comment-202508191]
			// We need a formula to adjust `ethDutchAuctionDurationDivisor` so that
			// the value returned by `getNextEthBidPrice` leapped as little as possible.
			//
			// This is how `_getNextEthBidPriceBaseAdvanced` calculates the current base ETH bid price.
			// It needs to remain being approximately equal `currentEthBidPrice_`.
			//
			// ethDutchAuctionBeginningBidPrice_ -
			// (ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionEndingBidPrice_) * ethDutchAuctionElapsedDuration_ / ethDutchAuctionDuration_
			//
			// `ethDutchAuctionDuration_` will now increase due to `ethDutchAuctionDurationDivisor` declining.
			// As seen near Comment-202508099:
			// ethDutchAuctionDuration_ == mainPrizeTimeIncrementInMicroSeconds / newEthDutchAuctionDurationDivisor_
			//
			// Let's transform the equation to calculate `newEthDutchAuctionDurationDivisor_`.
			//
			// currentEthBidPrice_ ==
			// ethDutchAuctionBeginningBidPrice_ -
			// (ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionEndingBidPrice_) * ethDutchAuctionElapsedDuration_ / (mainPrizeTimeIncrementInMicroSeconds / newEthDutchAuctionDurationDivisor_)
			//
			// ethDutchAuctionBeginningBidPrice_ - currentEthBidPrice_ ==
			// (ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionEndingBidPrice_) * ethDutchAuctionElapsedDuration_ * newEthDutchAuctionDurationDivisor_ / mainPrizeTimeIncrementInMicroSeconds
			//
			// newEthDutchAuctionDurationDivisor_ ==
			// (ethDutchAuctionBeginningBidPrice_ - currentEthBidPrice_) *
			// mainPrizeTimeIncrementInMicroSeconds /
			// ((ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionEndingBidPrice_) * ethDutchAuctionElapsedDuration_)
			// [/Comment-202508191]
			uint256 newEthDutchAuctionDurationDivisor_;
			{
				uint256 numerator_ = (ethDutchAuctionBeginningBidPrice_ - currentEthBidPrice_) * mainPrizeTimeIncrementInMicroSeconds;
				uint256 denominator_ = (ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionEndingBidPrice_) * uint256(ethDutchAuctionElapsedDuration_);

				// [Comment-202508142]
				// Provided our configuration is correct, neither numerator nor denominator can be zero,
				// while their quotient can potentially be.
				// Not adding a half of the denominator to the numerator.
				// Adding 1 to the quotient, so the result cannot be zero.
				// Another alternative would be to not add 1.
				// The current formula is better because the alternatives sometimes result in a temporary increase of the ETH bid price,
				// while our goal is to reduce it.
				// [/Comment-202508142]
				newEthDutchAuctionDurationDivisor_ = (numerator_ /* + denominator_ / 2 */) / denominator_ + 1;
			}
			// if ( ! (newEthDutchAuctionDurationDivisor_ > 0) ) {
			// 	revert CosmicSignatureErrors.EthDutchAuctionEndingBidPriceHalvingError("newEthDutchAuctionDurationDivisor_ == 0");
			// }
			// #enable_asserts assert(newEthDutchAuctionDurationDivisor_ > 0);

			/*
			{
				// [Comment-202508135]
				// This assertion doesn't appear to fail, but is it guaranteed not to?
				// It appears to be OK if somehow it fails.
				// [Comment-202508139]
				// Under normal production conditions, this assertion will succeed.
				// [/Comment-202508139]
				// [/Comment-202508135]
				assert(newEthDutchAuctionDurationDivisor_ <= ethDutchAuctionDurationDivisor);

				// Comment-202508099 applies.
				uint256 newEthDutchAuctionDuration_ = mainPrizeTimeIncrementInMicroSeconds / newEthDutchAuctionDurationDivisor_;

				// Comment-202508135 applies.
				assert(newEthDutchAuctionDuration_ >= ethDutchAuctionDuration_);

				// [Comment-202508157]
				// This assertion can fail.
				// If it fails it means that despite of us changing contract parameters, the ETH Dutch auction has already ended,
				// so the ETH bid price would instantly halve, which is undesirable.
				// But it happens only when the ETH bid price is already very small, so it makes little difference.
				// This assertion would not necessarily have a chance to fail if we didn't add 1 near Comment-202508142,
				// but it would come at the cost of having a different issue described in that comment.
				// Comment-202508139 applies.
				// [/Comment-202508157]
				assert(newEthDutchAuctionDuration_ > uint256(ethDutchAuctionElapsedDuration_));
			}
			*/

			_setEthDutchAuctionDurationDivisor(newEthDutchAuctionDurationDivisor_);
			_setEthDutchAuctionEndingBidPriceDivisor(newEthDutchAuctionEndingBidPriceDivisor_);
		}
	}

	// #endregion
	// #region `bidWithEthAndDonateToken`

	function bidWithEthAndDonateToken(
		int256 randomWalkNftId_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC20 tokenAddress_,
		uint256 amount_
	) external payable override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithEth(randomWalkNftId_, message_, bidCstRewardAmountMinLimit_);
		prizesWallet.donateToken(roundNum, _msgSender(), tokenAddress_, amount_);
	}

	// #endregion
	// #region `bidWithEthAndDonateNft`

	function bidWithEthAndDonateNft(
		int256 randomWalkNftId_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC721 nftAddress_,
		uint256 nftId_
	) external payable override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithEth(randomWalkNftId_, message_, bidCstRewardAmountMinLimit_);
		prizesWallet.donateNft(roundNum, _msgSender(), nftAddress_, nftId_);
	}

	// #endregion
	// #region `bidWithEth`

	function bidWithEth(int256 randomWalkNftId_, string memory message_, uint256 bidCstRewardAmountMinLimit_) external payable override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithEth(randomWalkNftId_, message_, bidCstRewardAmountMinLimit_);
	}

	// #endregion
	// #region `_bidWithEth`

	function _bidWithEth(int256 randomWalkNftId_, string memory message_, uint256 bidCstRewardAmountMinLimit_) private /* nonReentrant() */ /* _onlyRoundIsActive() */ {
		// #region

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// #region //

			// BidType bidType_;

			// #endregion
			// #region

			address lastBidderAddress_ = getLastBidderAddress();
			uint256 bidCstRewardAmount_ = 0;
			if (lastBidderAddress_ != address(0)) {
				// This can be zero.
				bidCstRewardAmount_ = _getBidCstRewardAmountAdvanced(lastBidderAddress_, int256(0));

				// [Comment-202412045]
				// Performing this validatin sooner -- to minimize transaction fee in case the validation fails.
				// [/Comment-202412045]
				if ( ! (bidCstRewardAmount_ >= bidCstRewardAmountMinLimit_) ) {
					revert CosmicSignatureErrors.BidCstRewardAmountMinLimitNotReached(bidCstRewardAmount_, bidCstRewardAmountMinLimit_);
				}
			}

			// #endregion
			// #region

			// Comment-202503162 relates and/or applies.
			uint256 ethBidPriceBase_ = _getNextEthBidPriceBaseAdvanced(int256(0));
			uint256 ethBidPrice_ = _addRoundLateBidPricePremiumAmountIfNeeded(ethBidPriceBase_, int256(0));
			uint256 paidEthPrice_ =
				(randomWalkNftId_ < int256(0)) ?
				ethBidPrice_ :
				getEthPlusRandomWalkNftBidPrice(ethBidPrice_);

			// #endregion
			// #region

			int256 overpaidEthPrice_ = int256(msg.value) - int256(paidEthPrice_);
			if (overpaidEthPrice_ == int256(0)) {
				// This is the most common case. Doing nothing. Not spending any gas.
			} else if (overpaidEthPrice_ > int256(0)) {
				// If the bidder sent more ETH than required, but we are not going to refund the excess,
				// treating the whole received amount as what they were supposed to send.
				// Comment-202502052 relates and/or applies.
				{
					// Comment-202606216 applies.
					// // #enable_asserts assert(tx.gasprice > 0);

					// // [Comment-202607014]
					// // This is how an AI agent suggests to deal with the Comment-202606216 issue.
					// // It says that this logic avoids refund-transfer side effects that would make gas estimation less reliable.
					// // But this idea kinda smells. It appears to be an unnecessary complication.
					// // One issue with it is that it does not include the refund sending into the gas estimation,
					// // so the transaction has a higher chance to run out of gas.
					// // In any case, the caller must provide more gas that estimated.
					// // So keeping it simple.
					// // [/Comment-202607014]
					// uint256 txGasPrice_ = tx.gasprice;
					// uint256 ethBidRefundAmountToSwallowMaxLimit_ =
					// 	(txGasPrice_ > 0) ?
					// 	(ethBidRefundAmountInGasToSwallowMaxLimit * txGasPrice_) :
					// 	type(uint256).max;

					uint256 ethBidRefundAmountToSwallowMaxLimit_ = ethBidRefundAmountInGasToSwallowMaxLimit * tx.gasprice;
					if (uint256(overpaidEthPrice_) <= ethBidRefundAmountToSwallowMaxLimit_) {
						overpaidEthPrice_ = int256(0);
						paidEthPrice_ = msg.value;
					}
				}
			} else {
				// Comment-202412045 applies.
				revert CosmicSignatureErrors.InsufficientReceivedBidAmount(/* "The current ETH bid price is greater than the amount you transferred.", */ paidEthPrice_, msg.value);
			}

			// #endregion
			// #region

			if (randomWalkNftId_ < int256(0)) {
				// #region //

				// // #enable_asserts assert(bidType_ == BidType.ETH);

				// #endregion
			} else {
				// #region

				if ( ! (usedRandomWalkNfts[uint256(randomWalkNftId_)] == 0) ) {
					revert CosmicSignatureErrors.UsedRandomWalkNft(
						// "This Random Walk NFT has already been used for bidding.",
						uint256(randomWalkNftId_)
					);
				}

				// It would probably be a bad idea to evaluate something like
				// `randomWalkNft._isAuthorized` or `randomWalkNft._isApprovedOrOwner`.
				// Comment-202502063 relates.
				if ( ! (_msgSender() == randomWalkNft.ownerOf(uint256(randomWalkNftId_))) ) {

					revert CosmicSignatureErrors.CallerIsNotNftOwner(
						// "You are not the owner of this Random Walk NFT.",
						randomWalkNft,
						uint256(randomWalkNftId_),
						_msgSender()
					);
				}

				usedRandomWalkNfts[uint256(randomWalkNftId_)] = 1;
				// bidType_ = BidType.RandomWalkNft;

				// #endregion
			}

			// #endregion
			// #region

			{
				RoundStats storage roundStatsReference_ = roundStats[roundNum];
				BidRaffleWeightHelpers.saveForNextBid(roundStatsReference_, ethBidPriceBase_);
				roundStatsReference_.totalSpentEthAmount += paidEthPrice_;
				if (paidEthPrice_ > roundStatsReference_.maxEthBidPrice) {
					roundStatsReference_.maxEthBidPrice = paidEthPrice_;
				}
			}
			biddersInfo[roundNum][_msgSender()].totalSpentEthAmount += paidEthPrice_;
			_mintBidCstRewardAmountIfNeeded(lastBidderAddress_, bidCstRewardAmount_);

			// [Comment-202501061]
			// This formula ensures that the result increases.
			// [/Comment-202501061]
			nextEthBidPrice = CosmicSignatureHelpers.tryIncreaseValueExponentially(ethBidPriceBase_, ethBidPriceIncreaseDivisor) + 1;

			uint256 newCstBidPriceDeclineMultiplier_ = _tryIncreaseCstBidPriceDeclineMultiplier();
			_bidCommon(/*bidType_,*/ message_, lastBidderAddress_);
			emit BidPlaced(
				roundNum,
				_msgSender(),
				int256(paidEthPrice_),
				-1,
				randomWalkNftId_,
				message_,
				bidCstRewardAmount_,
				newCstBidPriceDeclineMultiplier_,
				mainPrizeTime
			);

			// #endregion
			// #region

			// Refunding excess ETH if the bidder sent significantly more than required.
			// Comment-202502052 relates.
			if (overpaidEthPrice_ > int256(0)) {
				// [Comment-202506219/]
				CosmicSignatureHelpers.transferEthTo(payable(_msgSender()), uint256(overpaidEthPrice_));
			}

			// #endregion
		}

		// #endregion
	}

	// #endregion
	// #region `getNextEthBidPrice`

	function getNextEthBidPrice() external view override returns (uint256) {
		return getNextEthBidPriceAdvanced(int256(0));
	}

	// #endregion
	// #region `getNextEthBidPriceAdvanced`

	function getNextEthBidPriceAdvanced(int256 currentTimeOffset_) public view override returns (uint256) {
		uint256 ethBidPriceBase_ = _getNextEthBidPriceBaseAdvanced(currentTimeOffset_);
		return _addRoundLateBidPricePremiumAmountIfNeeded(ethBidPriceBase_, currentTimeOffset_);
	}

	// #endregion
	// #region `_getNextEthBidPriceBaseAdvanced`

	function _getNextEthBidPriceBaseAdvanced(int256 currentTimeOffset_) private view returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 nextEthBidPrice_;
			if (roundStats[roundNum].numBids == 0) {
				// // A fresh deployment would use the fixed opening price in round zero.
				// if (roundNum == 0) {
				// 	return CosmicSignatureConstants.FIRST_ROUND_INITIAL_ETH_BID_PRICE;
				// }

				uint256 ethDutchAuctionBeginningBidPrice_ = _getEthDutchAuctionBeginningBidPrice();
				int256 ethDutchAuctionElapsedDuration_ = getDurationElapsedSinceRoundActivation() + currentTimeOffset_;
				if (ethDutchAuctionElapsedDuration_ <= int256(0)) {
					nextEthBidPrice_ = ethDutchAuctionBeginningBidPrice_;
				} else {
					// If this assertion fails, further assertions will not necessarily succeed and the behavior will not necessarily be correct.
					// #enable_asserts assert(ethDutchAuctionEndingBidPriceDivisor > 1);

					// [Comment-202501301]
					// Adding 1 to ensure that the result is a nonzero.
					// Comment-202503162 relates and/or applies.
					// [/Comment-202501301]
					// [Comment-202508103]
					// Similar formulas exist in multiple places.
					// [/Comment-202508103]
					uint256 ethDutchAuctionEndingBidPrice_ = ethDutchAuctionBeginningBidPrice_ / ethDutchAuctionEndingBidPriceDivisor + 1;
					// #enable_asserts assert(ethDutchAuctionEndingBidPrice_ > 0 && ethDutchAuctionEndingBidPrice_ <= ethDutchAuctionBeginningBidPrice_);

					uint256 ethDutchAuctionDuration_ = _getEthDutchAuctionDuration();
					if (uint256(ethDutchAuctionElapsedDuration_) < ethDutchAuctionDuration_) {
						// Comment-202508191 relates.
						uint256 ethDutchAuctionBidPriceDifference_ = ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionEndingBidPrice_;
						nextEthBidPrice_ = ethDutchAuctionBeginningBidPrice_ - ethDutchAuctionBidPriceDifference_ * uint256(ethDutchAuctionElapsedDuration_) / ethDutchAuctionDuration_;
					} else {
						nextEthBidPrice_ = ethDutchAuctionEndingBidPrice_;
					}
				}
			} else {
				nextEthBidPrice_ = nextEthBidPrice;
			}
			// #enable_asserts assert(nextEthBidPrice_ > 0);
			return nextEthBidPrice_;
		}
	}

	// #endregion
	// #region `_getEthDutchAuctionBeginningBidPrice`

	/// @notice
	/// [Comment-202503084]
	/// The ETH Dutch auction opens at a multiple of the previous round's first bid weight.
	/// That weight equals the undiscounted ETH base price (Comment-202501045 and Comment-202609098).
	/// Note that V3 must complete at least one round before the V4 upgrade (Comment-202612176).
	/// [/Comment-202503084]
	/// Comment-202501063 relates.
	function _getEthDutchAuctionBeginningBidPrice() private view returns (uint256) {
		// Comment-202605294 applies.
		// #enable_asserts assert(roundNum > 0);

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 ethDutchAuctionBeginningBidPrice_ =
				roundStats[roundNum - 1].bidsInfo[0].raffleCumulativeWeight *
				CosmicSignatureConstants.ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER;

			// Comment-202503162 relates and/or applies.
			// #enable_asserts assert(ethDutchAuctionBeginningBidPrice_ > 0);

			return ethDutchAuctionBeginningBidPrice_;
		}
	}

	// #endregion
	// #region `getEthPlusRandomWalkNftBidPrice`

	function getEthPlusRandomWalkNftBidPrice(uint256 ethBidPrice_) public pure override returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 ethPlusRandomWalkNftBidPrice_ =
				(ethBidPrice_ + (CosmicSignatureConstants.RANDOM_WALK_NFT_BID_PRICE_DIVISOR - 1)) /
				CosmicSignatureConstants.RANDOM_WALK_NFT_BID_PRICE_DIVISOR;
			// #enable_asserts assert(
			// #enable_asserts 	( ! ( ethBidPrice_ > 0 &&
			// #enable_asserts 	      ethBidPrice_ <= type(uint256).max - (CosmicSignatureConstants.RANDOM_WALK_NFT_BID_PRICE_DIVISOR - 1)
			// #enable_asserts 	    )
			// #enable_asserts 	) ||
			// #enable_asserts 	ethPlusRandomWalkNftBidPrice_ > 0 &&
			// #enable_asserts 	ethPlusRandomWalkNftBidPrice_ <= ethBidPrice_
			// #enable_asserts );
			return ethPlusRandomWalkNftBidPrice_;
		}
	}

	// #endregion
	// #region `getEthDutchAuctionDurations`

	function getEthDutchAuctionDurations() public view override returns (uint256, int256) {
		uint256 ethDutchAuctionDuration_ = _getEthDutchAuctionDuration();
		int256 ethDutchAuctionElapsedDuration_ = getDurationElapsedSinceRoundActivation();
		return (ethDutchAuctionDuration_, ethDutchAuctionElapsedDuration_);
	}

	// #endregion
	// #region `_getEthDutchAuctionDuration`

	function _getEthDutchAuctionDuration() private view returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// [Comment-202508099]
			// Similar formulas exist in multiple places.
			// [/Comment-202508099]
			uint256 ethDutchAuctionDuration_ = mainPrizeTimeIncrementInMicroSeconds / ethDutchAuctionDurationDivisor;

			return ethDutchAuctionDuration_;
		}
	}

	// #endregion
	// #region `bidWithCstAndDonateToken`

	function bidWithCstAndDonateToken(
		uint256 cstPriceMaxLimit_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC20 tokenAddress_,
		uint256 amount_
	) external override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithCst(cstPriceMaxLimit_, message_, bidCstRewardAmountMinLimit_);
		prizesWallet.donateToken(roundNum, _msgSender(), tokenAddress_, amount_);
	}

	// #endregion
	// #region `bidWithCstAndDonateNft`

	function bidWithCstAndDonateNft(
		uint256 cstPriceMaxLimit_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC721 nftAddress_,
		uint256 nftId_
	) external override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithCst(cstPriceMaxLimit_, message_, bidCstRewardAmountMinLimit_);
		prizesWallet.donateNft(roundNum, _msgSender(), nftAddress_, nftId_);
	}

	// #endregion
	// #region `bidWithCst`

	function bidWithCst(uint256 cstPriceMaxLimit_, string memory message_, uint256 bidCstRewardAmountMinLimit_) external override nonReentrant /*_onlyRoundIsActive*/ {
		_bidWithCst(cstPriceMaxLimit_, message_, bidCstRewardAmountMinLimit_);
	}

	// #endregion
	// #region `_bidWithCst`

	function _bidWithCst(uint256 cstPriceMaxLimit_, string memory message_, uint256 bidCstRewardAmountMinLimit_) private /* nonReentrant() */ /* _onlyRoundIsActive() */ {
		// This is a common sense requirement.
		// The marketing wallet isn't supposed to bid with CST.
		// The behavior isn't necessarily going to be correct if this condition is not met,
		// but it appears that it's not going to be too bad,
		// so it's probably unnecessary to spend gas to `require` this.
		// That said, the marketing wallet is a contract that is not capable of bidding. So this assertion is guaranteed to succeed.
		// #enable_asserts assert(_msgSender() != marketingWallet);

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// [Comment-202501045]
			// The first (opening) bid in a round shall be an ETH bid.
			// Somewhere around here, one might expect a check of that requirement.
			// Comment-202501044 explains why we omit it.
			// [/Comment-202501045]

			address lastBidderAddress_ = getLastBidderAddress();

			// This can be zero.
			uint256 bidCstRewardAmount_ = _getBidCstRewardAmountAdvanced(lastBidderAddress_, int256(0));

			// Comment-202412045 applies.
			if ( ! (bidCstRewardAmount_ >= bidCstRewardAmountMinLimit_) ) {
				revert CosmicSignatureErrors.BidCstRewardAmountMinLimitNotReached(bidCstRewardAmount_, bidCstRewardAmountMinLimit_);
			}

			// Comment-202503162 relates and/or applies.
			uint256 cstBidPriceBase_ = _getNextCstBidPriceBaseAdvanced(int256(0));
			uint256 paidCstPrice_ = /* (cstBidPriceBase_ > 0) ? */ _addRoundLateBidPricePremiumAmountIfNeeded(cstBidPriceBase_, int256(0)) /* : 0 */;

			// Comment-202412045 applies.
			if ( ! (paidCstPrice_ <= cstPriceMaxLimit_) ) {
				revert CosmicSignatureErrors.InsufficientReceivedBidAmount(/* "The current CST bid price is greater than the maximum you allowed.", */ paidCstPrice_, cstPriceMaxLimit_);
			}

			_burnCstBidPriceAndMintBidCstRewardAmountIfNeeded(paidCstPrice_, lastBidderAddress_, bidCstRewardAmount_);
			{
				RoundStats storage roundStatsReference_ = roundStats[roundNum];
				uint256 ethBidPriceBase_ = _getNextEthBidPriceBaseAdvanced(int256(0));
				BidRaffleWeightHelpers.saveForNextBid(roundStatsReference_, ethBidPriceBase_);
				++ roundStatsReference_.numCstBids;
				roundStatsReference_.totalSpentCstAmount += paidCstPrice_;
				if (paidCstPrice_ > roundStatsReference_.maxCstBidPrice) {
					roundStatsReference_.maxCstBidPrice = paidCstPrice_;
				}
			}
			biddersInfo[roundNum][_msgSender()].totalSpentCstAmount += paidCstPrice_;
			cstDutchAuctionBeginningTimeStamp = block.timestamp;
			uint256 newCstBidPriceDeclineMultiplier_ = _tryReduceCstBidPriceDeclineMultiplier();

			// // [Comment-202609292]
			// // Doubling the effective paid CST price.
			// //
			// // Actually, this idea makes no sense because someone else (the previous bidder) gets bid CST reward.
			// // Although the same bidder can bid again from the same or different account,
			// // but it appears to be a bad idea to attempt to treat that case differently.
			// // The rest of this comment describes this idea as if the bidder who bids was getting the reward
			// // within the same transaction. Parts of it might still be relevant.
			// //
			// // Bid CST reward will begin increasing from zero after this bid.
			// // Problem is that the logic kinda gets disrupted by ETH bids, because they also reset bid CST reward.
			// // So when ETH bid price becomes high enough to discourage ETH bids, CST bids immediately become more appealing,
			// // because ETH bids no longer reset CST bid rewards,
			// // which results in lots of consequitive CST bids towards the end of the round.
			// // One might want to maintain separate CST rewards for ETH and CST bids,
			// // so that the bids didn't reset each other's rewards.
			// //
			// // V2- simply doubles `cstBidPriceBase_` here.
			// // That is in some way better because if bid CST reward gets reset by an ETH bid,
			// // on next CST bid `cstBidPriceBase_` is lower, so CST bids get an instant priority boost,
			// // which, in turn, goes away as soon as people stop bidding with ETH.
			// // [/Comment-202609292]
			// uint256 newCstDutchAuctionBeginningBidPrice_ =
			// 	uint256(
			// 		CosmicSignatureHelpers.max(
			// 			(int256(cstBidPriceBase_) - int256(bidCstRewardAmount_)) * int256(CosmicSignatureConstants.CST_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER),
			// 			int256(Math.max(cstDutchAuctionBeginningBidPriceMinLimit, newCstBidPriceDeclineMultiplier_ * CosmicSignatureConstants.CST_DUTCH_AUCTION_DURATION_MIN_LIMIT))
			// 		)
			// 	);

			uint256 newCstDutchAuctionBeginningBidPrice_ =
				Math.max(
					cstBidPriceBase_ * CosmicSignatureConstants.CST_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER,
					Math.max(cstDutchAuctionBeginningBidPriceMinLimit, newCstBidPriceDeclineMultiplier_ * CosmicSignatureConstants.CST_DUTCH_AUCTION_DURATION_MIN_LIMIT)
				);
			cstDutchAuctionBeginningBidPrice = newCstDutchAuctionBeginningBidPrice_;
			if (lastCstBidderAddress == address(0)) {
				// [Comment-202504212]
				// Issue. If the owner increases `cstDutchAuctionBeginningBidPriceMinLimit` for the next round,
				// it's possible that this value will not respect that setting.
				// Comment-202607016 relates.
				// [/Comment-202504212]
				nextRoundFirstCstDutchAuctionBeginningBidPrice = newCstDutchAuctionBeginningBidPrice_;
			}
			lastCstBidderAddress = _msgSender();
			_bidCommon(/*BidType.CST,*/ message_, lastBidderAddress_);
			emit BidPlaced(
				roundNum,
				_msgSender(),
				-1,
				int256(paidCstPrice_),
				-1,
				message_,
				bidCstRewardAmount_,
				newCstBidPriceDeclineMultiplier_,
				mainPrizeTime
			);
		}
	}

	// #endregion
	// #region `getNextCstBidPrice`

	function getNextCstBidPrice() external view override returns (uint256) {
		return getNextCstBidPriceAdvanced(int256(0));
	}

	// #endregion
	// #region `getNextCstBidPriceAdvanced`

	function getNextCstBidPriceAdvanced(int256 currentTimeOffset_) public view override returns (uint256) {
		uint256 cstBidPriceBase_ = _getNextCstBidPriceBaseAdvanced(currentTimeOffset_);
		return /* (cstBidPriceBase_ > 0) ? */ _addRoundLateBidPricePremiumAmountIfNeeded(cstBidPriceBase_, currentTimeOffset_) /* : 0 */;
	}

	// #endregion
	// #region `_getNextCstBidPriceBaseAdvanced`

	/// @param currentTimeOffset_ Comment-202501107 applies.
	/// @return The CST bid price without the late-bid premium.
	function _getNextCstBidPriceBaseAdvanced(int256 currentTimeOffset_) private view returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// This can be negative.
			// In that case, Comment-202501107 allows us to not do our best to produce a good result.
			int256 cstDutchAuctionElapsedDuration_ = int256(_getCstDutchAuctionElapsedDuration()) + currentTimeOffset_;

			// Comment-202501307 relates and/or applies.
			uint256 cstDutchAuctionBeginningBidPrice_ =
				(lastCstBidderAddress == address(0)) ? nextRoundFirstCstDutchAuctionBeginningBidPrice : cstDutchAuctionBeginningBidPrice;

			// Comment-202611052 applies.
			int256 nextCstBidPrice_ =
				int256(cstDutchAuctionBeginningBidPrice_) - cstDutchAuctionElapsedDuration_ * int256(cstBidPriceDeclineMultiplier);

			return (nextCstBidPrice_ > int256(0)) ? uint256(nextCstBidPrice_) : 0;
		}
	}

	// #endregion
	// #region `_tryIncreaseCstBidPriceDeclineMultiplier`

	function _tryIncreaseCstBidPriceDeclineMultiplier() private returns (uint256) {
		// // [Comment-202609294]
		// // This idea makes no sense for the same reason the Comment-202609292 idea does.
		// // [/Comment-202609294]
		// // ToDo-9 Implement the Comment-202611053 duration guard.
		// // #enable_smtchecker /*
		// unchecked
		// // #enable_smtchecker */
		// {
		// 	uint256 bidCstRewardAmountPerSecond_ = bidCstRewardAmountMultiplier / mainPrizeTimeIncrementInMicroSeconds;
		// 	uint256 cstBidPriceDeclineEffectiveMultiplier_ = cstBidPriceDeclineMultiplier + bidCstRewardAmountPerSecond_;
		// 	cstBidPriceDeclineEffectiveMultiplier_ = CosmicSignatureHelpers.tryIncreaseValueExponentially(cstBidPriceDeclineEffectiveMultiplier_, cstBidPriceDeclineMultiplierChangeDivisor);
		// 	int256 newCstBidPriceDeclineMultiplier_ = int256(cstBidPriceDeclineEffectiveMultiplier_) - int256(bidCstRewardAmountPerSecond_);
		// 	cstBidPriceDeclineMultiplier = uint256(newCstBidPriceDeclineMultiplier_);
		// }

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 newCstBidPriceDeclineMultiplier_ =
				CosmicSignatureHelpers.tryIncreaseValueExponentially(cstBidPriceDeclineMultiplier, cstBidPriceDeclineMultiplierChangeDivisor);

			// Comment-202501307 relates and/or applies.
			uint256 cstDutchAuctionBeginningBidPrice_ =
				(lastCstBidderAddress == address(0)) ? nextRoundFirstCstDutchAuctionBeginningBidPrice : cstDutchAuctionBeginningBidPrice;

			if (newCstBidPriceDeclineMultiplier_ * CosmicSignatureConstants.CST_DUTCH_AUCTION_DURATION_MIN_LIMIT <= cstDutchAuctionBeginningBidPrice_) {
				cstBidPriceDeclineMultiplier = newCstBidPriceDeclineMultiplier_;
				return newCstBidPriceDeclineMultiplier_;
			}
			return cstBidPriceDeclineMultiplier;
		}
	}

	// #endregion
	// #region `_tryReduceCstBidPriceDeclineMultiplier`

	function _tryReduceCstBidPriceDeclineMultiplier() private returns (uint256) {
		// // Comment-202609294 applies.
		// // #enable_smtchecker /*
		// unchecked
		// // #enable_smtchecker */
		// {
		// 	uint256 bidCstRewardAmountPerSecond_ = bidCstRewardAmountMultiplier / mainPrizeTimeIncrementInMicroSeconds;
		// 	uint256 cstBidPriceDeclineEffectiveMultiplier_ = cstBidPriceDeclineMultiplier + bidCstRewardAmountPerSecond_;
		// 	cstBidPriceDeclineEffectiveMultiplier_ = CosmicSignatureHelpers.tryReduceValueExponentially(cstBidPriceDeclineEffectiveMultiplier_, cstBidPriceDeclineMultiplierChangeDivisor);
		// 	int256 newCstBidPriceDeclineMultiplier_ = int256(cstBidPriceDeclineEffectiveMultiplier_) - int256(bidCstRewardAmountPerSecond_);
		//
		// 	// todo-9 Does this logic guarantee that a subsequent call to `_tryIncreaseCstBidPriceDeclineMultiplier`
		// 	// todo-9 will increase this value?
		// 	if (newCstBidPriceDeclineMultiplier_ <= int256(0)) {
		// 		newCstBidPriceDeclineMultiplier_ = int256(1);
		// 	}
		//
		// 	cstBidPriceDeclineMultiplier = uint256(newCstBidPriceDeclineMultiplier_);
		// }

		uint256 newCstBidPriceDeclineMultiplier_ =
			CosmicSignatureHelpers.tryReduceValueExponentially(cstBidPriceDeclineMultiplier, cstBidPriceDeclineMultiplierChangeDivisor);
		cstBidPriceDeclineMultiplier = newCstBidPriceDeclineMultiplier_;
		return newCstBidPriceDeclineMultiplier_;
	}

	// #endregion
	// #region `getCstDutchAuctionDurations`

	function getCstDutchAuctionDurations() external view override returns (uint256, uint256) {
		uint256 cstDutchAuctionDuration_ = _getCstDutchAuctionDuration();
		uint256 cstDutchAuctionElapsedDuration_ = _getCstDutchAuctionElapsedDuration();
		return (cstDutchAuctionDuration_, cstDutchAuctionElapsedDuration_);
	}

	// #endregion
	// #region `_getCstDutchAuctionDuration`

	function _getCstDutchAuctionDuration() private view returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// Comment-202501307 relates and/or applies.
			uint256 cstDutchAuctionBeginningBidPrice_ =
				(lastCstBidderAddress == address(0)) ? nextRoundFirstCstDutchAuctionBeginningBidPrice : cstDutchAuctionBeginningBidPrice;

			uint256 cstDutchAuctionDuration_ = (cstDutchAuctionBeginningBidPrice_ + (cstBidPriceDeclineMultiplier - 1)) / cstBidPriceDeclineMultiplier;
			return cstDutchAuctionDuration_;
		}
	}

	// #endregion
	// #region `_getCstDutchAuctionElapsedDuration`

	function _getCstDutchAuctionElapsedDuration() private view returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 cstDutchAuctionElapsedDuration_ = block.timestamp - cstDutchAuctionBeginningTimeStamp;
			// #enable_asserts assert(int256(cstDutchAuctionElapsedDuration_) >= int256(0));
			return cstDutchAuctionElapsedDuration_;
		}
	}

	// #endregion
	// #region `_addRoundLateBidPricePremiumAmountIfNeeded`

	/// @notice The premium affects prices bidders are required to pay and paid-amount stats only;
	/// price updates and raffle weights use the base price.
	/// @param bidPrice_ As mentioned in Comment-202607119, if it's zero the result will be zero as well.
	function _addRoundLateBidPricePremiumAmountIfNeeded(uint256 bidPrice_, int256 currentTimeOffset_) private view returns (uint256 adjustedBidPrice_) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			adjustedBidPrice_ = bidPrice_;
			if (roundStats[roundNum].numBids != 0) {
				uint256 roundLateBidDuration_ = getRoundLateBidDuration();
				int256 durationUntilMainPrize_ = getDurationUntilMainPrize() - currentTimeOffset_;

				// It could be more correct to add 1 to this so that we reached bid price max premium 1 second before `mainPrizeTime`,
				// but it would make little difference.
				int256 roundLateBidElapsedDuration_ = int256(roundLateBidDuration_) - durationUntilMainPrize_;

				if (roundLateBidElapsedDuration_ > int256(0)) {
					if (durationUntilMainPrize_ < int256(0)) {
						// #enable_asserts assert(uint256(roundLateBidElapsedDuration_) > roundLateBidDuration_);
						roundLateBidElapsedDuration_ = int256(roundLateBidDuration_);
					} else {
						// #enable_asserts assert(uint256(roundLateBidElapsedDuration_) <= roundLateBidDuration_);
					}

					// [Comment-202607119]
					// Prototyping the formula in JavaScript.
					// These expressions are equivalent:
					// (2n ** 13n) ** 8n == 2n ** (13n * 8n) == 1n << (13n * 8n)
					// This is our max premium exponentiation base:
					// Math.trunc((20 * 60) * 3567993 * 2 ** 13 / (60 * 60 * 1e6)) == 9742
					// We multiply and then divide by `2 ** 13` to increase resolution of integer math.
					// Max premium multiplier to multiply bid price by:
					// 9742 ** 8 / 2 ** (13 * 8) == ~4
					// Let's say, our bid price is 1_000_000_000. Calculating max premium:
					// (9742n ** 8n * 1_000_000_000n) >> (13n * 8n) == 4_000_050_302n
					//
					// [Comment-202610216]
					// This cannot overflow.
					// Comment-202605199 relates.
					// [/Comment-202610216]
					// This can be zero.
					// [/Comment-202607119]
					uint256 roundLateBidPricePremiumAmount_ =
						( (uint256(roundLateBidElapsedDuration_) * roundLateBidPricePremiumAmountBaseMultiplier / mainPrizeTimeIncrementInMicroSeconds) ** roundLateBidPricePremiumAmountExponent *
						  adjustedBidPrice_
						) >>
						(roundLateBidPricePremiumAmountExponent * CosmicSignatureConstants.ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_RESOLUTION_EXPONENT);

					// Comment-202610216 applies.
					adjustedBidPrice_ += roundLateBidPricePremiumAmount_;
				}
			}
		}
	}

	// #endregion
	// #region `getRoundLateBidDuration`

	function getRoundLateBidDuration() public view override returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 roundLateBidDuration_ = mainPrizeTimeIncrementInMicroSeconds / roundLateBidDurationDivisor;
			return roundLateBidDuration_;
		}
	}

	// #endregion
	// #region `getBidCstRewardAmount`

	function getBidCstRewardAmount() external view override returns (uint256) {
		return getBidCstRewardAmountAdvanced(int256(0));
	}

	// #endregion
	// #region `getBidCstRewardAmountAdvanced`

	function getBidCstRewardAmountAdvanced(int256 currentTimeOffset_) public view override returns (uint256) {
		return _getBidCstRewardAmountAdvanced(getLastBidderAddress(), currentTimeOffset_);
	}

	// #endregion
	// #region `_getBidCstRewardAmountAdvanced`

	/// @return Comment-202501022 applies.
	function _getBidCstRewardAmountAdvanced(address lastBidderAddress_, int256 currentTimeOffset_) private view returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// Note that rejecting an opening CST bid relies on this timestamp being zero
			// for `address(0)` before the first bid (Comment-202501044).
			uint256 lastBidTimeStampCopy_ = biddersInfo[roundNum][lastBidderAddress_].lastBidTimeStamp;

			int256 elapsedDuration_ = int256(block.timestamp) + currentTimeOffset_ - int256(lastBidTimeStampCopy_);
			uint256 bidCstRewardAmount_ = 0;
			if (elapsedDuration_ > int256(0)) {
				// [Comment-202607167]
				// If elapsed duration grows in proportion to `mainPrizeTimeIncrementInMicroSeconds`,
				// the reward for that interval is unchanged. The purpose of this logic
				// is to attempt to be neither inflationary nor deflationary for CST, but it does not guarantee a constant CST supply.
				// [/Comment-202607167]
				bidCstRewardAmount_ = uint256(elapsedDuration_) * bidCstRewardAmountMultiplier / mainPrizeTimeIncrementInMicroSeconds;
				// // #enable_asserts // #disable_smtchecker console.log("202609282", bidCstRewardAmountMultiplier / mainPrizeTimeIncrementInMicroSeconds, bidCstRewardAmount_ / uint256(elapsedDuration_));
			}
			return bidCstRewardAmount_;
		}
	}

	// #endregion
	// #region `_mintBidCstRewardAmountIfNeeded`

	/// @param bidCstRewardAmount_ The CST amount to mint. May be zero.
	function _mintBidCstRewardAmountIfNeeded(address lastBidderAddress_, uint256 bidCstRewardAmount_) private {
		if (bidCstRewardAmount_ > 0) {
			// [Comment-202607163]
			// `CosmicSignatureToken` performs no call into the token recipient,
			// so a hostile last bidder contract that reverts on any incoming call or token callback
			// cannot prevent this minting from succeeding, and therefore cannot block further bids.
			// [/Comment-202607163]
			token.mint(lastBidderAddress_, bidCstRewardAmount_);
		}
	}

	// #endregion
	// #region `_burnCstBidPriceAndMintBidCstRewardAmountIfNeeded`

	/// @param cstBidPrice_ The CST amount to burn. May be zero, but unlikely is.
	/// @param bidCstRewardAmount_ The CST amount to mint. May be zero.
	function _burnCstBidPriceAndMintBidCstRewardAmountIfNeeded(uint256 cstBidPrice_, address lastBidderAddress_, uint256 bidCstRewardAmount_) private {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			if (bidCstRewardAmount_ > 0) {
				ICosmicSignatureToken.MintOrBurnSpec[] memory mintAndBurnSpecs_ = new ICosmicSignatureToken.MintOrBurnSpec[](2);
				mintAndBurnSpecs_[0].account = _msgSender();

				// Burning before minting requires the bidder to have the amount to burn.
				// [Comment-202610173]
				// It probably makes little sense to call `ERC20Burnable.burn` or `ERC20Burnable.burnFrom` instead.
				// [/Comment-202610173]
				// Comment-202606074 relates and/or applies.
				mintAndBurnSpecs_[0].value = ( - int256(cstBidPrice_) );

				// On an attempted opening CST bid, this is the zero address (Comment-202501044).
				// Comment-202607163 applies.
				mintAndBurnSpecs_[1].account = lastBidderAddress_;

				mintAndBurnSpecs_[1].value = int256(bidCstRewardAmount_);
				token.mintAndBurnMany(mintAndBurnSpecs_);
			} else {
				// There is no Comment-202606074 issue here.
				token.burn(_msgSender(), cstBidPrice_);
			}
		}
	}

	// #endregion
	// #region `_bidCommon`

	/// @notice Handles common bid logic.
	/// @param message_ Comment-202503155 applies.
	/// @dev Comment-202411169 relates and/or applies.
	function _bidCommon(/*BidType bidType_,*/ string memory message_, address lastBidderAddress_) private /* nonReentrant() */ /* _onlyRoundIsActive() */ {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			if ( ! (bytes(message_).length <= bidMessageLengthMaxLimit) ) {
				revert CosmicSignatureErrors.TooLongBidMessage(/* "Message is too long.", */ bytes(message_).length);
			}

			// The first bid of the current bidding round?
			if (lastBidderAddress_ == address(0)) {

				// Comment-202411169 relates.
				_checkRoundIsActive();

				// [Comment-202501044]
				// Checking `msg.value` here appears cheaper than checking the last bidder near Comment-202501045.
				// `_bidWithEth` rejects zero `msg.value` because the ETH bid price is nonzero (Comment-202503162).
				// The CST bid methods are nonpayable, so `msg.value` is zero on that path.
				// That said, we only need an `assert` here, because currently this check always succeeds, as explained further.
				// Issue. If an opening CST bid passes all earlier checks, we rely on the reward mint to reject it.
				// With no previous bidder, `_getBidCstRewardAmountAdvanced` measures elapsed duration from timestamp zero.
				// With valid settings, that results in a positive bid CST reward, so `CosmicSignatureToken.mintAndBurnMany` attempts
				// to mint it to `address(0)` and reverts.
				// ToDo-3 Restore the check if an opening CST bid can yield a zero reward.
				// [/Comment-202501044]
				// if ( ! (msg.value > 0) ) {
				// 	revert CosmicSignatureErrors.WrongBidType(/* "The first bid in a bidding round shall be ETH." */);
				// }
				// #enable_asserts assert(msg.value > 0);

				cstDutchAuctionBeginningTimeStamp = block.timestamp;
				mainPrizeTime = block.timestamp + getInitialDurationUntilMainPrize();
				emit FirstBidPlacedInRound(roundNum, block.timestamp);
			} else {
				// [Comment-202411169]
				// It's unnecessary to call `_onlyRoundIsActive` or `_checkRoundIsActive`.
				// Given that `lastBidderAddress_` is nonzero, we know that the current bidding round is active.
				// [/Comment-202411169]
				// #enable_asserts assert(block.timestamp >= roundActivationTime);

				_updateChampionsIfNeeded(lastBidderAddress_);
				_extendMainPrizeTime();
			}
			// lastBidType = bidType_;
			RoundStats storage roundStatsReference_ = roundStats[roundNum];
			uint256 totalNumBids_ = roundStatsReference_.numBids;
			roundStatsReference_.bidsInfo[totalNumBids_].bidderAddress = _msgSender();
			++ totalNumBids_;
			roundStatsReference_.numBids = totalNumBids_;
			biddersInfo[roundNum][_msgSender()].lastBidTimeStamp = block.timestamp;
		}
	}

	// #endregion
}

// #endregion
