// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { CosmicSignatureErrors } from "./libraries/CosmicSignatureErrors.sol";
import { CosmicSignatureGameStorage } from "./CosmicSignatureGameStorage.sol";
import { ISystemEvents } from "./interfaces/ISystemEvents.sol";
import { IBiddingCommon } from "./interfaces/IBiddingCommon.sol";

abstract contract BiddingCommon is
	CosmicSignatureGameStorage,
	ISystemEvents,
	IBiddingCommon {
	modifier _onlyNonFirstRound() {
		_checkNonFirstRound();
		_;
	}

	function _checkNonFirstRound() private view {
		// // A game that supports fresh deployment or does not assume that at least one bidding round has already completed
		// // would need this guard.
		// if ( ! (roundNum > 0) ) {
		// 	revert CosmicSignatureErrors.FirstRound(/* "This operation is invalid during the very first bidding round." */);
		// }

		// [Comment-202605294]
		// This is now guaranteed in the production, so it's unnecessary to evaluate this.
		// [/Comment-202605294]
		// #enable_asserts assert(roundNum > 0);
	}

	modifier _onlyRoundIsInactive() {
		_checkRoundIsInactive();
		_;
	}

	function _checkRoundIsInactive() private view {
		uint256 roundActivationTimeCopy_ = roundActivationTime;
		if ( ! (block.timestamp < roundActivationTimeCopy_) ) {
			revert CosmicSignatureErrors.RoundIsActive(/* "The current bidding round is already active.", */ roundActivationTimeCopy_, block.timestamp);
		}
	}

	modifier _onlyRoundIsActive() {
		_checkRoundIsActive();
		_;
	}

	function _checkRoundIsActive() internal view {
		uint256 roundActivationTimeCopy_ = roundActivationTime;
		if ( ! (block.timestamp >= roundActivationTimeCopy_) ) {
			revert CosmicSignatureErrors.RoundIsInactive(/* "The current bidding round is not active yet.", */ roundActivationTimeCopy_, block.timestamp);
		}
	}

	/// @notice Comment-202503108 applies.
	modifier _onlyBeforeBidPlacedInRound() {
		_checkBeforeBidPlacedInRound();
		_;
	}

	/// @notice
	/// [Comment-202503108]
	/// It doesn't matter whether the current bidding round is active or not.
	/// This only requires that no bids have been placed in the current bidding round yet.
	/// [/Comment-202503108]
	function _checkBeforeBidPlacedInRound() private view {
		if ( ! (roundStats[roundNum].numBids == 0) ) {
			revert CosmicSignatureErrors.BidHasBeenPlacedInCurrentRound(/* "A bid has already been placed in the current bidding round." */);
		}
	}

	function _setRoundActivationTime(uint256 newValue_) internal {
		roundActivationTime = newValue_;
		emit RoundActivationTimeChanged(newValue_);
	}

	function _setEthDutchAuctionDurationDivisor(uint256 newValue_) internal {
		ethDutchAuctionDurationDivisor = newValue_;
		emit EthDutchAuctionDurationDivisorChanged(newValue_);
	}

	function _setEthDutchAuctionEndingBidPriceDivisor(uint256 newValue_) internal {
		ethDutchAuctionEndingBidPriceDivisor = newValue_;
		emit EthDutchAuctionEndingBidPriceDivisorChanged(newValue_);
	}

	function getDurationUntilRoundActivation() external view override returns (int256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			int256 durationUntilRoundActivation_ = ( - getDurationElapsedSinceRoundActivation() );
			return durationUntilRoundActivation_;
		}
	}

	function getDurationElapsedSinceRoundActivation() public view override returns (int256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			int256 durationElapsedSinceRoundActivation_ = int256(block.timestamp) - int256(roundActivationTime);
			return durationElapsedSinceRoundActivation_;
		}
	}

	/// @return Comment-202501022 applies.
	function _getBidCstRewardAmountAdvanced(address lastBidderAddress_, int256 currentTimeOffset_) internal view returns (uint256) {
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
}
