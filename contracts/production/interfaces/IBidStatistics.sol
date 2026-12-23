// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { ICosmicSignatureGameStorage } from "./ICosmicSignatureGameStorage.sol";

/// @notice This contract supports updating and getting game playing statistics, including Endurance Champion and Chrono-Warrior.
interface IBidStatistics is ICosmicSignatureGameStorage {
	/// @return The last bidder's address, or zero if no one has bid in the current round.
	function getLastBidderAddress() external view returns (address);

	/// @return Bid details in the given bidding round at the given bid index.
	/// If an argument is invalid the return value is indeterminate.
	function getBidInfoAt(uint256 roundNum_, uint256 bidIndex_) external view returns (BidInfo memory);

	/// @notice Calculates and returns the current real-time Endurance Champion and Chrono-Warrior info.
	/// Provided the first bid has been placed in the current bidding round, the result changes over time,
	/// even if the contract state does not change.
	/// If there were no bids in the current bidding round, all return values will be zeros.
	/// @dev
	/// [Comment-202412135]
	/// This method is intended to be called only off-chain.
	/// Therefore it's not very important to optimize it.
	/// [/Comment-202412135]
	function tryGetCurrentChampions() external view
		returns (
			address enduranceChampionAddress_,
			uint256 enduranceChampionDuration_,
			address chronoWarriorAddress_,
			uint256 chronoWarriorDuration_
		);
}
