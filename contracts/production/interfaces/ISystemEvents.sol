// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { ICosmicSignatureToken } from "./ICosmicSignatureToken.sol";
import { IRandomWalkNFT } from "../../external/interfaces/IRandomWalkNFT.sol";
import { ICosmicSignatureNft } from "./ICosmicSignatureNft.sol";
import { IPrizesWallet } from "./IPrizesWallet.sol";
import { IStakingWalletRandomWalkNft } from "./IStakingWalletRandomWalkNft.sol";
import { IStakingWalletCosmicSignatureNft } from "./IStakingWalletCosmicSignatureNft.sol";

/// @title Cosmic Signature Game Configuration Events.
/// @author The Cosmic Signature Development Team.
/// @notice
/// [Comment-202605235]
/// For each parameter marked with Comment-202411064, provides an event to be emitted when the parameter changes.
/// The logic also changes some of those parameters during normal operations. They are marked with Comment-202411172.
/// And on that kind of change in some cases we emit different events instead of the respective dedicated ones.
/// Besides, near Comment-202610175, upgradeable contract initialization can set parameters and emit only `Initialized`.
/// Comment-202610177 relates.
/// [/Comment-202605235]
interface ISystemEvents {
	/// @notice Emitted when `delayDurationBeforeRoundActivation` is changed.
	/// @param newValue The new value.
	event DelayDurationBeforeRoundActivationChanged(uint256 newValue);

	/// @notice Emitted when `roundActivationTime` is changed.
	/// @param newValue The new value.
	event RoundActivationTimeChanged(uint256 newValue);

	/// @notice Emitted when `ethDutchAuctionDurationDivisor` is changed.
	/// @param newValue The new value.
	event EthDutchAuctionDurationDivisorChanged(uint256 newValue);

	/// @notice Emitted when `ethDutchAuctionEndingBidPriceDivisor` is changed.
	/// @param newValue The new value.
	event EthDutchAuctionEndingBidPriceDivisorChanged(uint256 newValue);

	/// @notice Emitted when `ethBidPriceIncreaseDivisor` is changed.
	/// @param newValue The new value.
	event EthBidPriceIncreaseDivisorChanged(uint256 newValue);

	/// @notice Emitted when `ethBidRefundAmountInGasToSwallowMaxLimit` is changed.
	/// @param newValue The new value.
	event EthBidRefundAmountInGasToSwallowMaxLimitChanged(uint256 newValue);

	/// @notice Emitted when `cstDutchAuctionBeginningBidPriceMinLimit` is changed.
	/// @param newValue The new value.
	event CstDutchAuctionBeginningBidPriceMinLimitChanged(uint256 newValue);

	/// @notice Emitted when the owner changes `cstBidPriceDeclineMultiplier`.
	/// [Comment-202608319]
	/// When a bid changes this parameter, we emit `BidPlaced` instead.
	/// [/Comment-202608319]
	/// @param newValue The new value.
	event CstBidPriceDeclineMultiplierChanged(uint256 newValue);

	/// @notice Emitted when `cstBidPriceDeclineMultiplierChangeDivisor` is changed.
	/// @param newValue The new value.
	event CstBidPriceDeclineMultiplierChangeDivisorChanged(uint256 newValue);

	/// @notice Emitted when `roundLateBidDurationDivisor` is changed.
	/// @param newValue The new value.
	event RoundLateBidDurationDivisorChanged(uint256 newValue);

	/// @notice Emitted when `roundLateBidPricePremiumAmountBaseMultiplier` is changed.
	/// @param newValue The new value.
	event RoundLateBidPricePremiumAmountBaseMultiplierChanged(uint256 newValue);

	/// @notice Emitted when `roundLateBidPricePremiumAmountExponent` is changed.
	/// @param newValue The new value.
	event RoundLateBidPricePremiumAmountExponentChanged(uint256 newValue);

	/// @notice Emitted when `bidMessageLengthMaxLimit` is changed.
	/// @param newValue The new value.
	event BidMessageLengthMaxLimitChanged(uint256 newValue);

	/// @notice Emitted when `bidCstRewardAmountMultiplier` is changed.
	/// @param newValue The new value.
	event BidCstRewardAmountMultiplierChanged(uint256 newValue);

	/// @notice Emitted when `cstPrizeAmount` is changed.
	/// @param newValue The new value.
	event CstPrizeAmountChanged(uint256 newValue);

	/// @notice Emitted when `chronoWarriorEthPrizeAmountPercentage` is changed.
	/// @param newValue The new value.
	event ChronoWarriorEthPrizeAmountPercentageChanged(uint256 newValue);

	/// @notice Emitted when `raffleTotalEthPrizeAmountForBiddersPercentage` is changed.
	/// @param newValue The new value.
	event RaffleTotalEthPrizeAmountForBiddersPercentageChanged(uint256 newValue);

	/// @notice Emitted when `numRaffleEthPrizesForBidders` is changed.
	/// @param newValue The new value.
	event NumRaffleEthPrizesForBiddersChanged(uint256 newValue);

	/// @notice Emitted when `numRaffleCosmicSignatureNftsForBidders` is changed.
	/// @param newValue The new value.
	event NumRaffleCosmicSignatureNftsForBiddersChanged(uint256 newValue);

	/// @notice Emitted when `numRaffleCosmicSignatureNftsForRandomWalkNftStakers` is changed.
	/// @param newValue The new value.
	event NumRaffleCosmicSignatureNftsForRandomWalkNftStakersChanged(uint256 newValue);

	/// @notice Emitted when `cosmicSignatureNftStakingTotalEthRewardAmountPercentage` is changed.
	/// @param newValue The new value.
	event CosmicSignatureNftStakingTotalEthRewardAmountPercentageChanged(uint256 newValue);

	/// @notice Emitted when `initialDurationUntilMainPrizeDivisor` is changed.
	/// @param newValue The new value.
	event InitialDurationUntilMainPrizeDivisorChanged(uint256 newValue);

	/// @notice Emitted when `mainPrizeTimeIncrementInMicroSeconds` is changed.
	/// @param newValue The new value.
	event MainPrizeTimeIncrementInMicroSecondsChanged(uint256 newValue);

	/// @notice Emitted when `mainPrizeTimeIncrementIncreaseDivisor` is changed.
	/// @param newValue The new value.
	event MainPrizeTimeIncrementIncreaseDivisorChanged(uint256 newValue);

	/// @notice Emitted when `timeoutDurationToClaimMainPrize` is changed.
	/// @param newValue The new value.
	event TimeoutDurationToClaimMainPrizeChanged(uint256 newValue);

	/// @notice Emitted when `mainEthPrizeAmountPercentage` is changed.
	/// @param newValue The new value.
	event MainEthPrizeAmountPercentageChanged(uint256 newValue);

	/// @notice Emitted when `mainPrizeNumCosmicSignatureNfts` is changed.
	/// @param newValue The new value.
	event MainPrizeNumCosmicSignatureNftsChanged(uint256 newValue);

	/// @notice Emitted when `token` is changed.
	/// @param newValue The new value.
	event CosmicSignatureTokenAddressChanged(ICosmicSignatureToken indexed newValue);

	/// @notice Emitted when `randomWalkNft` is changed.
	/// @param newValue The new value.
	event RandomWalkNftAddressChanged(IRandomWalkNFT indexed newValue);

	/// @notice Emitted when `nft` is changed.
	/// @param newValue The new value.
	event CosmicSignatureNftAddressChanged(ICosmicSignatureNft indexed newValue);

	/// @notice Emitted when `prizesWallet` is changed.
	/// @param newValue The new value.
	event PrizesWalletAddressChanged(IPrizesWallet indexed newValue);

	/// @notice Emitted when `stakingWalletRandomWalkNft` is changed.
	/// @param newValue The new value.
	event StakingWalletRandomWalkNftAddressChanged(IStakingWalletRandomWalkNft indexed newValue);

	/// @notice Emitted when `stakingWalletCosmicSignatureNft` is changed.
	/// @param newValue The new value.
	event StakingWalletCosmicSignatureNftAddressChanged(IStakingWalletCosmicSignatureNft indexed newValue);

	/// @notice Emitted when `marketingWallet` is changed.
	/// @param newValue The new value.
	event MarketingWalletAddressChanged(address indexed newValue);

	/// @notice Emitted when `marketingWalletCstContributionAmount` is changed.
	/// @param newValue The new value.
	event MarketingWalletCstContributionAmountChanged(uint256 newValue);

	/// @notice Emitted when `charityAddress` is changed.
	/// @param newValue The new value.
	event CharityAddressChanged(address indexed newValue);

	/// @notice Emitted when `charityEthDonationAmountPercentage` is changed.
	/// @param newValue The new value.
	event CharityEthDonationAmountPercentageChanged(uint256 newValue);
}
