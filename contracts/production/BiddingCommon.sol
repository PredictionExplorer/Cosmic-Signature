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
}
