// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

/// @notice This contract supports claiming the bidding round main prize.
interface IMainPrize {
	/// @notice Emitted when the main prize is claimed and the bidding round ends.
	/// @param roundNum The current bidding round number.
	/// @param beneficiaryAddress The address receiving the prize.
	/// [Comment-202411254]
	/// It will be different from the main prize actual winner (the last bidder) if the latter forgot to claim the prize
	/// within a timeout and someone else has claimed it instead.
	/// It's possible to find out from other events who is the actual winner.
	/// Comment-202411285 relates.
	/// Comment-202501249 relates.
	/// [/Comment-202411254]
	/// @param ethPrizeAmount Main ETH prize amount.
	/// It can potentially be zero.
	/// @param cstPrizeAmount The beneficiary's minted main CST prize, excluding the bid CST reward.
	/// @param bidCstRewardAmount The minted bid CST reward accrued by the last bidder from the last bid timestamp until this claim.
	/// Note that the recipient can differ from `beneficiaryAddress` (Comment-202411254 and Comment-202701039).
	/// @param prizeFirstCosmicSignatureNftId The ID of the first Cosmic Signature NFT minted and awarded.
	/// IDs of any additional NFTs are sequential.
	/// @param prizeNumCosmicSignatureNfts The number of Cosmic Signature NFTs minted and awarded.
	/// @param timeoutTimeToWithdrawSecondaryPrizes The ended bidding round's timeout time to withdraw prizes
	/// from `PrizesWalletV2`.
	event MainPrizeClaimed(
		uint256 indexed roundNum,
		address indexed beneficiaryAddress,
		uint256 ethPrizeAmount,
		uint256 cstPrizeAmount,
		uint256 bidCstRewardAmount,
		uint256 indexed prizeFirstCosmicSignatureNftId,
		uint256 prizeNumCosmicSignatureNfts,
		uint256 timeoutTimeToWithdrawSecondaryPrizes
	);

	/// @notice Claims the current bidding round main prize.
	/// This method distributes main and secondary prizes
	/// and updates the Game contract state to begin another bidding round.
	/// For prize details, see `docs/cosmic-signature-game-prizes.md` relative to the project root folder.
	/// Only the last bidder is permitted to call this method after `mainPrizeTime` comes,
	/// but after a timeout expires anybody is welcomed to.
	function claimMainPrize() external;

	/// @return The current main ETH prize amount.
	/// It can potentially be zero.
	function getMainEthPrizeAmount() external view returns (uint256);

	/// @return The current charity ETH donation amount.
	/// It can potentially be zero.
	/// @dev I feel, this doesn't belong to `ISecondaryPrizes`.
	/// One might want to move this to a yet another separate interface and respective contract, but let's keep it simple.
	function getCharityEthDonationAmount() external view returns (uint256);
}
