// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.39;

import { IPrizesWallet } from "./IPrizesWallet.sol";

interface ICosmicSignatureGameV4 {
	/// @notice This is a parameterized counterpart of `IReinitializable.reinitialize`.
	/// Comments there apply.
	/// @param prizesWallet_ The new prizes wallet deployed for this game proxy.
	function reinitialize(IPrizesWallet prizesWallet_) external;
}
