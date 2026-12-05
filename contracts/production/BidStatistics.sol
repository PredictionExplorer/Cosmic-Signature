// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

// #endregion
// #region

import { CosmicSignatureConstants } from "./libraries/CosmicSignatureConstants.sol";
import { CosmicSignatureGameStorage } from "./CosmicSignatureGameStorage.sol";
import { IBidStatistics } from "./interfaces/IBidStatistics.sol";

// #endregion
// #region

abstract contract BidStatistics is
	CosmicSignatureGameStorage,
	IBidStatistics {
	// #region `getBidInfoAt`

	function getBidInfoAt(uint256 roundNum_, uint256 bidIndex_) external view override returns (BidInfo memory) {
		return roundStats[roundNum_].bidsInfo[bidIndex_];
	}

	// #endregion
	// #region `_updateChampionsIfNeeded`

	/// @notice Updates Endurance Champion and Chrono-Warrior info if needed.
	function _updateChampionsIfNeeded() internal {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// if (lastBidderAddress == address(0)) return;
			// #enable_asserts assert(lastBidderAddress != address(0));

			uint256 lastBidTimeStampCopy_ = biddersInfo[roundNum][lastBidderAddress].lastBidTimeStamp;
			uint256 lastBidDuration_ = block.timestamp - lastBidTimeStampCopy_;
			if (enduranceChampionAddress == address(0)) {
				enduranceChampionAddress = lastBidderAddress;
				enduranceChampionStartTimeStamp = lastBidTimeStampCopy_;
				enduranceChampionDuration = lastBidDuration_;
				// #enable_asserts assert(chronoWarriorAddress == address(0));
			} else if (lastBidDuration_ > enduranceChampionDuration) {
				{
					uint256 chronoEndTimeStamp_ = lastBidTimeStampCopy_ + enduranceChampionDuration;
					_updateChronoWarriorIfNeeded(chronoEndTimeStamp_);
				}
				prevEnduranceChampionDuration = enduranceChampionDuration;
				enduranceChampionAddress = lastBidderAddress;
				enduranceChampionStartTimeStamp = lastBidTimeStampCopy_;
				enduranceChampionDuration = lastBidDuration_;
			}

			// #enable_asserts assert(enduranceChampionAddress != address(0));
		}
	}

	// #endregion
	// #region `_updateChronoWarriorIfNeeded`

	/// @notice Updates Chrono-Warrior info if needed.
	/// @return updated_ Whether the Chrono-Warrior record was replaced.
	function _updateChronoWarriorIfNeeded(uint256 chronoEndTimeStamp_) internal returns (bool updated_) {
		// #enable_asserts assert(enduranceChampionAddress != address(0));
		// #enable_asserts assert(int256(chronoWarriorDuration) >= -1);
		// #enable_asserts assert((chronoWarriorAddress == address(0)) == (int256(chronoWarriorDuration) < int256(0)));

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 chronoStartTimeStamp_ = enduranceChampionStartTimeStamp + prevEnduranceChampionDuration;
			uint256 chronoDuration_ = chronoEndTimeStamp_ - chronoStartTimeStamp_;
			if (int256(chronoDuration_) > int256(chronoWarriorDuration)) {
				chronoWarriorAddress = enduranceChampionAddress;
				chronoWarriorDuration = chronoDuration_;
				updated_ = true;
			}

			// #enable_asserts assert(chronoWarriorAddress != address(0));
			// #enable_asserts assert(int256(chronoWarriorDuration) >= int256(0));
		}
	}

	// #endregion
	// #region `tryGetCurrentChampions`

	function tryGetCurrentChampions() external view override
		returns (
			address enduranceChampionAddress_,
			uint256 enduranceChampionDuration_,
			address chronoWarriorAddress_,
			uint256 chronoWarriorDuration_
		) {
		// #region

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// #region

			if (lastBidderAddress != address(0)) {
				// #region

				// Issue. It's inefficient to load all these storage slots. We will not necessarily use some of these values.
				// But it's not too bad, given Comment-202412135.
				enduranceChampionAddress_ = enduranceChampionAddress;
				uint256 enduranceChampionStartTimeStamp_ = enduranceChampionStartTimeStamp;
				enduranceChampionDuration_ = enduranceChampionDuration;
				uint256 prevEnduranceChampionDuration_ = prevEnduranceChampionDuration;
				chronoWarriorAddress_ = chronoWarriorAddress;
				chronoWarriorDuration_ = chronoWarriorDuration;

				// #endregion
				// #region

				uint256 lastBidTimeStampCopy_ = biddersInfo[roundNum][lastBidderAddress].lastBidTimeStamp;
				uint256 lastBidDuration_ = block.timestamp - lastBidTimeStampCopy_;

				// #endregion
				// #region

				if (enduranceChampionAddress_ == address(0)) {
					// #region

					enduranceChampionAddress_ = lastBidderAddress;
					enduranceChampionStartTimeStamp_ = lastBidTimeStampCopy_;
					enduranceChampionDuration_ = lastBidDuration_;

					// #endregion
				} else if (lastBidDuration_ > enduranceChampionDuration_) {
					// #region

					{
						uint256 chronoEndTimeStamp_ = lastBidTimeStampCopy_ + enduranceChampionDuration_;
						uint256 chronoStartTimeStamp_ = enduranceChampionStartTimeStamp_ + prevEnduranceChampionDuration_;
						uint256 chronoDuration_ = chronoEndTimeStamp_ - chronoStartTimeStamp_;
						if (int256(chronoDuration_) > int256(chronoWarriorDuration_)) {
							chronoWarriorAddress_ = enduranceChampionAddress_;
							chronoWarriorDuration_ = chronoDuration_;
						}
					}

					// #endregion
					// #region

					prevEnduranceChampionDuration_ = enduranceChampionDuration_;
					enduranceChampionAddress_ = lastBidderAddress;
					enduranceChampionStartTimeStamp_ = lastBidTimeStampCopy_;
					enduranceChampionDuration_ = lastBidDuration_;

					// #endregion
				}

				// #endregion
				// #region

				{
					uint256 chronoEndTimeStamp_ = block.timestamp;
					uint256 chronoStartTimeStamp_ = enduranceChampionStartTimeStamp_ + prevEnduranceChampionDuration_;
					uint256 chronoDuration_ = chronoEndTimeStamp_ - chronoStartTimeStamp_;
					if (int256(chronoDuration_) > int256(chronoWarriorDuration_)) {
						chronoWarriorAddress_ = enduranceChampionAddress_;
						chronoWarriorDuration_ = chronoDuration_;
					}
				}

				// #endregion
			}

			// #endregion
		}

		// #endregion
	}

	// #endregion
	// #region `_updateRoundStatsOnMainPrizeClaim`

	/// @param isSameBid_ Whether the same individual bid earned both Endurance Champion and Chrono-Warrior titles.
	/// It's taken from the value returned by the final call to `_updateChronoWarriorIfNeeded`.
	/// The values returned by earlier calls to it are ignored
	/// because earlier Chrono-Warrior candidates came from bids replaced as Endurance Champion.
	/// Only the final update can award both titles to the same individual bid.
	function _updateRoundStatsOnMainPrizeClaim(bool isSameBid_) internal {
		// #enable_asserts assert(enduranceChampionDuration > 0);
		// #enable_asserts assert(int256(chronoWarriorDuration) > int256(0));

		RoundStats storage roundStatsReference_ = roundStats[roundNum];
		roundStatsReference_.enduranceChampionDuration = enduranceChampionDuration;
		roundStatsReference_.chronoWarriorDuration = chronoWarriorDuration;
		// #enable_asserts assert(roundStatsReference_.flags == 0);
		if (isSameBid_) {
			// roundStatsReference_.flags |= CosmicSignatureConstants.SAME_BID_EARNED_ENDURANCE_CHAMPION_AND_CHRONO_WARRIOR_TITLES;
			roundStatsReference_.flags = CosmicSignatureConstants.SAME_BID_EARNED_ENDURANCE_CHAMPION_AND_CHRONO_WARRIOR_TITLES;
		}
	}

	// #endregion
}

// #endregion
