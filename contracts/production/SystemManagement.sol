// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

import { OwnableUpgradeableWithReservedStorageGaps } from "./OwnableUpgradeableWithReservedStorageGaps.sol";
import { AddressValidator } from "./AddressValidator.sol";
import { ICosmicSignatureToken, CosmicSignatureToken } from "./CosmicSignatureToken.sol";
import { IRandomWalkNFT, RandomWalkNFT } from "../external/RandomWalkNFT.sol";
import { ICosmicSignatureNft, CosmicSignatureNft } from "./CosmicSignatureNft.sol";
import { IPrizesWallet, PrizesWalletV2 } from "./PrizesWalletV2.sol";
import { IStakingWalletRandomWalkNft, StakingWalletRandomWalkNft } from "./StakingWalletRandomWalkNft.sol";
import { IStakingWalletCosmicSignatureNft, StakingWalletCosmicSignatureNft } from "./StakingWalletCosmicSignatureNft.sol";
import { CosmicSignatureGameStorage } from "./CosmicSignatureGameStorage.sol";
import { BiddingCommon } from "./BiddingCommon.sol";
import { MainPrizeCommon } from "./MainPrizeCommon.sol";
import { ISystemManagement } from "./interfaces/ISystemManagement.sol";

abstract contract SystemManagement is
	OwnableUpgradeableWithReservedStorageGaps,
	AddressValidator,
	CosmicSignatureGameStorage,
	BiddingCommon,
	MainPrizeCommon,
	ISystemManagement {
	function setDelayDurationBeforeRoundActivation(uint256 newValue_) external override onlyOwner /*_onlyRoundIsInactive*/ /*_onlyBeforeBidPlacedInRound*/ {
		delayDurationBeforeRoundActivation = newValue_;
		emit DelayDurationBeforeRoundActivationChanged(newValue_);
	}

	function setRoundActivationTime(uint256 newValue_) external override onlyOwner /*_onlyRoundIsInactive*/ _onlyBeforeBidPlacedInRound {
		_setRoundActivationTime(newValue_);
	}

	function setEthDutchAuctionDurationDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		_setEthDutchAuctionDurationDivisor(newValue_);
	}

	function setEthDutchAuctionEndingBidPriceDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		_setEthDutchAuctionEndingBidPriceDivisor(newValue_);
	}

	function setEthBidPriceIncreaseDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		ethBidPriceIncreaseDivisor = newValue_;
		emit EthBidPriceIncreaseDivisorChanged(newValue_);
	}

	function setEthBidRefundAmountInGasToSwallowMaxLimit(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		ethBidRefundAmountInGasToSwallowMaxLimit = newValue_;
		emit EthBidRefundAmountInGasToSwallowMaxLimitChanged(newValue_);
	}

	function setCstDutchAuctionBeginningBidPriceMinLimit(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		cstDutchAuctionBeginningBidPriceMinLimit = newValue_;

		// // [Comment-202607016]
		// // This would be a way to fix the Comment-202504212 issue.
		// // But the existing imperfect logic is really good enough as is,
		// // because we have no plans to change `cstDutchAuctionBeginningBidPriceMinLimit`, and even if we do change it,
		// // it's not too bad and maybe even more correct if `nextRoundFirstCstDutchAuctionBeginningBidPrice` stays unchanged.
		// // So keeping it simple.
		// // [/Comment-202607016]
		// if (newValue_ > nextRoundFirstCstDutchAuctionBeginningBidPrice) {
		// 	nextRoundFirstCstDutchAuctionBeginningBidPrice = newValue_;
		// }

		emit CstDutchAuctionBeginningBidPriceMinLimitChanged(newValue_);
	}

	function setCstBidPriceDeclineMultiplier(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		cstBidPriceDeclineMultiplier = newValue_;
		emit CstBidPriceDeclineMultiplierChanged(newValue_);
	}

	function setCstBidPriceDeclineMultiplierChangeDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		cstBidPriceDeclineMultiplierChangeDivisor = newValue_;
		emit CstBidPriceDeclineMultiplierChangeDivisorChanged(newValue_);
	}

	function setRoundLateBidDurationDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		roundLateBidDurationDivisor = newValue_;
		emit RoundLateBidDurationDivisorChanged(newValue_);
	}

	function setRoundLateBidPricePremiumAmountBaseMultiplier(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		roundLateBidPricePremiumAmountBaseMultiplier = newValue_;
		emit RoundLateBidPricePremiumAmountBaseMultiplierChanged(newValue_);
	}

	function setRoundLateBidPricePremiumAmountExponent(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		roundLateBidPricePremiumAmountExponent = newValue_;
		emit RoundLateBidPricePremiumAmountExponentChanged(newValue_);
	}

	function setBidMessageLengthMaxLimit(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		bidMessageLengthMaxLimit = newValue_;
		emit BidMessageLengthMaxLimitChanged(newValue_);
	}

	function setBidCstRewardAmountMultiplier(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		bidCstRewardAmountMultiplier = newValue_;
		emit BidCstRewardAmountMultiplierChanged(newValue_);
	}

	function setCstPrizeAmount(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		cstPrizeAmount = newValue_;
		emit CstPrizeAmountChanged(newValue_);
	}

	function setChronoWarriorEthPrizeAmountPercentage(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		chronoWarriorEthPrizeAmountPercentage = newValue_;
		emit ChronoWarriorEthPrizeAmountPercentageChanged(newValue_);
	}

	function setRaffleTotalEthPrizeAmountForBiddersPercentage(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		raffleTotalEthPrizeAmountForBiddersPercentage = newValue_;
		emit RaffleTotalEthPrizeAmountForBiddersPercentageChanged(newValue_);
	}

	function setNumRaffleEthPrizesForBidders(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		numRaffleEthPrizesForBidders = newValue_;
		emit NumRaffleEthPrizesForBiddersChanged(newValue_);
	}

	function setNumRaffleCosmicSignatureNftsForBidders(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		numRaffleCosmicSignatureNftsForBidders = newValue_;
		emit NumRaffleCosmicSignatureNftsForBiddersChanged(newValue_);
	}

	function setNumRaffleCosmicSignatureNftsForRandomWalkNftStakers(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		numRaffleCosmicSignatureNftsForRandomWalkNftStakers = newValue_;
		emit NumRaffleCosmicSignatureNftsForRandomWalkNftStakersChanged(newValue_);
	}

	function setCosmicSignatureNftStakingTotalEthRewardAmountPercentage(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		cosmicSignatureNftStakingTotalEthRewardAmountPercentage = newValue_;
		emit CosmicSignatureNftStakingTotalEthRewardAmountPercentageChanged(newValue_);
	}

	function setInitialDurationUntilMainPrizeDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		initialDurationUntilMainPrizeDivisor = newValue_;
		emit InitialDurationUntilMainPrizeDivisorChanged(newValue_);
	}

	function setMainPrizeTimeIncrementInMicroSeconds(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		_setMainPrizeTimeIncrementInMicroSeconds(newValue_);
	}

	function setMainPrizeTimeIncrementIncreaseDivisor(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		mainPrizeTimeIncrementIncreaseDivisor = newValue_;
		emit MainPrizeTimeIncrementIncreaseDivisorChanged(newValue_);
	}

	function setTimeoutDurationToClaimMainPrize(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		timeoutDurationToClaimMainPrize = newValue_;
		emit TimeoutDurationToClaimMainPrizeChanged(newValue_);
	}

	function setMainEthPrizeAmountPercentage(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		mainEthPrizeAmountPercentage = newValue_;
		emit MainEthPrizeAmountPercentageChanged(newValue_);
	}

	function setMainPrizeNumCosmicSignatureNfts(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		mainPrizeNumCosmicSignatureNfts = newValue_;
		emit MainPrizeNumCosmicSignatureNftsChanged(newValue_);
	}

	function setCosmicSignatureToken(ICosmicSignatureToken newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(address(newValue_)) {
		token = CosmicSignatureToken(address(newValue_));
		emit CosmicSignatureTokenAddressChanged(newValue_);
	}

	function setRandomWalkNft(IRandomWalkNFT newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(address(newValue_)) {
		randomWalkNft = RandomWalkNFT(address(newValue_));
		emit RandomWalkNftAddressChanged(newValue_);
	}

	function setCosmicSignatureNft(ICosmicSignatureNft newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(address(newValue_)) {
		nft = CosmicSignatureNft(address(newValue_));
		emit CosmicSignatureNftAddressChanged(newValue_);
	}

	function setPrizesWallet(IPrizesWallet newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(address(newValue_)) {
		prizesWallet = PrizesWalletV2(address(newValue_));
		emit PrizesWalletAddressChanged(newValue_);
	}

	function setStakingWalletRandomWalkNft(IStakingWalletRandomWalkNft newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(address(newValue_)) {
		stakingWalletRandomWalkNft = StakingWalletRandomWalkNft(address(newValue_));
		emit StakingWalletRandomWalkNftAddressChanged(newValue_);
	}

	function setStakingWalletCosmicSignatureNft(IStakingWalletCosmicSignatureNft newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(address(newValue_)) {
		stakingWalletCosmicSignatureNft = StakingWalletCosmicSignatureNft(address(newValue_));
		emit StakingWalletCosmicSignatureNftAddressChanged(newValue_);
	}

	function setMarketingWallet(address newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(newValue_) {
		marketingWallet = newValue_;
		emit MarketingWalletAddressChanged(newValue_);
	}

	function setMarketingWalletCstContributionAmount(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		marketingWalletCstContributionAmount = newValue_;
		emit MarketingWalletCstContributionAmountChanged(newValue_);
	}

	function setCharityAddress(address newValue_) external override
		onlyOwner
		_onlyRoundIsInactive
		_providedAddressIsNonZero(newValue_) {
		charityAddress = newValue_;
		emit CharityAddressChanged(newValue_);
	}

	function setCharityEthDonationAmountPercentage(uint256 newValue_) external override onlyOwner _onlyRoundIsInactive {
		charityEthDonationAmountPercentage = newValue_;
		emit CharityEthDonationAmountPercentageChanged(newValue_);
	}
}
