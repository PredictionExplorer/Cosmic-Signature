// #region

// SPDX-License-Identifier: CC0-1.0
pragma solidity =0.8.34;

// #endregion
// #region

// // #enable_asserts // #disable_smtchecker import "hardhat/console.sol";
import { Panic as OpenZeppelinPanic } from "@openzeppelin/contracts/utils/Panic.sol";
import { ReentrancyGuardTransientUpgradeable } from "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardTransientUpgradeable.sol";
import { OwnableUpgradeableWithReservedStorageGaps } from "./OwnableUpgradeableWithReservedStorageGaps.sol";
import { CosmicSignatureErrors } from "./libraries/CosmicSignatureErrors.sol";
import { CosmicSignatureEvents } from "./libraries/CosmicSignatureEvents.sol";
import { CosmicSignatureHelpers } from "./libraries/CosmicSignatureHelpers.sol";
import { RandomNumberHelpers } from "./libraries/RandomNumberHelpers.sol";
import { BidRaffleWeightHelpers } from "./libraries/BidRaffleWeightHelpers.sol";
import { ICosmicSignatureToken } from "./interfaces/ICosmicSignatureToken.sol";
import { IPrizesWallet } from "./interfaces/IPrizesWallet.sol";
import { CosmicSignatureGameStorage } from "./CosmicSignatureGameStorage.sol";
import { BiddingCommon } from "./BiddingCommon.sol";
import { MainPrizeCommon } from "./MainPrizeCommon.sol";
import { BidStatistics } from "./BidStatistics.sol";
import { SecondaryPrizes } from "./SecondaryPrizes.sol";
import { IMainPrize } from "./interfaces/IMainPrize.sol";

// #endregion
// #region

abstract contract MainPrize is
	ReentrancyGuardTransientUpgradeable,
	OwnableUpgradeableWithReservedStorageGaps,
	CosmicSignatureGameStorage,
	BiddingCommon,
	MainPrizeCommon,
	BidStatistics,
	SecondaryPrizes,
	IMainPrize {
	// #region `claimMainPrize`

	/// @dev Comment-202411169 relates and/or applies.
	/// Comment-202411078 relates and/or applies.
	///
	/// Symbols Accessed by `claimMainPrize`, `_distributePrizes`, `_pickRaffleWinnerAddress`, `_prepareNextRound`:
	///    `OpenZeppelinPanic`.
	///    `nonReentrant`.
	///    `_msgSender`.
	///    `CosmicSignatureErrors`.
	///    `CosmicSignatureEvents`.
	///    `CosmicSignatureHelpers.tryIncreaseValueExponentially`.
	///    `CosmicSignatureHelpers.transferEthTo`.
	///    `RandomNumberHelpers.RandomNumberSeedWrapper`.
	///    `RandomNumberHelpers` methods.
	///    `BidRaffleWeightHelpers`.
	///    `ICosmicSignatureToken.MintSpec`.
	///    `IPrizesWallet.EthDeposit`.
	///    // `BidInfo`.
	///    `RoundStats`.
	///    `lastCstBidderAddress`.
	///    `roundStats`.
	///    `enduranceChampionAddress`.
	///    // `enduranceChampionDuration`
	///    // `chronoStartTimeStamp`
	///    `chronoWarriorAddress`.
	///    `chronoWarriorDuration`.
	///    `roundNum`.
	///    `delayDurationBeforeRoundActivation`.
	///    `roundActivationTime`.
	///    // `cstDutchAuctionBeginningBidPrice`.
	///    // `nextRoundFirstCstDutchAuctionBeginningBidPrice`.
	///    `cstPrizeAmount`.
	///    `numRaffleEthPrizesForBidders`.
	///    `numRaffleCosmicSignatureNftsForBidders`.
	///    `numRaffleCosmicSignatureNftsForRandomWalkNftStakers`.
	///    `mainPrizeTime`.
	///    `mainPrizeTimeIncrementInMicroSeconds`.
	///    `mainPrizeTimeIncrementIncreaseDivisor`.
	///    `timeoutDurationToClaimMainPrize`.
	///    `token`.
	///    `nft`.
	///    `prizesWallet`.
	///    `stakingWalletRandomWalkNft`.
	///    `stakingWalletCosmicSignatureNft`.
	///    `marketingWallet`.
	///    `marketingWalletCstContributionAmount`.
	///    `charityAddress`.
	///    `mainPrizeNumCosmicSignatureNfts`.
	///    `_setRoundActivationTime`.
	///    `_getBidCstRewardAmountAdvanced`.
	///    `getDurationUntilMainPrize`.
	///    `_setMainPrizeTimeIncrementInMicroSeconds`.
	///    `getLastBidderAddress`.
	///    `_updateChampionsIfNeeded`.
	///    `_updateChronoWarriorIfNeeded`.
	///    `_updateRoundStatsOnMainPrizeClaim`.
	///    `LastCstBidderPrizePaid`.
	///    `EnduranceChampionPrizePaid`.
	///    `ChronoWarriorPrizePaid`.
	///    `RaffleWinnerBidderEthPrizeAllocated`.
	///    `RaffleWinnerPrizePaid`.
	///    `getChronoWarriorEthPrizeAmount`.
	///    `getRaffleTotalEthPrizeAmountForBidders`.
	///    `getCosmicSignatureNftStakingTotalEthRewardAmount`.
	///    `MainPrizeClaimed`.
	///    `_distributePrizes`.
	///    `_prepareNextRound`.
	///    `getMainEthPrizeAmount`.
	///    `getCharityEthDonationAmount`.
	///    `_pickRaffleWinnerAddress`.
	function claimMainPrize() external override nonReentrant /*_onlyRoundIsActive*/ {
		// #region

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// #region

			address lastBidderAddress_ = getLastBidderAddress();
			if (_msgSender() == lastBidderAddress_) {
				// Comment-202411169 relates.
				// #enable_asserts assert(lastBidderAddress_ != address(0));

				if ( ! (block.timestamp >= mainPrizeTime) ) {
					revert CosmicSignatureErrors.MainPrizeEarlyClaim(/* "Not enough time has elapsed.", */ mainPrizeTime, block.timestamp);
				}
			} else {
				// Comment-202411169 relates.
				if ( ! (lastBidderAddress_ != address(0)) ) {
					revert CosmicSignatureErrors.NoBidsPlacedInCurrentRound(/* "There have been no bids in the current bidding round yet." */);
				}

				int256 durationUntilOperationIsPermitted_ = getDurationUntilMainPrize() + int256(timeoutDurationToClaimMainPrize);
				if ( ! (durationUntilOperationIsPermitted_ <= int256(0)) ) {
					revert
						CosmicSignatureErrors.MainPrizeClaimDenied(
							// "Only the last bidder is permitted to claim the bidding round main prize before a timeout expires.",
							lastBidderAddress_,
							_msgSender(),
							uint256(durationUntilOperationIsPermitted_)
						);
				}
			}

			// Comment-202411169 applies.
			// #enable_asserts assert(block.timestamp >= roundActivationTime);

			// #endregion
			// #region

			// [Comment-202701039]
			// The champion updates and the bid CST reward use the last bidder
			// even if someone else claims the main prize (Comment-202411254).
			// [/Comment-202701039]
			_updateChampionsIfNeeded(lastBidderAddress_);
			bool isSameBid_ = _updateChronoWarriorIfNeeded(block.timestamp);

			_updateRoundStatsOnMainPrizeClaim(isSameBid_);
			_distributePrizes(lastBidderAddress_);
			_prepareNextRound();

			// #endregion
		}

		// #endregion
	}

	// #endregion
	// #region `_distributePrizes`

	function _distributePrizes(address lastBidderAddress_) private {
		// #region

		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			// #region

			// Issue. It appears that the optimization idea described in Comment-202502077 would be difficult to implement here.
			RandomNumberHelpers.RandomNumberSeedWrapper memory randomNumberSeedWrapper_;

			// Remember about Comment-202503254!
			randomNumberSeedWrapper_.value = RandomNumberHelpers.generateRandomNumberSeed();

			RoundStats storage roundStatsReference_ = roundStats[roundNum];
			uint256 timeoutTimeToWithdrawSecondaryPrizes_;

			// [Comment-202501161]
			// It's important to calculate this before ETH transfers change our ETH balance.
			// [/Comment-202501161]
			// This can potentially be zero.
			uint256 mainEthPrizeAmount_ = getMainEthPrizeAmount();

			// Comment-202501161 applies.
			// This can potentially be zero.
			uint256 chronoWarriorEthPrizeAmount_ = getChronoWarriorEthPrizeAmount();

			// #endregion
			// #region

			{
				// #region

				// Comment-202501161 applies.
				// This can potentially be zero.
				uint256 charityEthDonationAmount_ = getCharityEthDonationAmount();

				// Comment-202501161 applies.
				// This can potentially be zero.
				uint256 cosmicSignatureNftStakingTotalEthRewardAmount_ = getCosmicSignatureNftStakingTotalEthRewardAmount();

				// Comment-202501161 applies.
				// This can potentially be zero.
				uint256 raffleTotalEthPrizeAmountForBidders_ = getRaffleTotalEthPrizeAmountForBidders();

				// #endregion
				// #region

				{
					// #region

					uint256 ethDepositIndex_ = numRaffleEthPrizesForBidders;

					// ETH deposits to make to `prizesWallet`.
					// This doesn't include `_msgSender()`, that's the main prize beneficiary, with their main ETH prize.
					// At the same time, this does include any secondary prizes `_msgSender()` has won.
					// So one might want instead of depositing those prizes to `prizesWallet`
					// to transfer them directly to `_msgSender()` near Comment-202501183.
					// But keeping it simple.
					// Items:
					//    `numRaffleEthPrizesForBidders` items. Bidders.
					//    1 item. `chronoWarriorAddress`.
					IPrizesWallet.EthDeposit[] memory ethDeposits_ = new IPrizesWallet.EthDeposit[](ethDepositIndex_ + 1);

					// This can potentially be zero.
					uint256 ethDepositsTotalAmount_ = 0;

					// #endregion
					// #region ETH For Chrono-Warrior

					{
						// Comment-202511097 relates.
						// #enable_asserts assert(ethDepositIndex_ == numRaffleEthPrizesForBidders);

						IPrizesWallet.EthDeposit memory ethDepositReference_ = ethDeposits_[ethDepositIndex_];
						ethDepositReference_.prizeWinnerAddress = chronoWarriorAddress;
						ethDepositReference_.amount = chronoWarriorEthPrizeAmount_;
						ethDepositsTotalAmount_ += chronoWarriorEthPrizeAmount_;
					}

					// #endregion
					// #region ETH For Random Bidders

					{
						// #enable_asserts assert(numRaffleEthPrizesForBidders > 0);
						// #enable_asserts assert(ethDepositIndex_ == numRaffleEthPrizesForBidders);

						// This can potentially be zero.
						uint256 raffleEthPrizeAmountForBidder_ = raffleTotalEthPrizeAmountForBidders_ / ethDepositIndex_;

						ethDepositsTotalAmount_ += raffleEthPrizeAmountForBidder_ * ethDepositIndex_;
						do {
							address raffleWinnerAddress_ = _pickRaffleWinnerAddress(roundStatsReference_, randomNumberSeedWrapper_);
							-- ethDepositIndex_;
							IPrizesWallet.EthDeposit memory ethDepositReference_ = ethDeposits_[ethDepositIndex_];
							ethDepositReference_.prizeWinnerAddress = raffleWinnerAddress_;
							ethDepositReference_.amount = raffleEthPrizeAmountForBidder_;
							emit RaffleWinnerBidderEthPrizeAllocated(
								roundNum,

								// Comment-202511097 applies.
								ethDepositIndex_,

								raffleWinnerAddress_,
								raffleEthPrizeAmountForBidder_
							);
						} while (ethDepositIndex_ > 0);
					}

					// #endregion
					// #region

					// All calculations marked with Comment-202501161 must be made before this.
					timeoutTimeToWithdrawSecondaryPrizes_ =
						prizesWallet.registerRoundEndAndDepositEthMany
							{value: ethDepositsTotalAmount_}
							(roundNum, _msgSender(), ethDeposits_);

					// #endregion
				}

				// #endregion
				// #region ETH For CS NFT Stakers

				try stakingWalletCosmicSignatureNft.deposit{value: cosmicSignatureNftStakingTotalEthRewardAmount_}(roundNum) {
					// Doing nothing.
					// [Comment-202511102]
					// There is no event to emit around here.
					// [/Comment-202511102]
				} catch Panic(uint256 panicCode_) {
					// Comment-202410161 relates.
					if (panicCode_ != OpenZeppelinPanic.DIVISION_BY_ZERO) {
						OpenZeppelinPanic.panic(panicCode_);
					}
				}

				// #endregion
				// #region

				// [Comment-202411077]
				// ETH For Charity.
				// If somehow ETH receive by charity reverts we won't revert the transaction.
				// It appears to be impossible to abuse this logic by something like the 63/64 rule or calling us too deep in the stack,
				// at least given that near Comment-202501183 there is similar logic to transfer main ETH prize which would revert as well.
				// Comment-202411078 relates and/or applies.
				// [/Comment-202411077]
				{
					// I don't want to spend gas to `require` this.
					// But if I did, this would be a wrong place for this validation.
					// #enable_asserts assert(charityAddress != address(0));

					// Comment-202502043 applies.
					(bool isSuccess_, ) = charityAddress.call{value: charityEthDonationAmount_}("");

					if (isSuccess_) {
						emit CosmicSignatureEvents.FundsTransferredToCharity(charityAddress, charityEthDonationAmount_);
					} else {
						emit CosmicSignatureEvents.EthTransferToCharityFailed(charityAddress, charityEthDonationAmount_);
					}
				}

				// #endregion
			}

			// #endregion
			// #region

			// [Comment-202501183]
			// Main ETH Prize For Main Prize Beneficiary.
			// If this fails, one might want to transfer the funds to `prizesWallet`.
			// Another option would be to transfer the funds there unconditionally.
			// But keeping it simple.
			// [/Comment-202501183]
			CosmicSignatureHelpers.transferEthTo(payable(_msgSender()), mainEthPrizeAmount_);

			// #endregion
			// #region

			{
				// #region

				// #enable_asserts assert(numRaffleCosmicSignatureNftsForRandomWalkNftStakers > 0);

				// This can potentially be empty.
				address[] memory luckyStakerAddresses_ =
					stakingWalletRandomWalkNft.pickRandomStakerAddressesIfPossible(
						numRaffleCosmicSignatureNftsForRandomWalkNftStakers,
						randomNumberSeedWrapper_.value ^ 0x7c6eeb003d4a6dc5ebf549935c6ffb814ba1f060f1af8a0b11c2aa94a8e716e4
					);

				// [Comment-202511104]
				// Each secondary prize below the main prize beneficiary index in Comment-202606011 gets 1 CST and 1 CS NFT mint.
				// This counts the optional last CST bidder, the Endurance Champion, the Chrono-Warrior, and raffle winners.
				// [/Comment-202511104]
				uint256 mainPrizeBeneficiaryMintSpecIndex_ =
					((lastCstBidderAddress != address(0)) ? 3 : 2) + numRaffleCosmicSignatureNftsForBidders + luckyStakerAddresses_.length;

				// [Comment-202511094]
				// The main prize CST mint and the beneficiary's first CS NFT share an index.
				// In addition, `cosmicSignatureTokenMintSpecs_` has entries for `MarketingWallet` and, if needed, a separate bid CST reward.
				// Comment-202511104 relates.
				// [/Comment-202511094]
				address[] memory cosmicSignatureNftOwnerAddresses_ = new address[](mainPrizeBeneficiaryMintSpecIndex_ + mainPrizeNumCosmicSignatureNfts);

				// Comment-202701039 applies.
				uint256 bidCstRewardAmount_ = _getBidCstRewardAmountAdvanced(lastBidderAddress_, int256(0));

				bool mintBidCstRewardSeparately_ = lastBidderAddress_ != _msgSender();

				// [Comment-202606011]
				// CST minting specs in ascending array index order. `token.mintMany` mints in reverse order.
				//    0 or 1 items. `lastCstBidderAddress`.
				//    1 item. `enduranceChampionAddress`.
				//    1 item. `chronoWarriorAddress`.
				//    `numRaffleCosmicSignatureNftsForBidders` items. Bidders.
				//    0 or `numRaffleCosmicSignatureNftsForRandomWalkNftStakers` items. RW NFT stakers.
				//    1 item. `_msgSender()`, the main prize beneficiary, including the bid CST reward if the last bidder claims (Comment-202411254 and Comment-202701039).
				//    1 item. `marketingWallet`.
				//    0 or 1 items. `lastBidderAddress_` if someone else claims (Comment-202411254 and Comment-202701039).
				// [/Comment-202606011]
				// Comment-202511094 applies.
				ICosmicSignatureToken.MintSpec[] memory cosmicSignatureTokenMintSpecs_ =
					new ICosmicSignatureToken.MintSpec[](mainPrizeBeneficiaryMintSpecIndex_ + (mintBidCstRewardSeparately_ ? 3 : 2));

				// #endregion
				// #region Preparing To Mint CSTs And CS NFTs

				{
					// #region

					uint256 cosmicSignatureTokenMintSpecIndex_ = mainPrizeBeneficiaryMintSpecIndex_;

					// #endregion
					// #region CST For `MarketingWallet`

					{
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_ + 1];
						cosmicSignatureTokenMintSpec_.account = marketingWallet;
						cosmicSignatureTokenMintSpec_.value = marketingWalletCstContributionAmount;

						// Comment-202511102 applies.
					}

					// #endregion
					// #region CST, CS NFTs For Main Prize Beneficiary; Bid CST Reward For Last Bidder

					{
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						cosmicSignatureTokenMintSpec_.account = _msgSender();
						cosmicSignatureTokenMintSpec_.value = cstPrizeAmount;
						if (mintBidCstRewardSeparately_) {
							cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_ + 2];
							cosmicSignatureTokenMintSpec_.account = lastBidderAddress_;
							cosmicSignatureTokenMintSpec_.value = bidCstRewardAmount_;
						} else {
							cosmicSignatureTokenMintSpec_.value += bidCstRewardAmount_;
						}
						// #enable_asserts assert(mainPrizeNumCosmicSignatureNfts > 0);
						// #enable_asserts assert(cosmicSignatureNftOwnerAddresses_.length - cosmicSignatureTokenMintSpecIndex_ == mainPrizeNumCosmicSignatureNfts);
						// // #enable_asserts // #disable_smtchecker console.log("202609266");

						// This loop makes `mainPrizeNumCosmicSignatureNfts` iterations.
						for (uint256 cosmicSignatureNftIndex_ = cosmicSignatureNftOwnerAddresses_.length; ; ) {
							-- cosmicSignatureNftIndex_;
							// // #enable_asserts // #disable_smtchecker console.log("202609267", cosmicSignatureNftIndex_);
							cosmicSignatureNftOwnerAddresses_[cosmicSignatureNftIndex_] = _msgSender();
							if (cosmicSignatureNftIndex_ <= cosmicSignatureTokenMintSpecIndex_) {
								// #enable_asserts assert(cosmicSignatureNftIndex_ == cosmicSignatureTokenMintSpecIndex_);
								break;
							}
						}

						// // #enable_asserts // #disable_smtchecker console.log("202609268");
					}

					// #endregion
					// #region CSTs, CS NFTs For Random RW NFT Stakers

					// #enable_asserts assert(numRaffleCosmicSignatureNftsForRandomWalkNftStakers > 0);
					// #enable_asserts assert(
					// #enable_asserts 	luckyStakerAddresses_.length == 0 ||
					// #enable_asserts 	luckyStakerAddresses_.length == numRaffleCosmicSignatureNftsForRandomWalkNftStakers
					// #enable_asserts );
					for (uint256 luckyStakerIndex_ = luckyStakerAddresses_.length; luckyStakerIndex_ > 0; ) {
						-- luckyStakerIndex_;
						address luckyStakerAddress_ = luckyStakerAddresses_[luckyStakerIndex_];
						// #enable_asserts assert(luckyStakerAddress_ != address(0));
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						cosmicSignatureTokenMintSpec_.account = luckyStakerAddress_;
						cosmicSignatureTokenMintSpec_.value = cstPrizeAmount;
						cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_] = luckyStakerAddress_;
					}

					// #endregion
					// #region CSTs, CS NFTs For Random Bidders

					// #enable_asserts assert(numRaffleCosmicSignatureNftsForBidders > 0);
					for (uint256 raffleWinnerIndex_ = numRaffleCosmicSignatureNftsForBidders; ; ) {
						address raffleWinnerAddress_ = _pickRaffleWinnerAddress(roundStatsReference_, randomNumberSeedWrapper_);
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						cosmicSignatureTokenMintSpec_.account = raffleWinnerAddress_;
						cosmicSignatureTokenMintSpec_.value = cstPrizeAmount;
						cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_] = raffleWinnerAddress_;
						if (( -- raffleWinnerIndex_ ) <= 0) {
							break;
						}
					}

					// #endregion
					// #region CST, CS NFT For Chrono-Warrior

					{
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						cosmicSignatureTokenMintSpec_.account = chronoWarriorAddress;
						cosmicSignatureTokenMintSpec_.value = cstPrizeAmount;
						cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_] = chronoWarriorAddress;
					}

					// #endregion
					// #region CST, CS NFT For Endurance Champion

					{
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						cosmicSignatureTokenMintSpec_.account = enduranceChampionAddress;
						cosmicSignatureTokenMintSpec_.value = cstPrizeAmount;
						cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_] = enduranceChampionAddress;
					}

					// #endregion
					// #region CST, CS NFT For The Last CST Bidder

					if (cosmicSignatureTokenMintSpecIndex_ > 0) {
						// #enable_asserts assert(cosmicSignatureTokenMintSpecIndex_ == 1);
						// #enable_asserts assert(lastCstBidderAddress != address(0));
						// -- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[0];
						cosmicSignatureTokenMintSpec_.account = lastCstBidderAddress;
						cosmicSignatureTokenMintSpec_.value = cstPrizeAmount;
						cosmicSignatureNftOwnerAddresses_[0] = lastCstBidderAddress;
					} else {
						// #enable_asserts assert(cosmicSignatureTokenMintSpecIndex_ == 0);
						// #enable_asserts assert(lastCstBidderAddress == address(0));
					}

					// #endregion
					// #region //

					// // #enable_asserts assert(cosmicSignatureTokenMintSpecIndex_ == 0);

					// #endregion
				}

				// #endregion
				// #region Minting CSTs And CS NFTs

				token.mintMany(cosmicSignatureTokenMintSpecs_);
				uint256 firstCosmicSignatureNftId_ =
					nft.mintMany(
						roundNum,
						cosmicSignatureNftOwnerAddresses_,
						randomNumberSeedWrapper_.value ^ 0x2a8612ecb5cb17da87f8befda0480288e2d053de55d9d7d4dc4899077cf5aeda
					);

				// #endregion
				// #region Processing CS NFTs, Emitting Events, Etc.

				{
					// #region

					uint256 cosmicSignatureTokenMintSpecIndex_ = mainPrizeBeneficiaryMintSpecIndex_;

					// #endregion
					// #region CST For `MarketingWallet`

					{
						// #enable_asserts ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_ + 1];
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.account == marketingWallet);
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == marketingWalletCstContributionAmount);

						// Comment-202511102 applies.
					}

					// #endregion
					// #region

					uint256 cosmicSignatureNftId_;

					// #endregion
					// #region ETH, CST, CS NFTs For Main Prize Beneficiary; Bid CST Reward For Last Bidder

					{
						// #enable_asserts ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.account == _msgSender());
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == cstPrizeAmount + (mintBidCstRewardSeparately_ ? 0 : bidCstRewardAmount_));
						// #enable_asserts assert(mainPrizeNumCosmicSignatureNfts > 0);
						// #enable_asserts assert(cosmicSignatureNftOwnerAddresses_.length - cosmicSignatureTokenMintSpecIndex_ == mainPrizeNumCosmicSignatureNfts);
						// #enable_asserts uint256 testingRandomNumber_ = RandomNumberHelpers.generateRandomNumber(randomNumberSeedWrapper_.value ^ 0xf31b8a99e26873fa8f00ea66784b5282292f4eb27ac79baa2caf1f7efd2b0e8a);
						// #enable_asserts assert(cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_ + testingRandomNumber_ % mainPrizeNumCosmicSignatureNfts] == _msgSender());
						cosmicSignatureNftId_ = firstCosmicSignatureNftId_ + cosmicSignatureTokenMintSpecIndex_;
						emit MainPrizeClaimed(
							roundNum,
							_msgSender(),
							mainEthPrizeAmount_,
							cstPrizeAmount,
							bidCstRewardAmount_,
							cosmicSignatureNftId_,
							cosmicSignatureNftOwnerAddresses_.length - cosmicSignatureTokenMintSpecIndex_,
							timeoutTimeToWithdrawSecondaryPrizes_
						);
					}

					// #endregion
					// #region CSTs, CS NFTs For Random RW NFT Stakers

					// #enable_asserts assert(numRaffleCosmicSignatureNftsForRandomWalkNftStakers > 0);
					// #enable_asserts assert(
					// #enable_asserts 	luckyStakerAddresses_.length == 0 ||
					// #enable_asserts 	luckyStakerAddresses_.length == numRaffleCosmicSignatureNftsForRandomWalkNftStakers
					// #enable_asserts );
					for (uint256 luckyStakerIndex_ = luckyStakerAddresses_.length; luckyStakerIndex_ > 0; ) {
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						address luckyStakerAddress_ = cosmicSignatureTokenMintSpec_.account;
						// #enable_asserts assert(luckyStakerAddress_ != address(0));
						-- luckyStakerIndex_;
						// #enable_asserts assert(luckyStakerAddress_ == luckyStakerAddresses_[luckyStakerIndex_]);
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == cstPrizeAmount);
						// #enable_asserts assert(luckyStakerAddress_ == cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_]);
						-- cosmicSignatureNftId_;
						emit RaffleWinnerPrizePaid(
							roundNum,
							true,
							luckyStakerIndex_,
							luckyStakerAddress_,
							cosmicSignatureTokenMintSpec_.value,
							cosmicSignatureNftId_
						);
					}

					// #endregion
					// #region CSTs, CS NFTs For Random Bidders

					// #enable_asserts assert(numRaffleCosmicSignatureNftsForBidders > 0);
					for (uint256 raffleWinnerIndex_ = numRaffleCosmicSignatureNftsForBidders; ; ) {
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						address raffleWinnerAddress_ = cosmicSignatureTokenMintSpec_.account;
						// #enable_asserts assert(raffleWinnerAddress_ != address(0));
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == cstPrizeAmount);
						// #enable_asserts assert(raffleWinnerAddress_ == cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_]);
						-- raffleWinnerIndex_;
						-- cosmicSignatureNftId_;
						emit RaffleWinnerPrizePaid(
							roundNum,
							false,
							raffleWinnerIndex_,
							raffleWinnerAddress_,
							cosmicSignatureTokenMintSpec_.value,
							cosmicSignatureNftId_
						);
						if (raffleWinnerIndex_ <= 0) {
							break;
						}
					}

					// #endregion
					// #region ETH, CST, CS NFT For Chrono-Warrior

					{
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.account == chronoWarriorAddress);
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == cstPrizeAmount);
						// #enable_asserts assert(cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_] == chronoWarriorAddress);
						-- cosmicSignatureNftId_;
						emit ChronoWarriorPrizePaid(
							roundNum,

							// Comment-202511097 applies.
							numRaffleEthPrizesForBidders,

							cosmicSignatureTokenMintSpec_.account,
							chronoWarriorEthPrizeAmount_,
							cosmicSignatureTokenMintSpec_.value,
							cosmicSignatureNftId_
						);
					}

					// #endregion
					// #region CST, CS NFT For Endurance Champion

					{
						-- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[cosmicSignatureTokenMintSpecIndex_];
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.account == enduranceChampionAddress);
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == cstPrizeAmount);
						// #enable_asserts assert(cosmicSignatureNftOwnerAddresses_[cosmicSignatureTokenMintSpecIndex_] == enduranceChampionAddress);
						-- cosmicSignatureNftId_;
						emit EnduranceChampionPrizePaid(
							roundNum,
							cosmicSignatureTokenMintSpec_.account,
							cosmicSignatureTokenMintSpec_.value,
							cosmicSignatureNftId_
						);
					}

					// #endregion
					// #region CST, CS NFT For The Last CST Bidder

					if (cosmicSignatureTokenMintSpecIndex_ > 0) {
						// #enable_asserts assert(cosmicSignatureTokenMintSpecIndex_ == 1);
						// #enable_asserts assert(lastCstBidderAddress != address(0));
						// -- cosmicSignatureTokenMintSpecIndex_;
						ICosmicSignatureToken.MintSpec memory cosmicSignatureTokenMintSpec_ = cosmicSignatureTokenMintSpecs_[0];
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.account == lastCstBidderAddress);
						// #enable_asserts assert(cosmicSignatureTokenMintSpec_.value == cstPrizeAmount);
						// #enable_asserts assert(cosmicSignatureNftOwnerAddresses_[0] == lastCstBidderAddress);
						// -- cosmicSignatureNftId_;
						// #enable_asserts assert(cosmicSignatureNftId_ == firstCosmicSignatureNftId_ + 1);
						emit LastCstBidderPrizePaid(
							roundNum,
							cosmicSignatureTokenMintSpec_.account,
							cosmicSignatureTokenMintSpec_.value,
							firstCosmicSignatureNftId_
						);
					} else {
						// #enable_asserts assert(cosmicSignatureTokenMintSpecIndex_ == 0);
						// #enable_asserts assert(lastCstBidderAddress == address(0));
						// #enable_asserts assert(cosmicSignatureNftId_ == firstCosmicSignatureNftId_);
					}

					// #endregion
					// #region //

					// // #enable_asserts assert(cosmicSignatureTokenMintSpecIndex_ == 0);
					// // #enable_asserts assert(cosmicSignatureNftId_ == firstCosmicSignatureNftId_ + 1);

					// #endregion
				}

				// #endregion
			}

			// #endregion
		}

		// #endregion
	}

	// #endregion
	// #region `_pickRaffleWinnerAddress`

	/// @notice Picks a bid with probability proportional to its raffle weight and returns its bidder.
	function _pickRaffleWinnerAddress(
		RoundStats storage roundStatsReference_,
		RandomNumberHelpers.RandomNumberSeedWrapper memory randomNumberSeedWrapper_
	) private view returns (address) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			uint256 randomNumber_ = RandomNumberHelpers.generateRandomNumber(randomNumberSeedWrapper_);
			uint256 bidRaffleTotalWeight_ = BidRaffleWeightHelpers.getTotalWeight(roundStatsReference_);
			// #enable_asserts assert(bidRaffleTotalWeight_ > 0);
			uint256 raffleWinnerBidIndex_ = BidRaffleWeightHelpers.findBidIndex(roundStatsReference_, randomNumber_ % bidRaffleTotalWeight_);
			address raffleWinnerAddress_ = roundStatsReference_.bidsInfo[raffleWinnerBidIndex_].bidderAddress;
			// #enable_asserts assert(raffleWinnerAddress_ != address(0));
			return raffleWinnerAddress_;
		}
	}

	// #endregion
	// #region `_prepareNextRound`

	function _prepareNextRound() private {
		// Comment-202606235 relates and/or applies.
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */

		{
			// lastBidType = BidType.ETH;
			lastCstBidderAddress = address(0);
			enduranceChampionAddress = address(0);

			// // [Comment-202605307]
			// // It's unnecessary to reset this.
			// // The first Endurance Champion assignment in the next round will overwrite this.
			// // [/Comment-202605307]
			// // Comment-202501308 applies.
			// enduranceChampionDuration = 0;

			// // Comment-202605307 applies.
			// // Comment-202501308 applies.
			// chronoStartTimeStamp = 0;

			chronoWarriorAddress = address(0);
			chronoWarriorDuration = uint256(int256(-1));
			++ roundNum;

			// // [Comment-202501307]
			// // Instead of making this assignment, it appears to be more efficient
			// // to use `nextRoundFirstCstDutchAuctionBeginningBidPrice` for the 1st CST Dutch auction in the next bidding round.
			// // [/Comment-202501307]
			// cstDutchAuctionBeginningBidPrice = nextRoundFirstCstDutchAuctionBeginningBidPrice;

			_setMainPrizeTimeIncrementInMicroSeconds(CosmicSignatureHelpers.tryIncreaseValueExponentially(mainPrizeTimeIncrementInMicroSeconds, mainPrizeTimeIncrementIncreaseDivisor));

			// [Comment-202606235]
			// All code in the `_prepareNextRound` method is wrapped in an `unchecked` block.
			// Realistically, nothing can overflow around here, except, potentially,
			// the math involving `delayDurationBeforeRoundActivation`.
			// The problem is with Comment-202503106. At any time, the contract owner
			// can change `delayDurationBeforeRoundActivation` to a value that will overflow and thereby disable `claimMainPrize`.
			// Then the owner would need to wait until the main prize claim timeout expires
			// and then set `delayDurationBeforeRoundActivation` to a value that will not overflow
			// and immediately call `claimMainPrize`, all in a single transaction.
			// So the aforementioned `unchecked` block eliminates this vulnerability.
			// Comment-202606264 relates.
			// [/Comment-202606235]
			_setRoundActivationTime(block.timestamp + delayDurationBeforeRoundActivation);
		}
	}

	// #endregion
	// #region `getMainEthPrizeAmount`

	function getMainEthPrizeAmount() public view override returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			return address(this).balance * mainEthPrizeAmountPercentage / 100;
		}
	}

	// #endregion
	// #region `getCharityEthDonationAmount`

	function getCharityEthDonationAmount() public view override returns (uint256) {
		// #enable_smtchecker /*
		unchecked
		// #enable_smtchecker */
		{
			return address(this).balance * charityEthDonationAmountPercentage / 100;
		}
	}

	// #endregion
}

// #endregion
