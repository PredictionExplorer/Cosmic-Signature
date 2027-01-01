// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.39;

// #endregion
// #region

// // #enable_asserts // #disable_smtchecker import "hardhat/console.sol";
import { ReentrancyGuardTransientUpgradeable } from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardTransientUpgradeable.sol";
import { OwnableUpgradeableWithReservedStorageGaps } from "./OwnableUpgradeableWithReservedStorageGaps.sol";
import { UUPSUpgradeable } from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import { CosmicSignatureConstants } from "./libraries/CosmicSignatureConstants.sol";
import { AddressValidator } from "./AddressValidator.sol";
import { IPrizesWallet, PrizesWalletV2 } from "./PrizesWalletV2.sol";
import { CosmicSignatureGameStorage } from "./CosmicSignatureGameStorage.sol";
import { BiddingCommon } from "./BiddingCommon.sol";
import { MainPrizeCommon } from "./MainPrizeCommon.sol";
import { SystemManagement } from "./SystemManagement.sol";
import { EthDonations } from "./EthDonations.sol";
import { BidStatistics } from "./BidStatistics.sol";
import { Bidding } from "./Bidding.sol";
import { SecondaryPrizes } from "./SecondaryPrizes.sol";
import { MainPrize } from "./MainPrize.sol";
// import { IReinitializable } from "./interfaces/IReinitializable.sol";
import { ICosmicSignatureGame } from "./interfaces/ICosmicSignatureGame.sol";
import { ICosmicSignatureGameV4 } from "./interfaces/ICosmicSignatureGameV4.sol";

// #endregion
// #region

/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract CosmicSignatureGameV4 is
	ReentrancyGuardTransientUpgradeable,
	OwnableUpgradeableWithReservedStorageGaps,
	UUPSUpgradeable,
	AddressValidator,
	CosmicSignatureGameStorage,
	BiddingCommon,
	MainPrizeCommon,
	SystemManagement,
	EthDonations,
	BidStatistics,
	Bidding,
	SecondaryPrizes,
	MainPrize,
	// IReinitializable,
	ICosmicSignatureGame,
	ICosmicSignatureGameV4 {
	// #region `constructor`

	/// @notice Constructor.
	/// [Comment-202503121]
	/// This only disables initializers in the implementation contract.
	/// [/Comment-202503121]
	/// @custom:oz-upgrades-unsafe-allow constructor
	constructor() {
		// // #enable_asserts // #disable_smtchecker console.log("CosmicSignatureGameV4.constructor");
		_disableInitializers();
	}

	// #endregion
	// #region // `fallback`

	// fallback() external payable override {
	// 	revert ("Method does not exist.");
	// }

	// #endregion
	// #region `reinitialize`

	/// @dev
	/// [Comment-202606128]
	/// `onlyOwner` is unnecessary because the previous version's `_authorizeUpgrade` has just checked it
	/// within the same transaction.
	/// [/Comment-202606128]
	/// [Comment-202607079]
	/// Near Comment-202605294, `_onlyNonFirstRound` only asserts a condition.
	/// One might want to fully validate that condition here, but it's really unnecessary,
	/// because it's guaranteed to be `true` in the production.
	/// [/Comment-202607079]
	function reinitialize(IPrizesWallet prizesWallet_) external override
		// onlyOwner()
		_onlyNonFirstRound()
		_onlyIfPrevVersionWasInitialized()
		reinitializer(uint64(CosmicSignatureConstants.COSMIC_SIGNATURE_GAME_VERSION_NUMBER))
		_providedAddressIsNonZero(address(prizesWallet_)) {
		// // #enable_asserts // #disable_smtchecker console.log("CosmicSignatureGameV4.reinitialize");

		// V3 must complete a round before upgrading to V4.
		// Comment-202605294 applies.
		// #enable_asserts unchecked { assert(roundStats[roundNum - 1].totalSpentEthAmount > 0); }

		// todo-1 Remember to list all new variables here, at least commented.

		// [Comment-202610175]
		// On the `Initialized` event, clients must query the contract parameters they use.
		// Initialization can change them without emitting separate events.
		// Comment-202605235 relates.
		// Comment-202610177 relates.
		// [/Comment-202610175]
		prizesWallet = PrizesWalletV2(address(prizesWallet_));
	}

	// #endregion
	// #region `_onlyIfPrevVersionWasInitialized`

	modifier _onlyIfPrevVersionWasInitialized() {
		_checkIfPrevVersionWasInitialized();
		_;
	}

	// #endregion
	// #region `_checkIfPrevVersionWasInitialized`

	function _checkIfPrevVersionWasInitialized() private view {
		// Comment-202605294 applies.
		// #enable_asserts bool isSuccess_ = _getInitializedVersion() == uint64(CosmicSignatureConstants.COSMIC_SIGNATURE_GAME_VERSION_NUMBER - 1);
		// #enable_asserts assert(isSuccess_);

		// if ( ! isSuccess_ ) {
		// 	revert InvalidInitialization();
		// }
	}

	// #endregion
	// #region `_authorizeUpgrade`

	/// @dev
	/// [Comment-202412188]
	/// One might want to not require `_onlyRoundIsInactive` -- to leave the door open for the contract owner
	/// to replace the contract in the middle of a bidding round, just in case a bug results in `claimMainPrize` reverting.
	/// But such kind of feature would violate the principle of trustlessness.
	/// [/Comment-202412188]
	/// Comment-202606128 relates.
	function _authorizeUpgrade(address newImplementationAddress_) internal view override onlyOwner() _onlyRoundIsInactive() {
		// _providedAddressIsNonZero(newImplementationAddress_) {
		// // #enable_asserts // #disable_smtchecker console.log("CosmicSignatureGameV4._authorizeUpgrade");
	}

	// #endregion
}

// #endregion
