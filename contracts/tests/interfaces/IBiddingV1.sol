// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { IERC721 } from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

/// @notice Bidding selectors used by test contracts against the V1 snapshot.
interface IBiddingV1 {
	function bidWithEthAndDonateToken(
		int256 randomWalkNftId_,
		string memory message_,
		IERC20 tokenAddress_,
		uint256 amount_
	) external payable;

	function bidWithEthAndDonateNft(
		int256 randomWalkNftId_,
		string memory message_,
		IERC721 nftAddress_,
		uint256 nftId_
	) external payable;

	function bidWithEth(int256 randomWalkNftId_, string memory message_) external payable;

	function bidWithCstAndDonateToken(
		uint256 cstPriceMaxLimit_,
		string memory message_,
		IERC20 tokenAddress_,
		uint256 amount_
	) external;

	function bidWithCstAndDonateNft(
		uint256 cstPriceMaxLimit_,
		string memory message_,
		IERC721 nftAddress_,
		uint256 nftId_
	) external;

	function bidWithCst(uint256 cstPriceMaxLimit_, string memory message_) external;
}
