// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { IERC721 } from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

/// @notice This contract supports bid price formation, processing arriving bids,
/// as well as donated third party ERC-20 token amounts and ERC-721 NFTs that accompany the bids.
interface IBidding {
	/// @notice Emitted when the first bid is placed in a bidding round.
	/// @param roundNum The current bidding round number.
	/// @param blockTimeStamp The current block timestamp.
	event FirstBidPlacedInRound(
		uint256 indexed roundNum,
		uint256 blockTimeStamp
	);

	/// @notice Emitted when a bid is placed.
	/// @param roundNum The current bidding round number.
	/// @param lastBidderAddress The address of the bidder who placed this bid.
	/// @param paidEthPrice Paid ETH price.
	/// Equals -1 if this is a CST bid.
	/// Comment-202503162 relates and/or applies.
	/// @param paidCstPrice Paid CST price.
	/// Equals -1 if this is an ETH bid.
	/// Comment-202503162 relates and/or applies.
	/// @param randomWalkNftId Provided Random Walk NFT ID.
	/// A negative value indicates that no Random Walk NFT was used.
	/// @param message Comment-202503155 applies.
	/// @param bidCstRewardAmount .
	/// [Comment-202607273]
	/// We mint this CST amount to the previous bidder.
	/// Comment-202605279 relates.
	/// [/Comment-202607273]
	/// It can be zero. It's always zero on the first bid in a round.
	/// @param cstBidPriceDeclineMultiplier Comment-202608181 applies.
	/// Comment-202608319 relates.
	/// @param mainPrizeTime Comment-202412152 applies.
	event BidPlaced(
		uint256 indexed roundNum,
		address indexed lastBidderAddress,
		int256 paidEthPrice,
		int256 paidCstPrice,
		int256 indexed randomWalkNftId,
		string message,
		uint256 bidCstRewardAmount,
		uint256 cstBidPriceDeclineMultiplier,
		uint256 mainPrizeTime
	);

	/// @notice Handles an incoming ETH transfer.
	/// [Comment-202503147]
	/// Calling this method is equivalent to calling `bidWithEth` with default parameters.
	/// Comment-202503149 applies.
	/// [/Comment-202503147]
	/// See also: `ICosmicSignatureGame.fallback`, `IEthDonations.donateEth`.
	/// @dev Issue. This method increases contract bytecode size, but appears to provide little value.
	/// So consider eliminating it. Then also in bidding methods declare the `message_` param `calldata`.
	receive() external payable;

	/// @notice This method gives the contract owner an option to encourage people to bid when the ETH Dutch auction has ended,
	/// but nobody is willing to bid -- by reducing ETH bid price.
	/// See important details in comments in this method body.
	/// Only the contract owner is permitted to call this method.
	/// Comment-202508102 applies.
	function halveEthDutchAuctionEndingBidPrice() external;

	/// @notice Places an ETH plus an optional Random Walk NFT bid and donates an ERC-20 token amount in a single transaction.
	/// [Comment-202503149]
	/// Comments near `bidWithEth` apply.
	/// [/Comment-202503149]
	/// [Comment-202503151]
	/// Comments near `IPrizesWallet.donateToken` apply.
	/// [/Comment-202503151]
	function bidWithEthAndDonateToken(
		int256 randomWalkNftId_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC20 tokenAddress_,
		uint256 amount_
	) external payable;

	/// @notice Places an ETH plus an optional Random Walk NFT bid and donates an NFT in a single transaction.
	/// Comment-202503149 applies.
	/// [Comment-202503153]
	/// Comments near `IPrizesWallet.donateNft` apply.
	/// [/Comment-202503153]
	function bidWithEthAndDonateNft(
		int256 randomWalkNftId_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC721 nftAddress_,
		uint256 nftId_
	) external payable;

	/// @notice Places an ETH plus an optional Random Walk NFT bid.
	/// This method would revert if the current bidding round is not active yet.
	/// Comment-202503147 relates.
	/// Comment-202503149 relates.
	/// @param randomWalkNftId_ The ID of the Random Walk NFT to be used for bidding.
	/// A Random Walk NFT may be used for bidding only once.
	/// Pass a negative value to not use a Random Walk NFT.
	/// Comment-202412036 applies.
	/// @param message_ .
	/// [Comment-202503155]
	/// The bidder's message.
	/// It may be empty.
	/// It lets the bidder to provide additional information or comments.
	/// [/Comment-202503155]
	/// @param bidCstRewardAmountMinLimit_ .
	/// [Comment-202605279]
	/// The minimum bid CST reward amount the bidder is willing to accept.
	/// It may be zero.
	/// According to Comment-202607273, the previous bidder receives the reward, which results in the following:
	/// - On the first bid in a bidding round no bid CST reward is minted and this parameter is ignored.
	/// - On a subsequent bid, the new bidder might want to pass zero unless they placed the previous bid
	///   through the same or different account.
	/// [/Comment-202605279]
	function bidWithEth(int256 randomWalkNftId_, string memory message_, uint256 bidCstRewardAmountMinLimit_) external payable;

	/// @notice Calls `getNextEthBidPriceAdvanced` with `currentTimeOffset_ = 0`.
	/// Comments near `getNextEthBidPriceAdvanced` apply.
	function getNextEthBidPrice() external view returns (uint256);

	/// @notice Calculates the current price that a bidder is required to pay to place an ETH bid.
	/// [Comment-202503162]
	/// An ETH bid with or without a Random Walk NFT price is guaranteed to be a nonzero.
	/// `getEthPlusRandomWalkNftBidPrice` is guaranteed to return a nonzero, provided it's passed a nonzero.
	/// A CST bid price can potentially be zero.
	/// [/Comment-202503162]
	/// See also: `getNextEthBidPrice`.
	/// @param currentTimeOffset_ Comment-202501107 applies.
	/// @return The next ETH bid price.
	function getNextEthBidPriceAdvanced(int256 currentTimeOffset_) external view returns (uint256);

	/// @notice Calculates and returns an ETH + Random Walk NFT bid price, given an ETH only bid price.
	/// Comment-202503162 applies.
	function getEthPlusRandomWalkNftBidPrice(uint256 ethBidPrice_) external pure returns (uint256);

	/// @return A tuple containing the total and elapsed durations of the current ETH Dutch auction.
	/// The elapsed duration counts since the current bidding round activation. It can be negative.
	/// It probably makes no sense to use it after ETH Dutch auction ends.
	function getEthDutchAuctionDurations() external view returns (uint256, int256);

	/// @notice Places a CST bid and donates an ERC-20 token amount in a single transaction.
	/// [Comment-202503168]
	/// Comments near `bidWithCst` apply.
	/// [/Comment-202503168]
	/// Comment-202503151 applies.
	function bidWithCstAndDonateToken(
		uint256 cstPriceMaxLimit_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC20 tokenAddress_,
		uint256 amount_
	) external;

	/// @notice Places a CST bid and donates an NFT in a single transaction.
	/// Comment-202503168 applies.
	/// Comment-202503153 applies.
	function bidWithCstAndDonateNft(
		uint256 cstPriceMaxLimit_,
		string memory message_,
		uint256 bidCstRewardAmountMinLimit_,
		IERC721 nftAddress_,
		uint256 nftId_
	) external;

	/// @notice Places a bid using a CST token amount.
	/// This method would revert if no bids have been placed in the current bidding round yet.
	/// Comment-202503168 relates.
	/// @param cstPriceMaxLimit_ The maximum price the bidder is willing to pay.
	/// It's OK if it's zero.
	/// Comment-202503162 relates and/or applies.
	/// @param message_ Comment-202503155 applies.
	/// @param bidCstRewardAmountMinLimit_ Comment-202605279 applies.
	function bidWithCst(uint256 cstPriceMaxLimit_, string memory message_, uint256 bidCstRewardAmountMinLimit_) external;

	/// @notice Calls `getNextCstBidPriceAdvanced` with `currentTimeOffset_ = 0`.
	/// Comments near `getNextCstBidPriceAdvanced` apply.
	function getNextCstBidPrice() external view returns (uint256);

	/// @notice Calculates the current price that a bidder is required to pay to place a CST bid.
	/// The CST bid base price declines linearly at a particular rate per second.
	/// A typical ETH bid also reduces the CST bid base price immediately, as described in Comment-202608312.
	/// The returned price includes any late bid premium. Comment-202607117 applies.
	/// Comment-202503162 applies.
	/// See also: `getNextCstBidPrice`.
	/// @param currentTimeOffset_ .
	/// [Comment-202501107]
	/// An offset to add to `block.timestamp`. It allows to find out what the price will be in the future or was in the past.
	/// The returned past price will not necessarily be correct for a timestamp before certain actions or time points.
	/// For the most up-to-date result, call this method in the context of the "pending" block.
	/// When deciding on this argument value, take into account that currently, on Arbitrum,
	/// consequitive blocks can have equal timestamps, which will not necessarily be the case
	/// after Arbitrum decentralizes their blockchain.
	/// Sensible values:
	///    0 when the result is to be used within the same transaction.
	///    0 when bidding programmatically from an external script,
	///      while calling this method in the context of the "pending" block.
	///      Although an external script can have a smarter time aware logic that conditionally passes 0 or 1.
	///    0 when bidding manually, like through our web site,
	///      while calling this method in the context of the "pending" block.
	///      Alternatively, it could make sense to pass 1, assuming that human hands aren't that fast.
	///    1 for testing on Hardhat Network, provided this method is called in the context of the "latest" block
	///      and the next block timestamp in which the next transaction will be mined will increase by 1.
	///      Comment-202501193 relates.
	///    0 for testing on Hardhat Network, provided this method is called in the context of the "pending" block.
	/// [/Comment-202501107]
	/// @return The next CST bid price.
	/// It can potentially be zero.
	/// Comment-202501022 applies.
	function getNextCstBidPriceAdvanced(int256 currentTimeOffset_) external view returns (uint256);

	/// @return A tuple containing the total and elapsed durations of the current CST Dutch auction.
	/// Comment-202501022 applies to the returned elapsed duration.
	function getCstDutchAuctionDurations() external view returns (uint256, uint256);

	function getRoundLateBidDuration() external view returns (uint256);

	/// @notice Calls `getBidCstRewardAmountAdvanced` with `currentTimeOffset_ = 0`.
	/// Comments near `getBidCstRewardAmountAdvanced` apply.
	function getBidCstRewardAmount() external view returns (uint256);

	/// @notice Calculates and returns the current CST amount to be minted to a bidder as a reward for placing a bid.
	/// It can be zero.
	/// Comment-202607273 applies.
	/// Comment-202501022 applies.
	/// @param currentTimeOffset_ Comment-202501107 applies.
	function getBidCstRewardAmountAdvanced(int256 currentTimeOffset_) external view returns (uint256);
}
