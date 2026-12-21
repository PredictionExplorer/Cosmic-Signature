// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

/// @notice Initialization of a newly deployed game proxy.
interface IInitializable {
	/// @notice Initializes this upgradeable contract's state variables.
	/// This method is called on the proxy contract right after deployment of both the proxy and the implementation contracts.
	/// @param ownerAddress_ Contract owner address.
	/// It could make sense to eliminate this parameter and use `_msgSender()` instead, but let's leave it alone.
	/// @dev On `20261125-CosmicSignatureGameV3-snapshot`, see Comment-202606037 in
	/// `contracts/tests/SelfDestructibleCosmicSignatureGame.sol` relative to the project root folder.
	/// See Comment-202612112 for its removal.
	/// See `CosmicSignatureGame.initialize` on `20260505-v1-snapshot` for the original fresh-deployment setup.
	function initialize(address ownerAddress_) external;
}
