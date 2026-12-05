// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { CosmicSignatureGameV3 } from "../production/CosmicSignatureGameV3.sol";
import { IBiddingV1 } from "./interfaces/IBiddingV1.sol";

contract MaliciousBidder {
	CosmicSignatureGameV3 public immutable cosmicSignatureGame;
	uint256 public modeCode = 0;
	uint256 public transient reentryDepth;

	constructor(CosmicSignatureGameV3 cosmicSignatureGame_) {
		cosmicSignatureGame = cosmicSignatureGame_;
	}

	receive() external payable {
		_reenterIfNeeded();
	}

	function setModeCode(uint256 newValue_) external {
		modeCode = newValue_;
	}

	function doBidWithEth(int256 randomWalkNftId_, string memory message_) public payable {
		IBiddingV1(address(cosmicSignatureGame)).bidWithEth{value: msg.value}(randomWalkNftId_, message_);
	}

	function doBidWithCst(uint256 cstPriceMaxLimit_, string memory message_) public {
		IBiddingV1(address(cosmicSignatureGame)).bidWithCst(cstPriceMaxLimit_, message_);
	}

	function doClaimMainPrize() public {
		cosmicSignatureGame.claimMainPrize();
	}

	function _reenterIfNeeded() internal {
		if (reentryDepth <= 0) {
			++ reentryDepth;

			// [Comment-202507059]
			// This is not an exhaustive list of all non-reentrant methods.
			// This is also not aware of V2+.
			// But we have another test near Comment-202507057 that attempts to reenter all of them.
			// [/Comment-202507059]
			if (modeCode == 1) {
				doBidWithEth(-1, "");
			} else if (modeCode == 2) {
				doBidWithCst(1, "");
			} else if (modeCode == 3) {
				doClaimMainPrize();
			}

			-- reentryDepth;
		}
	}
}
