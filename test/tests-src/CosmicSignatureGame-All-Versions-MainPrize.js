"use strict";

const { expect } = require("chai");
const { describe, it } = require("mocha");
const hre = require("hardhat");
const { anyUint } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");
const {
	DEFAULT_CHRONO_WARRIOR_ETH_PRIZE_AMOUNT_PERCENTAGE_V3,
	DEFAULT_RAFFLE_TOTAL_ETH_PRIZE_AMOUNT_FOR_BIDDERS_PERCENTAGE_V3,
	DEFAULT_COSMIC_SIGNATURE_NFT_STAKING_TOTAL_ETH_REWARD_AMOUNT_PERCENTAGE_V3,
	DEFAULT_MAIN_ETH_PRIZE_AMOUNT_PERCENTAGE_V3,
	DEFAULT_CHARITY_ETH_DONATION_AMOUNT_PERCENTAGE_V3,
} = require("../../src/CosmicSignatureConstants.js");
const { generateRandomUInt16, generateRandomUInt256, waitForTransactionReceipt } = require("../../src/Helpers.js");
const { activateCurrentRound, findParsedEvent, getLatestBlockTimestamp } = require("../src/GameV2UpgradeTestHelpers.js");
const { testAcrossGameVersions, bidWithEthAt, getLastBidderAddress } = require("../src/GameRoundTestHelpers.js");
const { DEFAULT_PAID_ETH_PRIZE_AMOUNT_PERCENTAGE_V3, getV3BidCstRewardAmount } = require("../src/GameV3UpgradeTestHelpers.js");
const { configureRewardAndDeployHostileBidder, hostileBidWithEthAt, deployHostileBidder } = require("../src/AdversarialTestHelpers.js");

async function expectCharityTransferFailed(transactionExpectation_, game_, version_, charityAddress_, donationAmount_) {
	if (version_ < 3) {
		await transactionExpectation_.emit(game_, "FundTransferFailed")
			.withArgs("ETH transfer to charity failed.", charityAddress_, donationAmount_);
	} else {
		await transactionExpectation_.emit(game_, "EthTransferToCharityFailed").withArgs(charityAddress_, donationAmount_);
	}
}

async function stakeRandomWalkNfts(contracts_, staker_, numNfts_) {
	await waitForTransactionReceipt(contracts_.randomWalkNft.connect(staker_).setApprovalForAll(contracts_.stakingWalletRandomWalkNftAddress, true));
	const nftIds_ = [];
	for (let nftIndex_ = 0; nftIndex_ < numNfts_; ++ nftIndex_) {
		const nftId_ = await contracts_.randomWalkNft.nextTokenId();
		await waitForTransactionReceipt(contracts_.randomWalkNft.connect(staker_).mint({ value: await contracts_.randomWalkNft.getMintPrice(), }));
		nftIds_.push(nftId_);
	}
	const receipt_ = await waitForTransactionReceipt(contracts_.stakingWalletRandomWalkNft.connect(staker_).stakeMany(nftIds_));
	return receipt_.logs
		.filter((log_) => log_.address === contracts_.stakingWalletRandomWalkNftAddress)
		.map((log_) => contracts_.stakingWalletRandomWalkNft.interface.parseLog(log_))
		.filter((event_) => event_?.name === "NftStaked")
		.map((event_) => event_.args.stakeActionId);
}

/**
Maps each Cosmic Signature NFT ID announced by the main prize claim events to the announced owner.
Fails if an ID is announced more than once.
*/
function getAnnouncedNftOwners(receipt_, game_) {
	const announcedNftOwners_ = new Map();
	const announce_ = (nftId_, ownerAddress_, eventName_) => {
		expect(announcedNftOwners_.has(nftId_), `NFT ${nftId_} announced again by ${eventName_}`).equal(false);
		announcedNftOwners_.set(nftId_, ownerAddress_);
	};
	let numRandomWalkNftStakerPrizes_ = 0;
	for (const log_ of receipt_.logs) {
		if (log_.address !== game_.target) {
			continue;
		}
		const parsedLog_ = game_.interface.parseLog(log_);
		const args_ = parsedLog_?.args;
		switch (parsedLog_?.name) {
			case "MainPrizeClaimed": {
				for (let nftIndex_ = 0n; nftIndex_ < args_.prizeNumCosmicSignatureNfts; ++ nftIndex_) {
					announce_(args_.prizeFirstCosmicSignatureNftId + nftIndex_, args_.beneficiaryAddress, parsedLog_.name);
				}
				break;
			}
			case "RaffleWinnerPrizePaid": {
				announce_(args_.prizeCosmicSignatureNftId, args_.winnerAddress, parsedLog_.name);
				if (args_.winnerIsRandomWalkNftStaker) {
					++ numRandomWalkNftStakerPrizes_;
				}
				break;
			}
			case "ChronoWarriorPrizePaid": {
				announce_(args_.prizeCosmicSignatureNftId, args_.chronoWarriorAddress, parsedLog_.name);
				break;
			}
			case "EnduranceChampionPrizePaid": {
				announce_(args_.prizeCosmicSignatureNftId, args_.enduranceChampionAddress, parsedLog_.name);
				break;
			}
			case "LastCstBidderPrizePaid": {
				announce_(args_.prizeCosmicSignatureNftId, args_.lastCstBidderAddress, parsedLog_.name);
				break;
			}
		}
	}
	return { announcedNftOwners_, numRandomWalkNftStakerPrizes_, };
}

describe("CosmicSignatureGame-All-Versions-MainPrize", function () {
	it("allows non-last bidders to claim only after the claim timeout", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_) => {
			await activateCurrentRound(game_, contracts_.ownerSigner);
			const bidder_ = contracts_.signers[2];
			const other_ = contracts_.signers[3];
			await bidWithEthAt(game_, bidder_, await getLatestBlockTimestamp() + 1n);
			const publicClaimTime_ = await game_.mainPrizeTime() + await game_.timeoutDurationToClaimMainPrize();
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(publicClaimTime_) - 1,]);
			await expect(game_.connect(other_).claimMainPrize()).revertedWithCustomError(game_, "MainPrizeClaimDenied");
			await waitForTransactionReceipt(game_.connect(other_).claimMainPrize());
			expect(await game_.roundNum()).equal(roundNum_ + 1n);
		});
	});

	// Comment-202606175 relates.
	it("extends a future deadline and gives a late bidder a full increment in V1 and V4", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			await activateCurrentRound(game_, contracts_.ownerSigner);
			const firstBidder_ = contracts_.signers[2];
			await bidWithEthAt(game_, firstBidder_, await getLatestBlockTimestamp() + 1n);
			const initialDeadline_ = await game_.mainPrizeTime();
			const increment_ = await game_.getMainPrizeTimeIncrement();
			await bidWithEthAt(game_, firstBidder_, initialDeadline_ - 1n);
			const extendedDeadline_ = initialDeadline_ + increment_;
			expect(await game_.mainPrizeTime()).equal(extendedDeadline_);

			const lateBidder_ = contracts_.signers[3];
			const lateBidTime_ = extendedDeadline_ + increment_ + 100n;
			const receipt_ = await bidWithEthAt(game_, lateBidder_, lateBidTime_);
			const fullIncrement_ = version_ === 1 || version_ >= 4;
			const deadline_ = (fullIncrement_ ? lateBidTime_ : extendedDeadline_) + increment_;
			expect(await game_.mainPrizeTime()).equal(deadline_);
			expect(findParsedEvent(receipt_, game_, "BidPlaced").args.mainPrizeTime).equal(deadline_);
			await expect(game_.connect(firstBidder_).claimMainPrize()).revertedWithCustomError(game_, "MainPrizeClaimDenied");
			if (fullIncrement_) {
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(deadline_ - 1n)]);
				await expect(game_.connect(lateBidder_).claimMainPrize()).revertedWithCustomError(game_, "MainPrizeEarlyClaim");
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(deadline_)]);
			}
			await waitForTransactionReceipt(game_.connect(lateBidder_).claimMainPrize());
			expect(await game_.roundNum()).equal(roundNum_ + 1n);
		});
	});

	// Comment-202606175 relates.
	it("postpones public claims when the same bidder repeatedly bids at zero CST", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			await activateCurrentRound(game_, contracts_.ownerSigner);
			const bidder_ = contracts_.signers[2];
			const other_ = contracts_.signers[3];
			await bidWithEthAt(game_, bidder_, await getLatestBlockTimestamp() + 1n);
			const increment_ = await game_.getMainPrizeTimeIncrement();
			const timeout_ = await game_.timeoutDurationToClaimMainPrize();
			let deadline_ = await game_.mainPrizeTime();
			for (let bidIndex_ = 0; bidIndex_ < 2; ++ bidIndex_) {
				// The bid gets mined just as anybody could have claimed the prize.
				const bidTime_ = deadline_ + timeout_;
				const balanceBefore_ = await contracts_.cosmicSignatureToken.balanceOf(bidder_.address);
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_)]);
				await waitForTransactionReceipt(game_.connect(bidder_).bidWithCst(0n, "", 0n));
				expect(await contracts_.cosmicSignatureToken.balanceOf(bidder_.address)).greaterThan(balanceBefore_);
				deadline_ = ((version_ === 3) ? deadline_ : bidTime_) + increment_;
				expect(await game_.mainPrizeTime()).equal(deadline_);
			}

			const publicClaimTime_ = deadline_ + timeout_;
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(publicClaimTime_ - 1n)]);
			await expect(game_.connect(other_).claimMainPrize()).revertedWithCustomError(game_, "MainPrizeClaimDenied");
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(publicClaimTime_)]);
			await waitForTransactionReceipt(game_.connect(other_).claimMainPrize());
			expect(await game_.roundNum()).equal(roundNum_ + 1n);
		}, 3);
	});

	it("The StakingWalletCosmicSignatureNft.deposit method reversal", async function () {
		await testAcrossGameVersions(async (contracts_, cosmicSignatureGameProxy_/*, roundNum_, contractVersionNumber_*/) => {
			const brokenStakingWalletCosmicSignatureNftFactory_ = await hre.ethers.getContractFactory("BrokenStakingWalletCosmicSignatureNft", contracts_.deployerSigner);
			const brokenStakingWalletCosmicSignatureNft_ = await brokenStakingWalletCosmicSignatureNftFactory_.deploy();
			await brokenStakingWalletCosmicSignatureNft_.waitForDeployment();
			const brokenStakingWalletCosmicSignatureNftAddress_ = await brokenStakingWalletCosmicSignatureNft_.getAddress();
			// await waitForTransactionReceipt(brokenStakingWalletCosmicSignatureNft_.transferOwnership(contracts_.ownerSigner.address));

			const newStakingWalletCosmicSignatureNft_ =
				await contracts_.stakingWalletCosmicSignatureNftFactory.deploy(contracts_.cosmicSignatureNftAddress, brokenStakingWalletCosmicSignatureNftAddress_);
			await newStakingWalletCosmicSignatureNft_.waitForDeployment();
			const newStakingWalletCosmicSignatureNftAddress_ = await newStakingWalletCosmicSignatureNft_.getAddress();
			await waitForTransactionReceipt(newStakingWalletCosmicSignatureNft_.transferOwnership(contracts_.ownerSigner.address));

			await waitForTransactionReceipt(brokenStakingWalletCosmicSignatureNft_.connect(contracts_.signers[4]).setStakingWalletCosmicSignatureNft(newStakingWalletCosmicSignatureNftAddress_));
			await waitForTransactionReceipt(cosmicSignatureGameProxy_.connect(contracts_.ownerSigner).setStakingWalletCosmicSignatureNft(brokenStakingWalletCosmicSignatureNftAddress_));

			await activateCurrentRound(cosmicSignatureGameProxy_, contracts_.ownerSigner);

			await waitForTransactionReceipt(contracts_.signers[4].sendTransaction({to: contracts_.cosmicSignatureGameProxyAddress, value: await cosmicSignatureGameProxy_.getNextEthBidPriceAdvanced(1n),}));
			const durationUntilMainPrize_ = await cosmicSignatureGameProxy_.getDurationUntilMainPrize();
			await hre.ethers.provider.send("evm_increaseTime", [Number(durationUntilMainPrize_),]);
			// await hre.ethers.provider.send("evm_mine");

			await waitForTransactionReceipt(brokenStakingWalletCosmicSignatureNft_.connect(contracts_.signers[4]).setEthDepositAcceptanceModeCode(2n));

			// Any `StakingWalletCosmicSignatureNft.deposit` panic except the division by zero will not be handled.
			// Comment-202410161 relates.
			await expect(cosmicSignatureGameProxy_.connect(contracts_.signers[4]).claimMainPrize()).revertedWithPanic(0x01n);

			await waitForTransactionReceipt(brokenStakingWalletCosmicSignatureNft_.connect(contracts_.signers[4]).setEthDepositAcceptanceModeCode(1n));

			// Any `StakingWalletCosmicSignatureNft.deposit` non-panic reversal will not be handled.
			// Comment-202410161 relates.
			await expect(cosmicSignatureGameProxy_.connect(contracts_.signers[4]).claimMainPrize()).revertedWith("I am not accepting deposits.");

			await waitForTransactionReceipt(brokenStakingWalletCosmicSignatureNft_.connect(contracts_.signers[4]).setEthDepositAcceptanceModeCode(0n));

			// `StakingWalletCosmicSignatureNft.deposit` panic due to division by zero will be handled.
			// Comment-202410161 relates.
			await expect(cosmicSignatureGameProxy_.connect(contracts_.signers[4]).claimMainPrize())
				.emit(cosmicSignatureGameProxy_, "MainPrizeClaimed")
				.and.emit(contracts_.cosmicSignatureNft, "NftMinted")
				.and.not.emit(newStakingWalletCosmicSignatureNft_, "EthDepositReceived");

				// // Testing. This assert has proven to fail.
				// .and.not.emit(contracts_.prizesWallet, "EthReceived");

			expect(await newStakingWalletCosmicSignatureNft_.numStakedNfts()).equal(0n);
			expect(await hre.ethers.provider.getBalance(newStakingWalletCosmicSignatureNftAddress_)).equal(0n);
		});
	});

	// Comment-202411077 relates and/or applies.
	it("ETH receive by charity reversal", async function () {
		await testAcrossGameVersions(async (contracts_, cosmicSignatureGameProxy_, roundNum_, contractVersionNumber_) => {
			const brokenEthReceiverFactory_ = await hre.ethers.getContractFactory("BrokenEthReceiver", contracts_.deployerSigner);
			const brokenEthReceiver_ = await brokenEthReceiverFactory_.deploy();
			await brokenEthReceiver_.waitForDeployment();
			const brokenEthReceiverAddress_ = await brokenEthReceiver_.getAddress();
			// await waitForTransactionReceipt(brokenEthReceiver_.transferOwnership(contracts_.ownerSigner.address));

			await waitForTransactionReceipt(cosmicSignatureGameProxy_.connect(contracts_.ownerSigner).setCharityAddress(brokenEthReceiverAddress_));

			const brokenEthReceiverEthDepositAcceptanceModeCode_ = BigInt(generateRandomUInt16() % 3);
			{
				await waitForTransactionReceipt(brokenEthReceiver_.connect(contracts_.signers[4]).setEthDepositAcceptanceModeCode(brokenEthReceiverEthDepositAcceptanceModeCode_));
				await activateCurrentRound(cosmicSignatureGameProxy_, contracts_.ownerSigner);
				await waitForTransactionReceipt(contracts_.signers[4].sendTransaction({to: contracts_.cosmicSignatureGameProxyAddress, value: await cosmicSignatureGameProxy_.getNextEthBidPriceAdvanced(1n),}));
				const durationUntilMainPrize_ = await cosmicSignatureGameProxy_.getDurationUntilMainPrize();
				await hre.ethers.provider.send("evm_increaseTime", [Number(durationUntilMainPrize_),]);
				// await hre.ethers.provider.send("evm_mine");
				const charityEthDonationAmount_ = await cosmicSignatureGameProxy_.getCharityEthDonationAmount();
				expect(charityEthDonationAmount_).greaterThan(0n);
				/** @type {Promise<import("hardhat").ethers.TransactionResponse>} */
				const transactionResponsePromise_ = cosmicSignatureGameProxy_.connect(contracts_.signers[4]).claimMainPrize();
				const transactionResponsePromiseAssertion_ = expect(transactionResponsePromise_);
				if (brokenEthReceiverEthDepositAcceptanceModeCode_ > 0n) {
					await expectCharityTransferFailed(transactionResponsePromiseAssertion_, cosmicSignatureGameProxy_, contractVersionNumber_, brokenEthReceiverAddress_, charityEthDonationAmount_);
				} else {
					await transactionResponsePromiseAssertion_
						.emit(cosmicSignatureGameProxy_, "FundsTransferredToCharity")
						.withArgs(brokenEthReceiverAddress_, charityEthDonationAmount_);
				}
				const brokenEthReceiverEthBalanceAmount_ = await hre.ethers.provider.getBalance(brokenEthReceiverAddress_);
				expect(brokenEthReceiverEthBalanceAmount_).equal((brokenEthReceiverEthDepositAcceptanceModeCode_ > 0n) ? 0n : charityEthDonationAmount_);
			}
		});
	});

	it("ETH receive by main prize beneficiary reversal", async function () {
		await testAcrossGameVersions(async (contracts_, cosmicSignatureGameProxy_, roundNum_, contractVersionNumber_) => {
			const bidderContractFactory_ = await hre.ethers.getContractFactory("BidderContract", contracts_.deployerSigner);
			const bidderContract_ = await bidderContractFactory_.deploy(contracts_.cosmicSignatureGameProxyAddress);
			await bidderContract_.waitForDeployment();
			const bidderContractAddress_ = await bidderContract_.getAddress();

			await waitForTransactionReceipt(bidderContract_.connect(contracts_.signers[3]).setContractVersionNumber(BigInt(contractVersionNumber_)));
			await activateCurrentRound(cosmicSignatureGameProxy_, contracts_.ownerSigner);

			const nextEthBidPrice_ = await cosmicSignatureGameProxy_.getNextEthBidPriceAdvanced(1n);
			await waitForTransactionReceipt(bidderContract_.connect(contracts_.signers[4]).doBidWithEth({value: nextEthBidPrice_,}));
			const mainPrizeTime_ = await cosmicSignatureGameProxy_.mainPrizeTime();
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(mainPrizeTime_),]);
			// await hre.ethers.provider.send("evm_mine");
			const mainEthPrizeAmount_ = await cosmicSignatureGameProxy_.getMainEthPrizeAmount();

			for ( let bidderContractEthDepositAcceptanceModeCode_ = 2n; bidderContractEthDepositAcceptanceModeCode_ >= 0n; -- bidderContractEthDepositAcceptanceModeCode_ ) {
				await waitForTransactionReceipt(bidderContract_.connect(contracts_.signers[3]).setEthDepositAcceptanceModeCode(bidderContractEthDepositAcceptanceModeCode_));
				/** @type {Promise<import("hardhat").ethers.TransactionResponse>} */
				const transactionResponsePromise_ = bidderContract_.connect(contracts_.signers[4]).doClaimMainPrize();
				const transactionResponsePromiseAssertion_ = expect(transactionResponsePromise_);
				if (contractVersionNumber_ < 3 && bidderContractEthDepositAcceptanceModeCode_ > 0n) {
					await transactionResponsePromiseAssertion_.revertedWithCustomError(cosmicSignatureGameProxy_, "FundTransferFailed")
						.withArgs("ETH transfer to bidding round main prize beneficiary failed.", bidderContractAddress_, mainEthPrizeAmount_);
				} else if (bidderContractEthDepositAcceptanceModeCode_ == 1n) {
					await transactionResponsePromiseAssertion_.revertedWith("I am not accepting deposits.");
				} else if (bidderContractEthDepositAcceptanceModeCode_ == 2n) {
					await transactionResponsePromiseAssertion_.revertedWithPanic(0x01);
				} else {
					// V3 added `prizeNumCosmicSignatureNfts` and V4 added `bidCstRewardAmount`.
					const numOtherArgs_ = (contractVersionNumber_ < 3) ? 3 : (contractVersionNumber_ === 3) ? 4 : 5;
					await transactionResponsePromiseAssertion_
						.emit(cosmicSignatureGameProxy_, "MainPrizeClaimed")
						.withArgs(roundNum_, bidderContractAddress_, mainEthPrizeAmount_, ... Array(numOtherArgs_).fill(anyUint));
				}
				const bidderContractEthBalanceAmount_ = await hre.ethers.provider.getBalance(bidderContractAddress_);
				expect(bidderContractEthBalanceAmount_).equal((bidderContractEthDepositAcceptanceModeCode_ > 0n) ? 0n : mainEthPrizeAmount_);
			}
		});
	});

	it("a charity that reenters the game cannot block main-prize claiming", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			const hostileCharity_ = await deployHostileBidder(game_, contracts_.signers[10]);
			const hostileCharityAddress_ = await hostileCharity_.getAddress();

			// Mode 4 reenters `bidWithEth` whenever the charity receives ETH.
			await waitForTransactionReceipt(hostileCharity_.setHostilityModeCode(4n));
			await waitForTransactionReceipt(
				game_.connect(contracts_.ownerSigner).setCharityAddress(hostileCharityAddress_)
			);
			await activateCurrentRound(game_, contracts_.ownerSigner);

			const bidder_ = contracts_.signers[1];
			await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 10n);
			const charityAmount_ = await game_.getCharityEthDonationAmount();
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(await game_.mainPrizeTime()),]);

			// Charity payout is best-effort: reentry makes the transfer fail, but claiming still completes.
			await expectCharityTransferFailed(expect(game_.connect(bidder_).claimMainPrize()), game_, version_, hostileCharityAddress_, charityAmount_);
			expect(await game_.roundNum()).equal(roundNum_ + 1n);
		});
	});

	it("pays the V3+ ETH prize split and leaves 50 percent in the game", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			// Stake one of the CS NFTs minted in round 0 so the staking deposit succeeds and can be reconciled.
			const staker_ = contracts_.signers[1];
			const stakedCosmicSignatureNftId_ = 0n;
			if (await contracts_.cosmicSignatureNft.ownerOf(stakedCosmicSignatureNftId_) === staker_.address) {
				expect(await contracts_.cosmicSignatureNft.ownerOf(stakedCosmicSignatureNftId_)).equal(staker_.address);
				await waitForTransactionReceipt(
					contracts_.cosmicSignatureNft
						.connect(staker_)
						.setApprovalForAll(contracts_.stakingWalletCosmicSignatureNftAddress, true)
				);
				await waitForTransactionReceipt(
					contracts_.stakingWalletCosmicSignatureNft.connect(staker_).stake(stakedCosmicSignatureNftId_)
				);
			}
			expect(await contracts_.cosmicSignatureNft.ownerOf(stakedCosmicSignatureNftId_)).equal(contracts_.stakingWalletCosmicSignatureNftAddress);

			await activateCurrentRound(game_, contracts_.ownerSigner);
			const bidders_ = contracts_.signers.slice(2, 5);
			for (const bidder_ of bidders_) {
				const bidTimeStamp_ = (await getLatestBlockTimestamp()) + 1n;
				const bidPrice_ = await game_.getNextEthBidPriceAdvanced(1n);
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTimeStamp_),]);
				await waitForTransactionReceipt(
					game_.connect(bidder_).bidWithEth(-1n, "", 0n, {value: bidPrice_,})
				);
			}
			const beneficiary_ = bidders_.at(-1);

			// Make the balance divisible by 300 so every percentage and each of the 3 raffle draws is exact.
			let gameEthBalance_ = await hre.ethers.provider.getBalance(contracts_.cosmicSignatureGameProxyAddress);
			const balanceRemainder_ = gameEthBalance_ % 300n;
			const donationAmount_ = (balanceRemainder_ === 0n) ? 300n : 300n - balanceRemainder_;
			await waitForTransactionReceipt(
				game_.connect(contracts_.signers[0]).donateEth({value: donationAmount_,})
			);
			gameEthBalance_ = await hre.ethers.provider.getBalance(contracts_.cosmicSignatureGameProxyAddress);
			expect(gameEthBalance_ % 300n).equal(0n);

			const mainEthPrizeAmount_ = await game_.getMainEthPrizeAmount();
			const charityEthDonationAmount_ = await game_.getCharityEthDonationAmount();
			const raffleTotalEthPrizeAmountForBidders_ = await game_.getRaffleTotalEthPrizeAmountForBidders();
			const cosmicSignatureNftStakingTotalEthRewardAmount_ = await game_.getCosmicSignatureNftStakingTotalEthRewardAmount();
			const chronoWarriorEthPrizeAmount_ = await game_.getChronoWarriorEthPrizeAmount();

			expect(mainEthPrizeAmount_).equal(gameEthBalance_ * DEFAULT_MAIN_ETH_PRIZE_AMOUNT_PERCENTAGE_V3 / 100n);
			expect(charityEthDonationAmount_).equal(gameEthBalance_ * DEFAULT_CHARITY_ETH_DONATION_AMOUNT_PERCENTAGE_V3 / 100n);
			expect(raffleTotalEthPrizeAmountForBidders_).equal(gameEthBalance_ * DEFAULT_RAFFLE_TOTAL_ETH_PRIZE_AMOUNT_FOR_BIDDERS_PERCENTAGE_V3 / 100n);
			expect(cosmicSignatureNftStakingTotalEthRewardAmount_).equal(gameEthBalance_ * DEFAULT_COSMIC_SIGNATURE_NFT_STAKING_TOTAL_ETH_REWARD_AMOUNT_PERCENTAGE_V3 / 100n);
			expect(chronoWarriorEthPrizeAmount_).equal(gameEthBalance_ * DEFAULT_CHRONO_WARRIOR_ETH_PRIZE_AMOUNT_PERCENTAGE_V3 / 100n);

			const numRaffleEthPrizesForBidders_ = await game_.numRaffleEthPrizesForBidders();
			expect(numRaffleEthPrizesForBidders_).equal(3n);
			expect(raffleTotalEthPrizeAmountForBidders_ % numRaffleEthPrizesForBidders_).equal(0n);
			expect(raffleTotalEthPrizeAmountForBidders_ / numRaffleEthPrizesForBidders_)
				.equal(gameEthBalance_ * DEFAULT_RAFFLE_TOTAL_ETH_PRIZE_AMOUNT_FOR_BIDDERS_PERCENTAGE_V3 / 100n / 3n);

			const totalEthPrizeAmount_ =
				mainEthPrizeAmount_ +
				charityEthDonationAmount_ +
				raffleTotalEthPrizeAmountForBidders_ +
				cosmicSignatureNftStakingTotalEthRewardAmount_ +
				chronoWarriorEthPrizeAmount_;
			expect(totalEthPrizeAmount_).equal(gameEthBalance_ * DEFAULT_PAID_ETH_PRIZE_AMOUNT_PERCENTAGE_V3 / 100n);
			expect(gameEthBalance_ - totalEthPrizeAmount_).equal(gameEthBalance_ * 50n / 100n);

			const beneficiaryEthBalanceBefore_ = await hre.ethers.provider.getBalance(beneficiary_.address);
			const charityWalletEthBalanceBefore_ = await hre.ethers.provider.getBalance(contracts_.charityWalletAddress);
			const prizesWalletEthBalanceBefore_ = await hre.ethers.provider.getBalance(contracts_.prizesWalletAddress);
			const stakingWalletEthBalanceBefore_ =
				await hre.ethers.provider.getBalance(contracts_.stakingWalletCosmicSignatureNftAddress);

			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(await game_.mainPrizeTime()),]);
			const claimReceipt_ = await waitForTransactionReceipt(game_.connect(beneficiary_).claimMainPrize());

			expect(await hre.ethers.provider.getBalance(beneficiary_.address))
				.equal(beneficiaryEthBalanceBefore_ + mainEthPrizeAmount_ - claimReceipt_.fee);
			expect(await hre.ethers.provider.getBalance(contracts_.charityWalletAddress))
				.equal(charityWalletEthBalanceBefore_ + charityEthDonationAmount_);
			expect(await hre.ethers.provider.getBalance(contracts_.prizesWalletAddress))
				.equal(prizesWalletEthBalanceBefore_ + raffleTotalEthPrizeAmountForBidders_ + chronoWarriorEthPrizeAmount_);
			expect(await hre.ethers.provider.getBalance(contracts_.stakingWalletCosmicSignatureNftAddress))
				.equal(stakingWalletEthBalanceBefore_ + cosmicSignatureNftStakingTotalEthRewardAmount_);
			expect(await hre.ethers.provider.getBalance(contracts_.cosmicSignatureGameProxyAddress))
				.equal(gameEthBalance_ - totalEthPrizeAmount_);
		}, 3);
	});

	it("mints the V4+ bid CST reward through claim time to the last bidder regardless of who claims", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_) => {
			const token_ = contracts_.cosmicSignatureToken;
			const bidder_ = contracts_.signers[1];
			const bidderClaims_ = roundNum_ % 2n === 0n;
			const claimant_ = bidderClaims_ ? bidder_ : contracts_.signers[2];
			await activateCurrentRound(game_, contracts_.ownerSigner);
			const bidTimeStamp_ = (await getLatestBlockTimestamp()) + 1n;
			await bidWithEthAt(game_, bidder_, bidTimeStamp_);

			// Claim after the deadline in both cases. The claim increases the time increment for the next round.
			const claimTimeStamp_ = (await game_.mainPrizeTime()) + (bidderClaims_ ? 0n : await game_.timeoutDurationToClaimMainPrize()) + 37n;
			const rewardAmount_ = getV3BidCstRewardAmount(
				claimTimeStamp_ - bidTimeStamp_, await game_.bidCstRewardAmountMultiplier(), await game_.mainPrizeTimeIncrementInMicroSeconds()
			);
			expect(rewardAmount_).greaterThan(0n);
			const cstPrizeAmount_ = BigInt(await game_.cstPrizeAmount());
			const bidderBalanceBefore_ = await token_.balanceOf(bidder_.address);
			const nftTotalSupplyBefore_ = await contracts_.cosmicSignatureNft.totalSupply();
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(claimTimeStamp_)]);
			const receipt_ = await waitForTransactionReceipt(game_.connect(claimant_).claimMainPrize());
			const mainPrizeClaimed_ = findParsedEvent(receipt_, game_, "MainPrizeClaimed");
			expect(mainPrizeClaimed_.args.beneficiaryAddress).equal(claimant_.address);
			expect(mainPrizeClaimed_.args.cstPrizeAmount).equal(cstPrizeAmount_);
			expect(mainPrizeClaimed_.args.bidCstRewardAmount).equal(rewardAmount_);

			// With one ETH bid and no stakers, the bidder wins both champion prizes and every bidder raffle.
			const numSecondaryPrizes_ = 2n + BigInt(await game_.numRaffleCosmicSignatureNftsForBidders());
			const numBidderPrizes_ = numSecondaryPrizes_ + (bidderClaims_ ? 1n : 0n);
			expect(await token_.balanceOf(bidder_.address) - bidderBalanceBefore_).equal(numBidderPrizes_ * cstPrizeAmount_ + rewardAmount_);
			expect(await contracts_.cosmicSignatureNft.totalSupply() - nftTotalSupplyBefore_).equal(numSecondaryPrizes_ + await game_.mainPrizeNumCosmicSignatureNfts());

			// The reward shares the main prize mint only when both amounts go to the same address.
			const expectedMints_ = [];
			if (!bidderClaims_) {
				expectedMints_.push([hre.ethers.ZeroAddress, bidder_.address, rewardAmount_]);
			}
			expectedMints_.push([hre.ethers.ZeroAddress, contracts_.marketingWalletAddress, await game_.marketingWalletCstContributionAmount()]);
			expectedMints_.push([hre.ethers.ZeroAddress, claimant_.address, cstPrizeAmount_ + (bidderClaims_ ? rewardAmount_ : 0n)]);
			for (let index_ = 0n; index_ < numSecondaryPrizes_; ++ index_) {
				expectedMints_.push([hre.ethers.ZeroAddress, bidder_.address, cstPrizeAmount_]);
			}
			const transfers_ = receipt_.logs
				.filter((log_) => log_.address === token_.target)
				.map((log_) => token_.interface.parseLog(log_))
				.filter((event_) => event_?.name === "Transfer")
				.map((event_) => event_.args);
			expect(transfers_).deep.equal(expectedMints_);
		}, 4);
	});

	it("mints mainPrizeNumCosmicSignatureNfts sequential NFTs to the beneficiary, for various configured counts", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_) => {
			const gameForOwner_ = game_.connect(contracts_.ownerSigner);
			// #region Configure and play the round

			const mainPrizeNumCosmicSignatureNfts_ = 1n + (generateRandomUInt256() % 6n) % 5n;

			// The round is inactive right after the previous claim; configure the NFT count and activate.
			if (mainPrizeNumCosmicSignatureNfts_ !== await game_.mainPrizeNumCosmicSignatureNfts()) {
				await waitForTransactionReceipt(gameForOwner_.setMainPrizeNumCosmicSignatureNfts(mainPrizeNumCosmicSignatureNfts_));
			}
			await activateCurrentRound(game_, contracts_.ownerSigner);

			const bidder1_ = contracts_.signers[1];
			const bidder2_ = contracts_.signers[2];

			// Two ETH bids, far from `mainPrizeTime` (so the late bid premium stays zero and exact values are simple).
			await waitForTransactionReceipt(game_.connect(bidder1_).bidWithEth(-1n, "", 0n, {value: await game_.getNextEthBidPriceAdvanced(1n),}));
			await waitForTransactionReceipt(
				game_.connect(bidder2_).bidWithEth(-1n, "", 0n, {value: await game_.getNextEthBidPriceAdvanced(1n),})
			);

			// In even rounds, also place a free CST bid (the CST bid price linearly declines to zero,
			// and in V3 `getCstDutchAuctionDurations` derives how long that takes),
			// covering both the with- and without-last-CST-bidder prize layouts.
			const placeCstBid_ = roundNum_ % 2n === 0n;
			if (placeCstBid_) {
				const cstDutchAuctionEndTime_ =
					(await game_.cstDutchAuctionBeginningTimeStamp()) + (await game_.getCstDutchAuctionDurations())[0];
				if (cstDutchAuctionEndTime_ + 1n > await getLatestBlockTimestamp()) {
					await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(cstDutchAuctionEndTime_ + 1n),]);
				}
				await waitForTransactionReceipt(game_.connect(bidder1_).bidWithCst((1n << 255n), "", 0n));
			}

			// #endregion
			// #region Claim and expected prize amounts

			// The last bidder claims at `mainPrizeTime`.
			const beneficiary_ = placeCstBid_ ? bidder1_ : bidder2_;
			const mainPrizeTime_ = await game_.mainPrizeTime();
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(mainPrizeTime_),]);

			const gameEthBalanceBefore_ = await hre.ethers.provider.getBalance(contracts_.cosmicSignatureGameProxyAddress);
			const expectedMainEthPrizeAmount_ = gameEthBalanceBefore_ * (await game_.mainEthPrizeAmountPercentage()) / 100n;
			const nftTotalSupplyBefore_ = await contracts_.cosmicSignatureNft.totalSupply();
			const beneficiaryNftBalanceBefore_ = await contracts_.cosmicSignatureNft.balanceOf(beneficiary_.address);

			// Prize CST/NFT recipient slots: main prize beneficiary, last CST bidder (if any),
			// endurance champion, chrono-warrior, raffle winning bidders, lucky RW NFT stakers (none staked here).
			const numCstPrizeMintRecipients_ =
				1n + (placeCstBid_ ? 1n : 0n) + 2n + (await game_.numRaffleCosmicSignatureNftsForBidders());
			const expectedNumNftMints_ = numCstPrizeMintRecipients_ + mainPrizeNumCosmicSignatureNfts_ - 1n;

			const transactionReceipt_ = await waitForTransactionReceipt(game_.connect(beneficiary_).claimMainPrize());

			// #endregion
			// #region `MainPrizeClaimed` (V3+ with `prizeNumCosmicSignatureNfts`).

			let mainPrizeClaimedLog_;
			for (const log_ of transactionReceipt_.logs) {
				if (log_.address !== contracts_.cosmicSignatureGameProxyAddress) {
					continue;
				}
				const parsedLog_ = game_.interface.parseLog(log_);
				if (parsedLog_?.name === "MainPrizeClaimed") {
					mainPrizeClaimedLog_ = parsedLog_;
					break;
				}
			}
			expect(mainPrizeClaimedLog_).not.equal(undefined);
			expect(mainPrizeClaimedLog_.args.roundNum).equal(roundNum_);
			expect(mainPrizeClaimedLog_.args.beneficiaryAddress).equal(beneficiary_.address);
			expect(mainPrizeClaimedLog_.args.ethPrizeAmount).equal(expectedMainEthPrizeAmount_);
			expect(mainPrizeClaimedLog_.args.cstPrizeAmount).equal(await game_.cstPrizeAmount());
			expect(mainPrizeClaimedLog_.args.prizeNumCosmicSignatureNfts).equal(mainPrizeNumCosmicSignatureNfts_);
			expect(mainPrizeClaimedLog_.args.timeoutTimeToWithdrawSecondaryPrizes).greaterThan(mainPrizeTime_);

			// #endregion
			// #region NFT mint count, the beneficiary's sequential NFT ID block, and its position.

			expect(await contracts_.cosmicSignatureNft.totalSupply()).equal(nftTotalSupplyBefore_ + expectedNumNftMints_);

			// The beneficiary's NFTs sit at the end of the minted block (after the per-recipient prize NFTs).
			expect(mainPrizeClaimedLog_.args.prizeFirstCosmicSignatureNftId)
				.equal(nftTotalSupplyBefore_ + numCstPrizeMintRecipients_ - 1n);
			for (let nftIndex_ = 0n; nftIndex_ < mainPrizeNumCosmicSignatureNfts_; ++ nftIndex_) {
				expect(
					await contracts_.cosmicSignatureNft.ownerOf(mainPrizeClaimedLog_.args.prizeFirstCosmicSignatureNftId + nftIndex_),
					`beneficiary must own prize NFT ${nftIndex_} of ${mainPrizeNumCosmicSignatureNfts_}`
				).equal(beneficiary_.address);
			}

			// The beneficiary receives at least its guaranteed block (plus any raffle/champion NFTs it also won).
			expect(await contracts_.cosmicSignatureNft.balanceOf(beneficiary_.address))
				.greaterThanOrEqual(beneficiaryNftBalanceBefore_ + mainPrizeNumCosmicSignatureNfts_);

			// #endregion
			// #region

			// `BidStatisticsV3._updateRoundStatsOnMainPrizeClaim` saves the final durations before the next round starts.
			const roundStats_ = await game_.roundStats(roundNum_);

			// // Comment-202610021 applies.
			// expect(roundStats_.enduranceChampionDuration).equal(await game_.enduranceChampionDuration());

			expect(roundStats_.enduranceChampionDuration).greaterThan(0n);
			expect(roundStats_.chronoWarriorDuration).greaterThan(0n);

			expect(await game_.roundNum()).equal(roundNum_ + 1n);

			// #endregion
		}, 3);
	});

	it("announces every minted Cosmic Signature NFT exactly once, with its actual owner", async function () {
		// Within each version, exercise both CST-bid cases, then repeat them with staked NFTs.
		const roundsByVersion_ = [undefined, 0, 0, 0, 0];
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			const roundIndex_ = roundsByVersion_[version_] ++;
			const hasCstBid_ = roundIndex_ % 2 === 1;
			const hasRandomWalkNftStakers_ = roundIndex_ >= 2;
			const [bidder1_, bidder2_, bidder3_, staker1_, staker2_,] = contracts_.signers.slice(1, 6);
			const stakeActionIds1_ = hasRandomWalkNftStakers_ ? await stakeRandomWalkNfts(contracts_, staker1_, 2) : [];
			const stakeActionIds2_ = hasRandomWalkNftStakers_ ? await stakeRandomWalkNfts(contracts_, staker2_, 1) : [];
			await activateCurrentRound(game_, contracts_.ownerSigner);
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 1n);
			await bidWithEthAt(game_, bidder2_, (await getLatestBlockTimestamp()) + 1n);
			if (hasCstBid_) {
				// Bid when the CST bid price is zero, so the bidder needs no CST.
				const cstDutchAuctionEndTimeStamp_ =
					(await game_.cstDutchAuctionBeginningTimeStamp()) + (await game_.getCstDutchAuctionDurations())[0];
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(cstDutchAuctionEndTimeStamp_ + 1n),]);
				await waitForTransactionReceipt(game_.connect(bidder3_).bidWithCst((1n << 255n), "", 0n));
			}
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 1n);
			const nftTotalSupplyBefore_ = await contracts_.cosmicSignatureNft.totalSupply();
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(await game_.mainPrizeTime()),]);
			const receipt_ = await waitForTransactionReceipt(game_.connect(bidder1_).claimMainPrize());
			const nftTotalSupplyAfter_ = await contracts_.cosmicSignatureNft.totalSupply();

			const { announcedNftOwners_, numRandomWalkNftStakerPrizes_, } = getAnnouncedNftOwners(receipt_, game_);
			const scenarioName_ = `hasCstBid=${hasCstBid_}, hasRandomWalkNftStakers=${hasRandomWalkNftStakers_}`;
			expect(BigInt(announcedNftOwners_.size), scenarioName_).equal(nftTotalSupplyAfter_ - nftTotalSupplyBefore_);
			expect(numRandomWalkNftStakerPrizes_ > 0, scenarioName_).equal(hasRandomWalkNftStakers_);
			for (const [nftId_, announcedOwnerAddress_,] of announcedNftOwners_) {
				expect(nftId_, scenarioName_).greaterThanOrEqual(nftTotalSupplyBefore_);
				expect(nftId_, scenarioName_).lessThan(nftTotalSupplyAfter_);
				expect(await contracts_.cosmicSignatureNft.ownerOf(nftId_), `${scenarioName_}, NFT ${nftId_}`).equal(announcedOwnerAddress_);
			}
			if (hasRandomWalkNftStakers_) {
				await waitForTransactionReceipt(contracts_.stakingWalletRandomWalkNft.connect(staker1_).unstakeMany(stakeActionIds1_));
				await waitForTransactionReceipt(contracts_.stakingWalletRandomWalkNft.connect(staker2_).unstakeMany(stakeActionIds2_));
			}
		}, 3);
	});

	it("a hostile last bidder cannot block the round from completing", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			const { hostileBidder_, rewardAt_ } = await configureRewardAndDeployHostileBidder(contracts_, game_);
			const token_ = contracts_.cosmicSignatureToken;
			const hostileBidderAddress_ = await hostileBidder_.getAddress();
			const deployerOfHostileContract_ = contracts_.signers[10];
			const eoaBidder1_ = contracts_.signers[1];
			const claimant_ = contracts_.signers[3];

			// The hostile contract ends up being the last bidder and refuses everything.
			await bidWithEthAt(game_, eoaBidder1_, (await getLatestBlockTimestamp()) + 10n);
			await waitForTransactionReceipt(hostileBidder_.setHostilityModeCode(1n));
			const lastBidTimeStamp_ = (await getLatestBlockTimestamp()) + 30n;
			await hostileBidWithEthAt(game_, hostileBidder_, deployerOfHostileContract_, lastBidTimeStamp_);
			expect(await getLastBidderAddress(game_)).equal(hostileBidderAddress_);

			// It never claims (its `claimMainPrize` would revert on the main ETH prize transfer anyway),
			// so after the timeout somebody else claims. Nothing the hostile contract does can prevent that:
			// its prizes are either minted (CST, CS NFTs) or deposited into `PrizesWallet` (ETH) for pull-withdrawal.
			const claimTimeStamp_ = (await game_.mainPrizeTime()) + (await game_.timeoutDurationToClaimMainPrize()) + 1n;
			const rewardAmount_ = (version_ >= 4) ? await rewardAt_(claimTimeStamp_ - lastBidTimeStamp_) : 0n;
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(claimTimeStamp_),]);
			const hostileCstBalanceBefore_ = await token_.balanceOf(hostileBidderAddress_);
			const receipt_ = await waitForTransactionReceipt(game_.connect(claimant_).claimMainPrize());
			expect(receipt_.status).equal(1);
			expect(await game_.roundNum()).equal(roundNum_ + 1n);

			// Only V4+ mints the last bid's reward at claim time. Any remaining CST must be secondary prizes.
			const cstPrizeAmount_ = await game_.cstPrizeAmount();
			const maxNumCstPrizes_ = 2n + await game_.numRaffleCosmicSignatureNftsForBidders();
			const secondaryCstPrizes_ = await token_.balanceOf(hostileBidderAddress_) - hostileCstBalanceBefore_ - rewardAmount_;
			expect(secondaryCstPrizes_).greaterThanOrEqual(0n);
			expect(secondaryCstPrizes_ % cstPrizeAmount_).equal(0n);
			expect(secondaryCstPrizes_ / cstPrizeAmount_).lessThanOrEqual(maxNumCstPrizes_);
		}, 3);
	});
});
