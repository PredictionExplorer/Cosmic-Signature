// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

// #endregion
// #region

import { ReentrancyGuardTransientUpgradeable } from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardTransientUpgradeable.sol";
import { OwnableUpgradeableWithReservedStorageGaps } from "../production/OwnableUpgradeableWithReservedStorageGaps.sol";
import { UUPSUpgradeable } from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import { CosmicSignatureConstants } from "../production/libraries/CosmicSignatureConstants.sol";
import { CosmicSignatureGameStorage } from "../production/CosmicSignatureGameStorage.sol";
import { BiddingCommon } from "../production/BiddingCommon.sol";
import { IReinitializable } from "../production/interfaces/IReinitializable.sol";

// #endregion
// #region

/// @notice A minimal implementation for testing an upgrade from the latest Game version.
/// It has no gameplay methods.
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract MockCosmicSignatureGameVNext is
	ReentrancyGuardTransientUpgradeable,
	OwnableUpgradeableWithReservedStorageGaps,
	UUPSUpgradeable,
	CosmicSignatureGameStorage,
	BiddingCommon,
	IReinitializable {
	// ICosmicSignatureGame {
	// #region `constructor`

	/// @notice Constructor.
	/// Comment-202503121 applies.
	/// @custom:oz-upgrades-unsafe-allow constructor
	constructor() {
		_disableInitializers();
	}

	// #endregion
	// #region `reinitialize`

	/// @dev Comment-202606128 applies.
	/// Comment-202607079 applies.
	function reinitialize() external override
		// onlyOwner()
		_onlyNonFirstRound()
		_onlyIfPrevVersionWasInitialized()
		reinitializer(uint64(CosmicSignatureConstants.COSMIC_SIGNATURE_GAME_VERSION_NUMBER + 1)) {
		// Doing nothing.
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
		// Expecting that Comment-202605294 does not apply.
		bool isSuccess_ = _getInitializedVersion() == uint64(CosmicSignatureConstants.COSMIC_SIGNATURE_GAME_VERSION_NUMBER);
		if ( ! isSuccess_ ) {
			revert InvalidInitialization();
		}
	}

	// #endregion
	// #region `_authorizeUpgrade`

	/// @dev Comment-202412188 applies.
	/// Comment-202606128 relates.
	function _authorizeUpgrade(address newImplementationAddress_) internal view override onlyOwner() _onlyRoundIsInactive() {
		// _providedAddressIsNonZero(newImplementationAddress_) {
		// Doing nothing.
	}

	// #endregion
}

// #endregion
