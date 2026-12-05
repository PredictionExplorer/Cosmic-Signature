// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

/// @title The Cosmic Signature Game.
/// @author The Cosmic Signature Development Team.
/// @notice
/// This contract implements the main functionality of the Cosmic Signature Game.
/// This contract is upgradeable.
/// @dev
/// Issue. It could make sense for this upgradeable contract to support a self-destruction of the implementation contract
/// after a successful upgrade.
/// Note that `SelfDestructibleCosmicSignatureGame`, which is to be used only for testing, used to support a `selfdestruct`,
/// but, according to Comment-202509241, I have now eliminated that feature.
/// Issue. Note that according to Comment-202612112, I have now deleted `SelfDestructibleCosmicSignatureGame`.
/// Comment-202509241 was in it.
/// I have also implemented a self-destructability in a non-upgradeable contract prototype
/// at "https://github.com/PredictionExplorer/big-contract-prototype".
/// But I have no plans to implement the self-destruction feature in the production code.
interface ICosmicSignatureGame {
	// /// @notice See also: `IBidding.receive`, `IEthDonations.donateEth`.
	// /// @dev It appears that we don't need this.
	// fallback() external payable;
}
