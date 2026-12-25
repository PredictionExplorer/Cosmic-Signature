"use strict";

const { expect } = require("chai");
const { describe, it } = require("mocha");
const hre = require("hardhat");
const { ETH_DUTCH_AUCTION_OPENING_PRICE_MULTIPLIER, CST_DUTCH_AUCTION_DURATION_MIN_LIMIT, DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER, SECONDS_PER_HOUR, SECONDS_PER_DAY } = require("../../src/CosmicSignatureConstants.js");
const { maxBigInt, tryIncreaseValueExponentially, tryReduceValueExponentially } = require("../../src/BigIntMathHelpers.js");
const { generateRandomUInt8, generateRandomUInt16, waitForTransactionReceipt } = require("../../src/Helpers.js");
const { setRoundActivationTimeIfNeeded } = require("../../src/ContractDeploymentHelpers.js");
const { activateCurrentRound, findParsedEvent, mineAtOrAfter, setNextBlockTimeToAtLeast, getLatestBlockTimestamp, blockTimestampOfReceipt } = require("../src/GameV2UpgradeTestHelpers.js");
const {
	addRoundLateBidPricePremiumAmountIfNeeded,
	getV3CstBidPrice,
	getV3CstDutchAuctionDuration,
	getV3CstBidPriceDeclineMultiplierAfterEthBid,
} = require("../src/GameV3UpgradeTestHelpers.js");
const { testAcrossGameVersions, activateRoundBidAndClaimMainPrize, bidAndClaimMainPrize, finishGameRound, bidWithEthAt, getLastBidderAddress } = require("../src/GameRoundTestHelpers.js");
const { configureRewardAndDeployHostileBidder, deployBrokenToken } = require("../src/AdversarialTestHelpers.js");

/** Checks the derived total duration and elapsed time, including the selection of the opening price. */
async function assertCstDutchAuctionDurations(game_) {
	const dutchAuction_ = await readCstDutchAuctionState(game_);
	const openingPrice_ = (await game_.lastCstBidderAddress()) === hre.ethers.ZeroAddress ?
		dutchAuction_.nextRoundOpeningPrice : dutchAuction_.openingPrice;
	const [duration_, elapsed_] = await game_.getCstDutchAuctionDurations();
	expect(duration_).equal(getV3CstDutchAuctionDuration(openingPrice_, dutchAuction_.declineMultiplier));

	// Comment-202610021 applies.
	if ((await getLastBidderAddress(game_)) !== hre.ethers.ZeroAddress) {
		expect(elapsed_).equal((await getLatestBlockTimestamp()) - dutchAuction_.openingTimeStamp);
	}

	return duration_;
}

/** Reads only CST Dutch auction parameters that are valid in the current state. */
async function readCstDutchAuctionState(game_) {
	const dutchAuction_ = {
		declineMultiplier: await game_.cstBidPriceDeclineMultiplier(),
		changeDivisor: await game_.cstBidPriceDeclineMultiplierChangeDivisor(),
		nextRoundOpeningPrice: await game_.nextRoundFirstCstDutchAuctionOpeningPrice(),
		openingPriceMinLimit: await game_.cstDutchAuctionOpeningPriceMinLimit(),
	};

	// Comment-202610021 applies.
	if ((await game_.lastCstBidderAddress()) !== hre.ethers.ZeroAddress) {
		dutchAuction_.openingPrice = await game_.cstDutchAuctionOpeningPrice();
	}

	// Comment-202610021 applies.
	if ((await getLastBidderAddress(game_)) !== hre.ethers.ZeroAddress) {
		dutchAuction_.openingTimeStamp = await game_.cstDutchAuctionOpeningTimeStamp();
	}

	return dutchAuction_;
}

/** The first bid in the given round determines the next round's opening price (Comment-202503084). */
async function getEthDutchAuctionOpeningPrice(game_, version_, firstBidRoundNum_) {
	if (version_ <= 3) {
		return game_.ethDutchAuctionOpeningPrice();
	}
	const firstBid_ = await game_.getBidInfoAt(firstBidRoundNum_, 0n);
	return firstBid_.raffleCumulativeWeight * ETH_DUTCH_AUCTION_OPENING_PRICE_MULTIPLIER;
}

/**
JS mirror of the ETH Dutch auction price at a given elapsed-since-activation duration.
@param {bigint} openingPrice_
@param {bigint} elapsedDuration_
@param {bigint} dutchAuctionDuration_
@param {bigint} endingBidPriceDivisor_
*/
function ethDutchAuctionPrice(openingPrice_, elapsedDuration_, dutchAuctionDuration_, endingBidPriceDivisor_) {
	if (elapsedDuration_ <= 0n) {
		return openingPrice_;
	}
	const endingBidPrice_ = openingPrice_ / endingBidPriceDivisor_ + 1n;
	if (elapsedDuration_ < dutchAuctionDuration_) {
		const difference_ = openingPrice_ - endingBidPrice_;
		return openingPrice_ - difference_ * elapsedDuration_ / dutchAuctionDuration_;
	}
	return endingBidPrice_;
}

/** Checks the bidding fields without assuming that champion statistics have been finalized. */
async function assertRoundBidStats(game_, roundNum_, expectedStats_) {
	const stats_ = await game_.roundStats(roundNum_);
	for (const [name_, value_] of Object.entries(expectedStats_)) {
		expect(stats_[name_], `round ${roundNum_}: ${name_}`).equal(value_);
	}
}

describe("CosmicSignatureGame-All-Versions-Bidding", function () {
	it("opens the next ETH Dutch auction at a multiple of the undiscounted first bid price", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_) => {
			const bidder_ = contracts_.signers[1];
			await waitForTransactionReceipt(contracts_.randomWalkNft.connect(bidder_).mint({ value: await contracts_.randomWalkNft.getMintPrice() }));
			const randomWalkNftId_ = (await contracts_.randomWalkNft.totalSupply()) - 1n;
			await activateCurrentRound(game_, contracts_.ownerSigner);

			const firstBidPrice_ = await game_.getNextEthBidPriceAdvanced(1n);
			const discountedPrice_ = await game_.getEthPlusRandomWalkNftBidPrice(firstBidPrice_);
			expect(discountedPrice_).lessThan(firstBidPrice_);
			await waitForTransactionReceipt(game_.connect(bidder_).bidWithEth(randomWalkNftId_, "", 0n, { value: discountedPrice_ }));
			expect((await game_.getBidInfoAt(roundNum_, 0n)).raffleCumulativeWeight).equal(firstBidPrice_);

			await bidWithEthAt(game_, contracts_.signers[2], (await getLatestBlockTimestamp()) + 1n);
			await finishGameRound(contracts_, game_);
			expect(await game_.getNextEthBidPrice()).equal(firstBidPrice_ * ETH_DUTCH_AUCTION_OPENING_PRICE_MULTIPLIER);
		}, 3);
	});

	it("halves the ETH Dutch auction ending price after the Dutch auction has elapsed", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_) => {
			// Round zero has no ETH Dutch auction.
			if (roundNum_ === 0n) {
				await activateRoundBidAndClaimMainPrize(contracts_, game_);
				return;
			}

			const endingBidPriceDivisorBefore_ = await game_.ethDutchAuctionEndingBidPriceDivisor();
			const durationDivisorBefore_ = await game_.ethDutchAuctionDurationDivisor();
			const [ethDutchAuctionDuration_,] = await game_.getEthDutchAuctionDurations();
			const halveTime_ = (await game_.roundActivationTime()) + ethDutchAuctionDuration_ + 1n;
			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(halveTime_),]);

			await expect(game_.connect(contracts_.ownerSigner).halveEthDutchAuctionEndingBidPrice())
				.emit(game_, "EthDutchAuctionEndingBidPriceDivisorChanged")
				.withArgs(endingBidPriceDivisorBefore_ * 2n);

			expect(await game_.ethDutchAuctionEndingBidPriceDivisor()).equal(endingBidPriceDivisorBefore_ * 2n);
			const durationDivisorAfter_ = await game_.ethDutchAuctionDurationDivisor();
			expect(durationDivisorAfter_).greaterThan(0n);
			expect(durationDivisorAfter_).lessThanOrEqual(durationDivisorBefore_);
			await bidAndClaimMainPrize(contracts_, game_);

			// Comment-202508102 relates and/or applies.
			const ownerGame_ = game_.connect(contracts_.ownerSigner);
			await waitForTransactionReceipt(ownerGame_.setEthDutchAuctionDurationDivisor(durationDivisorBefore_));
			await waitForTransactionReceipt(ownerGame_.setEthDutchAuctionEndingBidPriceDivisor(endingBidPriceDivisorBefore_));
		});
	});

	it("keeps ETH Dutch auction ending-price divisor doubling checked", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			// Round zero has no ETH Dutch auction. Check the next round's Dutch auction after each claim.
			await activateRoundBidAndClaimMainPrize(contracts_, game_);
			const gameForOwner_ = game_.connect(contracts_.ownerSigner);
			const normalEndingBidPriceDivisor_ = await game_.ethDutchAuctionEndingBidPriceDivisor();
			const endingBidPriceDivisor_ = 1n << 255n;
			await waitForTransactionReceipt(gameForOwner_.setEthDutchAuctionEndingBidPriceDivisor(endingBidPriceDivisor_));
			const durationDivisor_ = await game_.ethDutchAuctionDurationDivisor();
			const [dutchAuctionDuration_] = await game_.getEthDutchAuctionDurations();
			await mineAtOrAfter((await game_.roundActivationTime()) + dutchAuctionDuration_ + 1n);

			// Comment-202508192: require the overflow panic, not division by zero after a wrapped doubling.
			await expect(gameForOwner_.halveEthDutchAuctionEndingBidPrice()).revertedWithPanic(0x11);
			expect(await game_.ethDutchAuctionEndingBidPriceDivisor()).equal(endingBidPriceDivisor_);
			expect(await game_.ethDutchAuctionDurationDivisor()).equal(durationDivisor_);

			await waitForTransactionReceipt(gameForOwner_.setRoundActivationTime((await getLatestBlockTimestamp()) + SECONDS_PER_HOUR));
			await waitForTransactionReceipt(gameForOwner_.setEthDutchAuctionEndingBidPriceDivisor(normalEndingBidPriceDivisor_));
		});
	});

	it("ETH refund receive by bidder reversal", async function () {
		await testAcrossGameVersions(async (contracts_, cosmicSignatureGameProxy_, roundNum_, contractVersionNumber_) => {
			const bidderContractFactory_ = await hre.ethers.getContractFactory("BidderContract", contracts_.deployerSigner);
			const bidderContract_ = await bidderContractFactory_.deploy(contracts_.cosmicSignatureGameProxyAddress);
			await bidderContract_.waitForDeployment();
			const bidderContractAddress_ = await bidderContract_.getAddress();

			await waitForTransactionReceipt(bidderContract_.connect(contracts_.signers[3]).setContractVersionNumber(BigInt(contractVersionNumber_)));
			await activateCurrentRound(cosmicSignatureGameProxy_, contracts_.ownerSigner);
			const ethBidAmount_ = (await cosmicSignatureGameProxy_.getNextEthBidPriceAdvanced(1n)) + 10n ** 18n;

			for ( let bidderContractEthDepositAcceptanceModeCode_ = 2n; bidderContractEthDepositAcceptanceModeCode_ >= 0n; -- bidderContractEthDepositAcceptanceModeCode_ ) {
				await waitForTransactionReceipt(bidderContract_.connect(contracts_.signers[3]).setEthDepositAcceptanceModeCode(bidderContractEthDepositAcceptanceModeCode_));
				const requiredEthBidAmount_ = await cosmicSignatureGameProxy_.getNextEthBidPriceAdvanced(1n);
				const ethRefundAmount_ = ethBidAmount_ - requiredEthBidAmount_;

				// [Comment-202606162]
				// Issue. This test is not aware that the game can swallow a too small refund amount.
				// [/Comment-202606162]
				expect(ethRefundAmount_).greaterThan(0n);

				/** @type {Promise<import("hardhat").ethers.TransactionResponse>} */
				const transactionResponsePromise_ = bidderContract_.connect(contracts_.signers[4]).doBidWithEth({value: ethBidAmount_,});
				const transactionResponsePromiseAssertion_ = expect(transactionResponsePromise_);
				if (contractVersionNumber_ < 3 && bidderContractEthDepositAcceptanceModeCode_ > 0n) {
					await transactionResponsePromiseAssertion_.revertedWithCustomError(cosmicSignatureGameProxy_, "FundTransferFailed")
						.withArgs("ETH refund transfer failed.", bidderContractAddress_, ethRefundAmount_);
				} else if (bidderContractEthDepositAcceptanceModeCode_ == 1n) {
					await transactionResponsePromiseAssertion_.revertedWith("I am not accepting deposits.");
				} else if (bidderContractEthDepositAcceptanceModeCode_ == 2n) {
					await transactionResponsePromiseAssertion_.revertedWithPanic(0x01);
				} else {
					await transactionResponsePromiseAssertion_.emit(cosmicSignatureGameProxy_, "BidPlaced");
				}
				const bidderContractEthBalanceAmount_ = await hre.ethers.provider.getBalance(bidderContractAddress_);
				expect(bidderContractEthBalanceAmount_).equal((bidderContractEthDepositAcceptanceModeCode_ > 0n) ? 0n : ethRefundAmount_);
			}

			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(await cosmicSignatureGameProxy_.mainPrizeTime())]);
			await waitForTransactionReceipt(bidderContract_.doClaimMainPrize());
		});
	});

	// Tests interactions with hostile ETH recipients and broken donated tokens.
	it("broken ERC-20 and ERC-721 donation transfers revert the whole bid atomically", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			await activateCurrentRound(game_, contracts_.ownerSigner);

			const brokenToken_ = await deployBrokenToken(contracts_.prizesWallet, contracts_.signers[10]);
			await waitForTransactionReceipt(brokenToken_.setModeCode(1n));
			const brokenTokenAddress_ = await brokenToken_.getAddress();
			const bidder_ = contracts_.signers[1];

			await expect(
				game_.connect(bidder_).bidWithEthAndDonateToken(
					-1n,
					"",
					...(game_.interface.getFunction("bidWithEth").inputs.length === 3 ? [0n] : []),
					brokenTokenAddress_,
					1n,
					{ value: await game_.getNextEthBidPriceAdvanced(1n) }
				)
			).revertedWith("BrokenToken rejects transferFrom.");
			expect(await getLastBidderAddress(game_)).equal(hre.ethers.ZeroAddress);

			const donatedNftIndex_ = await contracts_.prizesWallet.nextDonatedNftIndex();
			await expect(
				game_.connect(bidder_).bidWithEthAndDonateNft(
					-1n,
					"",
					...(game_.interface.getFunction("bidWithEth").inputs.length === 3 ? [0n] : []),
					brokenTokenAddress_,
					42n,
					{ value: await game_.getNextEthBidPriceAdvanced(1n) }
				)
			).revertedWith("BrokenToken rejects transferFrom.");
			expect(await getLastBidderAddress(game_)).equal(hre.ethers.ZeroAddress);
			expect(await contracts_.prizesWallet.nextDonatedNftIndex()).equal(donatedNftIndex_);
			await bidAndClaimMainPrize(contracts_, game_);
		});
	});

	// [Comment-202507055]
	// Multiple similar tests exist.
	// [/Comment-202507055]
	// [Comment-202507057/]
	it("Reentries by donated ERC-20 and ERC-721 token contracts", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, contractVersionNumber_) => {
			const maliciousTokenFactory_ = await hre.ethers.getContractFactory("MaliciousToken", contracts_.deployerSigner);
			const maliciousToken_ = await maliciousTokenFactory_.deploy(hre.ethers.ZeroAddress, contracts_.cosmicSignatureGameProxyAddress);
			await maliciousToken_.waitForDeployment();
			const maliciousTokenAddress_ = await maliciousToken_.getAddress();

			const ethPriceToPayMaxLimit_ = 10n ** (18n - 2n);
			const ethDonationAmount_ = ethPriceToPayMaxLimit_ * 1_000n;
			await waitForTransactionReceipt(contracts_.signers[4].sendTransaction({to: maliciousTokenAddress_, value: ethDonationAmount_,}));
			const cosmicSignatureGameProxy_ = game_;

			const ensureSignerCstBalanceIsSufficientToPlaceCstBid_ = async () => {
				let nextCstBidPrice_;
				for (;;) {
					nextCstBidPrice_ = await cosmicSignatureGameProxy_.getNextCstBidPriceAdvanced(1n);
					if (await contracts_.cosmicSignatureToken.balanceOf(contracts_.signers[5].address) >= nextCstBidPrice_) {
						// console.info("%s", `202507052 ${hre.ethers.formatEther(nextCstBidPrice_)}`);
						break;
					}
					// console.info("%s", "202507046");

					// [Comment-202606166]
					// Reducing the next CST bid price.
					// In V2+, also increasing bid CST reward.
					// [/Comment-202606166]
					await hre.ethers.provider.send("evm_increaseTime", [Number(SECONDS_PER_HOUR),]);
					// await hre.ethers.provider.send("evm_mine");

					// Placing an ETH bid to get some CST.
					await hre.ethers.provider.send("evm_mine");
					await bidWithEthAt(game_, contracts_.signers[5], await getLatestBlockTimestamp() + 1n);
				}
				return nextCstBidPrice_;
			};

			await waitForTransactionReceipt(maliciousToken_.connect(contracts_.signers[4]).setContractVersionNumber(BigInt(contractVersionNumber_)));
			await setRoundActivationTimeIfNeeded(cosmicSignatureGameProxy_.connect(contracts_.ownerSigner), 2n);
			let ethBidPlaced_ = false;

			for ( let counter_ = 0; counter_ < 200; ++ counter_ ) {
				let randomNumber_ = generateRandomUInt16();

				// Comment-202507062 applies.
				const maliciousTokenModeCode_ = BigInt(randomNumber_ % (10 * 2) + 1);

				// console.info("%s", `202507155 ${maliciousTokenModeCode_}`);
				await waitForTransactionReceipt(maliciousToken_.connect(contracts_.signers[4]).setModeCode(maliciousTokenModeCode_));
				const ethBidValue_ = await game_.getNextEthBidPriceAdvanced(1n);
				/** @type {Promise<import("hardhat").ethers.TransactionResponse>} */
				let transactionResponsePromise_;
				randomNumber_ = generateRandomUInt8();
				const choiceCode_ = randomNumber_ % (( ! ethBidPlaced_ ) ? 2 : 4);
				switch (choiceCode_) {
					case 0: {
						// console.info("%s", "202507047");
						transactionResponsePromise_ =
							(contractVersionNumber_ <= 1) ?
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithEthAndDonateToken(-1n, "", maliciousTokenAddress_, 1n, {value: ethBidValue_,}) :
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithEthAndDonateToken(-1n, "", 0n, maliciousTokenAddress_, 1n, {value: ethBidValue_,});
						break;
					}
					case 1: {
						// console.info("%s", "202507048");
						transactionResponsePromise_ =
							(contractVersionNumber_ <= 1) ?
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithEthAndDonateNft(-1n, "", maliciousTokenAddress_, 0n, {value: ethBidValue_,}) :
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithEthAndDonateNft(-1n, "", 0n, maliciousTokenAddress_, 0n, {value: ethBidValue_,});
						break;
					}
					case 2: {
						// console.info("%s", "202507049");
						const nextCstBidPrice_ = await ensureSignerCstBalanceIsSufficientToPlaceCstBid_();
						transactionResponsePromise_ =
							(contractVersionNumber_ <= 1) ?
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithCstAndDonateToken(nextCstBidPrice_, "", maliciousTokenAddress_, 1n) :
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithCstAndDonateToken(nextCstBidPrice_, "", 0n, maliciousTokenAddress_, 1n);
						break;
					}
					default: {
						// console.info("%s", "202507050");
						const nextCstBidPrice_ = await ensureSignerCstBalanceIsSufficientToPlaceCstBid_();
						transactionResponsePromise_ =
							(contractVersionNumber_ <= 1) ?
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithCstAndDonateNft(nextCstBidPrice_, "", maliciousTokenAddress_, 0n) :
							cosmicSignatureGameProxy_.connect(contracts_.signers[5]).bidWithCstAndDonateNft(nextCstBidPrice_, "", 0n, maliciousTokenAddress_, 0n);
						break;
					}
				}

				// Comment-202507062 applies.
				if (maliciousTokenModeCode_ <= 10n) {

					// console.info("%s", "202507044");
					await expect(transactionResponsePromise_).revertedWithCustomError(cosmicSignatureGameProxy_, "ReentrancyGuardReentrantCall");
				} else {
					// console.info("%s", "202507045");
					await waitForTransactionReceipt(transactionResponsePromise_);
					// if (choiceCode_ <= 1) {
						// console.info("%s", "202507051");
						ethBidPlaced_ = true;
					// }

					// Comment-202606166 applies.
					// Issue. On the last iteration of the loop, it would be better to not do this. But keeping it simpe.
					await hre.ethers.provider.send("evm_increaseTime", [59 * 60,]);
					// await hre.ethers.provider.send("evm_mine");
				}
			}

			if (ethBidPlaced_) {
				await finishGameRound(contracts_, game_);
			} else {
				await bidAndClaimMainPrize(contracts_, game_);
			}
		});
	});

	it("adjusts the CST decline multiplier within its duration bound for every bid entry point, including zero-price CST bids after long waits", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			const bidder_ = contracts_.signers[1];
			const gameForBidder_ = game_.connect(bidder_);
			const changeDivisor_ = 20n + BigInt(generateRandomUInt16() % 181);
			await waitForTransactionReceipt(game_.connect(contracts_.ownerSigner).setCstBidPriceDeclineMultiplierChangeDivisor(changeDivisor_));

			// Exercise the configured price floor when it exceeds the new duration-based floor.
			await waitForTransactionReceipt(game_.connect(contracts_.ownerSigner).setCstDutchAuctionOpeningPriceMinLimit(100n * 10n ** 18n));

			const mockToken_ = await (await hre.ethers.getContractFactory("FuzzTestMockErc20", bidder_)).deploy();
			await mockToken_.waitForDeployment();
			await waitForTransactionReceipt(mockToken_.mint(bidder_.address, 2n));
			await waitForTransactionReceipt(mockToken_.approve(contracts_.prizesWalletAddress, 2n));
			const mockNft_ = await (await hre.ethers.getContractFactory("FuzzTestMockErc721", bidder_)).deploy();
			await mockNft_.waitForDeployment();
			const nftIds_ = [];
			for (let nftIndex_ = 0; nftIndex_ < 2; ++ nftIndex_) {
				nftIds_.push(await mockNft_.mint.staticCall(bidder_.address));
				await waitForTransactionReceipt(mockNft_.mint(bidder_.address));
			}
			await waitForTransactionReceipt(mockNft_.setApprovalForAll(contracts_.prizesWalletAddress, true));
			await waitForTransactionReceipt(contracts_.randomWalkNft.connect(bidder_).mint({value: await contracts_.randomWalkNft.getMintPrice(),}));
			const randomWalkNftId_ = (await contracts_.randomWalkNft.totalSupply()) - 1n;
			await activateCurrentRound(game_, contracts_.ownerSigner);

			const ethBidSubmissions_ = [
				(ethBidPrice_) => gameForBidder_.bidWithEth(-1n, "", 0n, {value: ethBidPrice_,}),
				(ethBidPrice_) => bidder_.sendTransaction({to: contracts_.cosmicSignatureGameProxyAddress, value: ethBidPrice_,}),
				(ethBidPrice_) => gameForBidder_.bidWithEth(randomWalkNftId_, "", 0n, {value: ethBidPrice_,}),
				(ethBidPrice_) => gameForBidder_.bidWithEthAndDonateToken(-1n, "", 0n, mockToken_, 1n, {value: ethBidPrice_,}),
				(ethBidPrice_) => gameForBidder_.bidWithEthAndDonateNft(-1n, "", 0n, mockNft_, nftIds_[0], {value: ethBidPrice_,}),
			];
			for (const submitBid_ of ethBidSubmissions_) {
				const expectedMultiplier_ = getV3CstBidPriceDeclineMultiplierAfterEthBid(
					await game_.nextRoundFirstCstDutchAuctionOpeningPrice(),
					await game_.cstBidPriceDeclineMultiplier(),
					changeDivisor_
				);
				const receipt_ = await waitForTransactionReceipt(submitBid_(await game_.getNextEthBidPriceAdvanced(1n)));
				expect(await game_.cstBidPriceDeclineMultiplier()).equal(expectedMultiplier_);
				expect(findParsedEvent(receipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(expectedMultiplier_);
				await assertCstDutchAuctionDurations(game_);
			}

			const cstBidSubmissions_ = [
				() => gameForBidder_.bidWithCst(0n, "", 0n),
				() => gameForBidder_.bidWithCstAndDonateToken(0n, "", 0n, mockToken_, 1n),
				() => gameForBidder_.bidWithCstAndDonateNft(0n, "", 0n, mockNft_, nftIds_[1]),
			];
			for (const submitBid_ of cstBidSubmissions_) {
				const statsBefore_ = await game_.roundStats(await game_.roundNum());
				const dutchAuctionBefore_ = await readCstDutchAuctionState(game_);
				const durationBefore_ = await assertCstDutchAuctionDurations(game_);
				const waitDuration_ = (3n + BigInt(generateRandomUInt16() % 19)) * SECONDS_PER_DAY;
				await mineAtOrAfter(dutchAuctionBefore_.openingTimeStamp + durationBefore_ + waitDuration_);
				expect(await readCstDutchAuctionState(game_)).deep.equal(dutchAuctionBefore_);
				expect(await assertCstDutchAuctionDurations(game_)).equal(durationBefore_);
				expect(await game_.getNextCstBidPrice()).equal(0n);

				const expectedMultiplier_ = tryReduceValueExponentially(dutchAuctionBefore_.declineMultiplier, changeDivisor_);
				const receipt_ = await waitForTransactionReceipt(submitBid_());
				const bidPlaced_ = findParsedEvent(receipt_, game_, "BidPlaced");
				expect(bidPlaced_.args.paidCstPrice).equal(0n);
				expect(bidPlaced_.args.cstBidPriceDeclineMultiplier).equal(expectedMultiplier_);
				expect(await game_.cstBidPriceDeclineMultiplier()).equal(expectedMultiplier_);
				expect(dutchAuctionBefore_.openingPriceMinLimit).greaterThan(expectedMultiplier_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
				expect(await game_.cstDutchAuctionOpeningPrice()).equal(dutchAuctionBefore_.openingPriceMinLimit);
				expect(await game_.cstDutchAuctionOpeningTimeStamp()).equal(await blockTimestampOfReceipt(receipt_));
				await assertRoundBidStats(game_, await game_.roundNum(), {
					numBids: statsBefore_.numBids + 1n,
					numCstBids: statsBefore_.numCstBids + 1n,
					totalSpentEthAmount: statsBefore_.totalSpentEthAmount,
					totalSpentCstAmount: 0n,
					maxEthBidPrice: statsBefore_.maxEthBidPrice,
					maxCstBidPrice: 0n,
				});
				await assertCstDutchAuctionDurations(game_);
			}
			await finishGameRound(contracts_, game_);
		}, 3);
	});

	it("restarts a free CST bid at the reduced multiplier's three-minute floor and raises prices on prompt follow-up bids", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			const ownerGame_ = game_.connect(contracts_.ownerSigner);
			const bidder_ = contracts_.signers[1];
			const bidderGame_ = game_.connect(bidder_);

			// Keep the fixed floor below the three-minute floor as the opening price falls across rounds.
			const initialOpeningPrice_ = await game_.nextRoundFirstCstDutchAuctionOpeningPrice();
			const initialMultiplier_ = initialOpeningPrice_ / (2n * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
			await waitForTransactionReceipt(ownerGame_.setCstDutchAuctionOpeningPriceMinLimit(initialOpeningPrice_ / 4n));
			await waitForTransactionReceipt(ownerGame_.setCstBidPriceDeclineMultiplier(initialMultiplier_));

			// The free bid rewards this same bidder, funding the subsequent paid bids without token impersonation.
			await waitForTransactionReceipt(ownerGame_.setBidCstRewardAmountMultiplier(1000n * DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER));
			await activateCurrentRound(game_, contracts_.ownerSigner);
			await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			const initialDutchAuction_ = await readCstDutchAuctionState(game_);
			const initialDuration_ = await assertCstDutchAuctionDurations(game_);
			await setNextBlockTimeToAtLeast(initialDutchAuction_.openingTimeStamp + initialDuration_);
			const freeBidReceipt_ = await waitForTransactionReceipt(bidderGame_.bidWithCst(0n, "", 0n));
			expect(findParsedEvent(freeBidReceipt_, game_, "BidPlaced").args.paidCstPrice).equal(0n);

			const reducedMultiplier_ = tryReduceValueExponentially(initialDutchAuction_.declineMultiplier, initialDutchAuction_.changeDivisor);
			const openingPrice_ = reducedMultiplier_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT;
			expect(openingPrice_).greaterThan(initialDutchAuction_.openingPriceMinLimit);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(reducedMultiplier_);
			expect(await game_.cstDutchAuctionOpeningPrice()).equal(openingPrice_);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(openingPrice_);
			expect(await assertCstDutchAuctionDurations(game_)).equal(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
			const restartTimeStamp_ = await blockTimestampOfReceipt(freeBidReceipt_);
			const remainingDurationUntilPremium_ = (await game_.mainPrizeTime()) - (await game_.getRoundLateBidDuration()) - restartTimeStamp_;
			expect(remainingDurationUntilPremium_).greaterThan(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
			expect(await game_.getNextCstBidPriceAdvanced(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT - 1n)).equal(reducedMultiplier_);
			expect(await game_.getNextCstBidPriceAdvanced(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT)).equal(0n);

			await mineAtOrAfter(restartTimeStamp_ + 1n);
			const priceAfterOneSecond_ = openingPrice_ - reducedMultiplier_;
			expect(await game_.getNextCstBidPrice()).equal(priceAfterOneSecond_);
			await expect(bidderGame_.bidWithCst.staticCall(0n, "", 0n))
				.revertedWithCustomError(game_, "InsufficientReceivedBidAmount").withArgs(priceAfterOneSecond_, 0n);

			// Bid before half the minimum duration, then again sooner: doubling the paid base price now dominates.
			for (const elapsedDuration_ of [CST_DUTCH_AUCTION_DURATION_MIN_LIMIT / 2n - 1n, 30n, 1n]) {
				const dutchAuctionBefore_ = await readCstDutchAuctionState(game_);
				const bidTime_ = dutchAuctionBefore_.openingTimeStamp + elapsedDuration_;
				const paidCstPrice_ = dutchAuctionBefore_.openingPrice - elapsedDuration_ * dutchAuctionBefore_.declineMultiplier;
				const newMultiplier_ = tryReduceValueExponentially(dutchAuctionBefore_.declineMultiplier, dutchAuctionBefore_.changeDivisor);
				const newOpeningPrice_ = paidCstPrice_ * 2n;
				expect(newOpeningPrice_).greaterThan(dutchAuctionBefore_.openingPrice);
				expect(newOpeningPrice_).greaterThan(newMultiplier_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
				expect(await contracts_.cosmicSignatureToken.balanceOf(bidder_.address)).at.least(paidCstPrice_);
				await setNextBlockTimeToAtLeast(bidTime_);
				const receipt_ = await waitForTransactionReceipt(bidderGame_.bidWithCst(paidCstPrice_, "", 0n));
				expect(findParsedEvent(receipt_, game_, "BidPlaced").args.paidCstPrice).equal(paidCstPrice_);
				expect(await game_.cstBidPriceDeclineMultiplier()).equal(newMultiplier_);
				expect(await game_.cstDutchAuctionOpeningPrice()).equal(newOpeningPrice_);
				expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(openingPrice_);
				expect(await assertCstDutchAuctionDurations(game_)).greaterThan(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
			}
			await finishGameRound(contracts_, game_);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(openingPrice_);
		}, 3);
	});

	it("accepts the exact CST duration boundary, rejects further increases, and selects current or carried-over price anchors", async function () {
		let previousRoundOpeningPrice_;
		await testAcrossGameVersions(async (contracts_, game_) => {
			const ownerGame_ = game_.connect(contracts_.ownerSigner);
			const bidder_ = contracts_.signers[1];
			const openingPriceBeforeFirstCstBid_ = await game_.nextRoundFirstCstDutchAuctionOpeningPrice();
			const changeDivisor_ = 100n;
			const multiplier_ = openingPriceBeforeFirstCstBid_ / (CST_DUTCH_AUCTION_DURATION_MIN_LIMIT * (changeDivisor_ + 1n)) * (changeDivisor_ + 1n);
			const boundaryPrice_ = multiplier_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT;
			await waitForTransactionReceipt(ownerGame_.setCstBidPriceDeclineMultiplier(multiplier_));
			await waitForTransactionReceipt(ownerGame_.setCstBidPriceDeclineMultiplierChangeDivisor(changeDivisor_));
			await waitForTransactionReceipt(ownerGame_.setCstDutchAuctionOpeningPriceMinLimit(boundaryPrice_));
			await waitForTransactionReceipt(ownerGame_.setBidCstRewardAmountMultiplier(1000n * DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER));
			await activateCurrentRound(game_, contracts_.ownerSigner);

			const rejectedCandidate_ = tryIncreaseValueExponentially(multiplier_, changeDivisor_);
			expect(rejectedCandidate_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).greaterThan(openingPriceBeforeFirstCstBid_);
			if (previousRoundOpeningPrice_ !== undefined) {
				// The previous round's final CST Dutch auction opening price would incorrectly allow this increase.
				expect(rejectedCandidate_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).lessThan(previousRoundOpeningPrice_);
			}
			const firstReceipt_ = await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(findParsedEvent(firstReceipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(multiplier_);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplier_);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(openingPriceBeforeFirstCstBid_);

			// Another ETH bid before the first CST bid must use the same carried-over anchor.
			const secondReceipt_ = await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(findParsedEvent(secondReceipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(multiplier_);
			await setNextBlockTimeToAtLeast((await game_.cstDutchAuctionOpeningTimeStamp()) + (await assertCstDutchAuctionDurations(game_)));
			await waitForTransactionReceipt(game_.connect(bidder_).bidWithCst(0n, "", 0n));
			const reducedMultiplier_ = tryReduceValueExponentially(multiplier_, changeDivisor_);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(reducedMultiplier_);
			expect(await game_.cstDutchAuctionOpeningPrice()).equal(boundaryPrice_);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(boundaryPrice_);
			expect(tryIncreaseValueExponentially(reducedMultiplier_, changeDivisor_) * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).equal(boundaryPrice_);

			const equalityReceipt_ = await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(findParsedEvent(equalityReceipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(multiplier_);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplier_);
			expect(await assertCstDutchAuctionDurations(game_)).equal(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);

			const ethBidPriceBefore_ = await game_.nextEthBidPrice();
			const rejectionReceipt_ = await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(findParsedEvent(rejectionReceipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(multiplier_);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplier_);
			expect(await game_.nextEthBidPrice()).equal(tryIncreaseValueExponentially(ethBidPriceBefore_, await game_.ethBidPriceIncreaseDivisor()) + 1n);
			expect(await game_.cstDutchAuctionOpeningPrice()).equal(boundaryPrice_);
			expect(await assertCstDutchAuctionDurations(game_)).equal(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);

			// A prompt paid CST bid doubles the current anchor without changing the next-round anchor.
			const bidTime_ = (await getLatestBlockTimestamp()) + 1n;
			const cstPrice_ = boundaryPrice_ - (bidTime_ - await game_.cstDutchAuctionOpeningTimeStamp()) * multiplier_;
			expect(await contracts_.cosmicSignatureToken.balanceOf(bidder_.address)).at.least(cstPrice_);
			await setNextBlockTimeToAtLeast(bidTime_);
			const cstReceipt_ = await waitForTransactionReceipt(game_.connect(bidder_).bidWithCst(cstPrice_, "", 0n));
			expect(findParsedEvent(cstReceipt_, game_, "BidPlaced").args.paidCstPrice).equal(cstPrice_);
			expect(await game_.cstDutchAuctionOpeningPrice()).equal(cstPrice_ * 2n);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(boundaryPrice_);
			await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplier_);
			expect(rejectedCandidate_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).greaterThan(boundaryPrice_);
			expect(rejectedCandidate_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).lessThan(cstPrice_ * 2n);
			const acceptedReceipt_ = await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(findParsedEvent(acceptedReceipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(rejectedCandidate_);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(rejectedCandidate_);
			previousRoundOpeningPrice_ = await game_.cstDutchAuctionOpeningPrice();
			await finishGameRound(contracts_, game_);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(boundaryPrice_);
		}, 3);
	});

	it("rejects a CST duration below three minutes despite rounded-up duration and retains the fixed price floor on repeated free bids", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			const ownerGame_ = game_.connect(contracts_.ownerSigner);
			const bidder_ = contracts_.signers[1];
			const changeDivisor_ = 100n;
			const openingPriceBeforeFirstCstBid_ = await game_.nextRoundFirstCstDutchAuctionOpeningPrice();
			const initialMultiplier_ = openingPriceBeforeFirstCstBid_ / (2n * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
			const multiplierAfterEthBid_ = tryIncreaseValueExponentially(initialMultiplier_, changeDivisor_);
			const multiplierAfterCstBid_ = tryReduceValueExponentially(multiplierAfterEthBid_, changeDivisor_);
			const rejectedCandidate_ = tryIncreaseValueExponentially(multiplierAfterCstBid_, changeDivisor_);
			const minimumPrice_ = rejectedCandidate_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT - 1n;
			await waitForTransactionReceipt(ownerGame_.setCstBidPriceDeclineMultiplier(initialMultiplier_));
			await waitForTransactionReceipt(ownerGame_.setCstBidPriceDeclineMultiplierChangeDivisor(changeDivisor_));
			await waitForTransactionReceipt(ownerGame_.setCstDutchAuctionOpeningPriceMinLimit(minimumPrice_));
			await activateCurrentRound(game_, contracts_.ownerSigner);
			expect(multiplierAfterEthBid_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).lessThan(openingPriceBeforeFirstCstBid_);
			await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplierAfterEthBid_);
			await setNextBlockTimeToAtLeast((await game_.cstDutchAuctionOpeningTimeStamp()) + (await assertCstDutchAuctionDurations(game_)));
			await waitForTransactionReceipt(game_.connect(bidder_).bidWithCst(0n, "", 0n));
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplierAfterCstBid_);
			expect(await game_.cstDutchAuctionOpeningPrice()).equal(minimumPrice_);
			expect(getV3CstDutchAuctionDuration(minimumPrice_, rejectedCandidate_)).equal(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);
			expect(rejectedCandidate_ * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT).equal(minimumPrice_ + 1n);

			const receipt_ = await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);
			expect(findParsedEvent(receipt_, game_, "BidPlaced").args.cstBidPriceDeclineMultiplier).equal(multiplierAfterCstBid_);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(multiplierAfterCstBid_);
			let duration_ = await assertCstDutchAuctionDurations(game_);
			expect(duration_).greaterThan(CST_DUTCH_AUCTION_DURATION_MIN_LIMIT);

			// The fixed price floor prevents consecutive free bids from keeping the duration pinned to three minutes.
			for (let bidIndex_ = 0; bidIndex_ < 3; ++ bidIndex_) {
				const multiplierBefore_ = await game_.cstBidPriceDeclineMultiplier();
				await setNextBlockTimeToAtLeast((await game_.cstDutchAuctionOpeningTimeStamp()) + duration_);
				await waitForTransactionReceipt(game_.connect(bidder_).bidWithCst(0n, "", 0n));
				expect(await game_.cstBidPriceDeclineMultiplier()).equal(tryReduceValueExponentially(multiplierBefore_, changeDivisor_));
				expect(await game_.cstDutchAuctionOpeningPrice()).equal(minimumPrice_);
				const newDuration_ = await assertCstDutchAuctionDurations(game_);
				expect(newDuration_).greaterThan(duration_);
				duration_ = newDuration_;
			}
			await finishGameRound(contracts_, game_);
		}, 3);
	});

	it("advances CST Dutch auction elapsed duration and price through long bid-free waits without changing its total duration", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			await activateCurrentRound(game_, contracts_.ownerSigner);
			await bidWithEthAt(game_, contracts_.signers[1], (await getLatestBlockTimestamp()) + 10n);
			const dutchAuction_ = await readCstDutchAuctionState(game_);
			const duration_ = await assertCstDutchAuctionDurations(game_);

			// The price reaches zero before the premium window, so these quotes equal the premium-free price.
			expect(dutchAuction_.openingTimeStamp + duration_).lessThan((await game_.mainPrizeTime()) - (await game_.getRoundLateBidDuration()));
			for (const elapsed_ of [1n, duration_ / 2n, duration_ - 1n, duration_, duration_ + (3n + BigInt(generateRandomUInt16() % 19)) * SECONDS_PER_DAY]) {
				await mineAtOrAfter(dutchAuction_.openingTimeStamp + elapsed_);
				expect(await readCstDutchAuctionState(game_)).deep.equal(dutchAuction_);
				expect(await assertCstDutchAuctionDurations(game_)).equal(duration_);
				const price_ = await game_.getNextCstBidPrice();
				expect(price_).equal(getV3CstBidPrice(dutchAuction_.nextRoundOpeningPrice, elapsed_, dutchAuction_.declineMultiplier));
				if (elapsed_ < duration_) {
					expect(price_).greaterThan(0n);
				} else {
					expect(price_).equal(0n);
				}
			}
			await finishGameRound(contracts_, game_);
		}, 3);
	});

	it("preserves CST Dutch auction parameters across unrelated actions and claims while selecting the next round's opening price", async function () {
		let prevRoundDutchAuction_;
		await testAcrossGameVersions(async (contracts_, game_) => {
			const ownerGame_ = game_.connect(contracts_.ownerSigner);
			const bidder1_ = contracts_.signers[1];
			const bidder2_ = contracts_.signers[2];
			const initialDutchAuction_ = await readCstDutchAuctionState(game_);
			await waitForTransactionReceipt(ownerGame_.setBidMessageLengthMaxLimit((await game_.bidMessageLengthMaxLimit()) + 1n));
			expect(await readCstDutchAuctionState(game_)).deep.equal(initialDutchAuction_);
			await activateCurrentRound(game_, contracts_.ownerSigner);
			expect(await readCstDutchAuctionState(game_)).deep.equal(initialDutchAuction_);
			const durationDivisorBefore_ = await game_.ethDutchAuctionDurationDivisor();
			const endingBidPriceDivisorBefore_ = await game_.ethDutchAuctionEndingBidPriceDivisor();
			if (prevRoundDutchAuction_) {
				// Halving the ETH Dutch auction's ending price leaves the carried CST Dutch auction alone.
				const nextDuration_ = await assertCstDutchAuctionDurations(game_);
				expect(prevRoundDutchAuction_).include(initialDutchAuction_);
				const [ethDutchAuctionDuration_] = await game_.getEthDutchAuctionDurations();
				await setNextBlockTimeToAtLeast((await game_.roundActivationTime()) + ethDutchAuctionDuration_ + 1n);
				await waitForTransactionReceipt(ownerGame_.halveEthDutchAuctionEndingBidPrice());
				expect(await readCstDutchAuctionState(game_)).deep.equal(initialDutchAuction_);
				expect(await assertCstDutchAuctionDurations(game_)).equal(nextDuration_);
			}
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 10n);
			expect(await game_.cstBidPriceDeclineMultiplier()).equal(
				getV3CstBidPriceDeclineMultiplierAfterEthBid(initialDutchAuction_.nextRoundOpeningPrice, initialDutchAuction_.declineMultiplier, initialDutchAuction_.changeDivisor)
			);
			expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(initialDutchAuction_.nextRoundOpeningPrice);
			expect(await game_.cstDutchAuctionOpeningTimeStamp()).equal(await getLatestBlockTimestamp());
			await assertCstDutchAuctionDurations(game_);
			await mineAtOrAfter((await getLatestBlockTimestamp()) + 10n * SECONDS_PER_DAY);
			await waitForTransactionReceipt(game_.connect(bidder2_).bidWithCst(0n, "", 0n));

			// The first CST bid rewards bidder1 and sets the next-round opening price to the greater floor.
			// A paid second CST bid makes the current and next-round opening prices different.
			const paidCstPrice_ = await game_.getNextCstBidPriceAdvanced(1n);
			expect(paidCstPrice_).greaterThan(0n);
			expect(await contracts_.cosmicSignatureToken.balanceOf(bidder1_.address)).greaterThan(paidCstPrice_);
			await setNextBlockTimeToAtLeast((await getLatestBlockTimestamp()) + 1n);
			await waitForTransactionReceipt(game_.connect(bidder1_).bidWithCst(paidCstPrice_, "", 0n));
			const dutchAuction_ = await readCstDutchAuctionState(game_);
			expect(dutchAuction_.openingPrice).greaterThan(dutchAuction_.nextRoundOpeningPrice);
			const currentDuration_ = await assertCstDutchAuctionDurations(game_);
			for (const donate_ of [
				() => game_.connect(bidder2_).donateEth({value: 1n,}),
				() => game_.connect(bidder2_).donateEthWithInfo("{}", {value: 1n,}),
			]) {
				await waitForTransactionReceipt(donate_());
				expect(await readCstDutchAuctionState(game_)).deep.equal(dutchAuction_);
				expect(await assertCstDutchAuctionDurations(game_)).equal(currentDuration_);
			}
			const roundNum_ = await game_.roundNum();
			await setNextBlockTimeToAtLeast(await game_.mainPrizeTime());
			await waitForTransactionReceipt(game_.connect(bidder1_).claimMainPrize());
			expect(await game_.roundNum()).equal(roundNum_ + 1n);
			expect(await game_.lastCstBidderAddress()).equal(hre.ethers.ZeroAddress);
			expect(dutchAuction_).include(await readCstDutchAuctionState(game_));
			const nextDuration_ = await assertCstDutchAuctionDurations(game_);
			expect(nextDuration_).lessThan(currentDuration_);
			if (prevRoundDutchAuction_) {
				// Comment-202508102 relates and/or applies.
				await waitForTransactionReceipt(ownerGame_.setEthDutchAuctionDurationDivisor(durationDivisorBefore_));
				await waitForTransactionReceipt(ownerGame_.setEthDutchAuctionEndingBidPriceDivisor(endingBidPriceDivisorBefore_));
			}
			prevRoundDutchAuction_ = dutchAuction_;
		}, 3);
	});

	it("allows random combinations of ETH, receive(), and CST bids within one block", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			const token_ = contracts_.cosmicSignatureToken;

			// Make all three bidders rich enough in CST for even the worst-case random sequence of 30 CST bids,
			// whose Dutch auction opening price can double after each bid.
			await waitForTransactionReceipt(
				game_.connect(contracts_.ownerSigner).setBidCstRewardAmountMultiplier(
					600_000_000_000n * DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER
				)
			);
			await activateCurrentRound(game_, contracts_.ownerSigner);
			const bidder1_ = contracts_.signers[1];
			const bidder2_ = contracts_.signers[2];
			const bidder3_ = contracts_.signers[3];
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 10n);
			await bidWithEthAt(game_, bidder2_, (await getLatestBlockTimestamp()) + 100n);
			await bidWithEthAt(game_, bidder3_, (await getLatestBlockTimestamp()) + 100n);
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 100n);

			expect(await token_.balanceOf(bidder1_.address)).greaterThan(0n);
			expect(await token_.balanceOf(bidder2_.address)).greaterThan(0n);
			expect(await token_.balanceOf(bidder3_.address)).greaterThan(0n);
			const ethDutchAuctionOpeningPrice_ = await getEthDutchAuctionOpeningPrice(game_, version_, roundNum_);
			const gameAddress_ = await game_.getAddress();
			const bidders_ = [bidder1_, bidder2_, bidder3_];
			const bidTypes_ = ["ETH", "receive", "CST"];

			/** @type {bigint} */
			const ethBidPriceIncreaseDivisor_ = await game_.ethBidPriceIncreaseDivisor();

			// [Comment-202609061]
			// Transactions submitted by different accounts do not inherently have a deterministic execution
			// order. Each transaction is therefore funded for any execution order, and the assertions below
			// do not depend on which randomly selected bid executes first.
			// [/Comment-202609061]
			for (let iterationIndex_ = 0; iterationIndex_ < 10; ++ iterationIndex_) {
				const bidTypeCombination_ = bidders_.map(() => bidTypes_[generateRandomUInt16() % bidTypes_.length]);
				const bidTime_ = (await getLatestBlockTimestamp()) + 100n;

				/** @type {bigint} */
				const ethBidPrice_ = await game_.getNextEthBidPriceAdvanced(100n);

				const ethBidValue_ = ethBidPrice_ * 10n;
				// const firstBidIndex_ = await game_.getTotalNumBids(roundNum_);
				const firstBidIndex_ = (await game_.roundStats(roundNum_)).numBids;
				const prevBidRaffleCumulativeWeight_ =
					(firstBidIndex_ > 0n) ?
					(await game_.getBidInfoAt(roundNum_, firstBidIndex_ - 1n)).raffleCumulativeWeight :
					0n;
				const submitBid_ = (bidType_, bidder_) => {
					switch (bidType_) {
						case "ETH":
							return game_.connect(bidder_).bidWithEth(-1n, "", 0n, { value: ethBidValue_, });
						case "receive":
							return bidder_.sendTransaction({ to: gameAddress_, value: ethBidValue_, });
						case "CST":
							return game_.connect(bidder_).bidWithCst(hre.ethers.MaxUint256, "", 0n);
						default:
							throw new Error(`Unexpected bid type: ${bidType_}`);
					}
				};

				let transactionResponses_;
				try {
					await hre.ethers.provider.send("evm_setAutomine", [false,]);
					await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_),]);

					// Comment-202609061 applies to this combination.
					transactionResponses_ = [];
					for (let bidderIndex_ = 0; bidderIndex_ < bidders_.length; ++ bidderIndex_) {
						transactionResponses_.push(await submitBid_(bidTypeCombination_[bidderIndex_], bidders_[bidderIndex_]));
					}

					await hre.ethers.provider.send("evm_mine");
				} finally {
					await hre.ethers.provider.send("evm_setAutomine", [true,]);
				}

				const receipts_ = await Promise.all(
					transactionResponses_.map(transactionResponse_ =>
						hre.ethers.provider.getTransactionReceipt(transactionResponse_.hash)
					)
				);
				const combinationDescription_ = bidTypeCombination_.join("+");
				expect(new Set(receipts_.map(receipt_ => receipt_.blockNumber)).size, combinationDescription_).equal(1);
				expect(receipts_.map(receipt_ => receipt_.status), combinationDescription_).deep.equal([1, 1, 1]);
				const bidCstRewardAmounts_ =
					receipts_.map(receipt_ => findParsedEvent(receipt_, game_, "BidPlaced").args.bidCstRewardAmount);
				expect(bidCstRewardAmounts_.filter(value_ => value_ === 0n).length, combinationDescription_).equal(2);
				expect(bidCstRewardAmounts_.filter(value_ => value_ > 0n).length, combinationDescription_).equal(1);

				const executedBids_ = receipts_.map((receipt_, submittedBidIndex_) => ({
					receipt: receipt_,
					bidType: bidTypeCombination_[submittedBidIndex_],
				})).sort((bid1_, bid2_) => bid1_.receipt.index - bid2_.receipt.index);
				let expectedBidRaffleWeight_ = ethBidPrice_;
				let cumulativeWeightBeforeBid_ = prevBidRaffleCumulativeWeight_;
				for ( let executionIndex_ = 0; executionIndex_ < executedBids_.length; ++ executionIndex_ ) {
					const bidInfo_ = await game_.getBidInfoAt(roundNum_, firstBidIndex_ + BigInt(executionIndex_));
					expect(
						bidInfo_.raffleCumulativeWeight - cumulativeWeightBeforeBid_,
						`${combinationDescription_}, executed bid ${executionIndex_}`
					).equal(expectedBidRaffleWeight_);
					cumulativeWeightBeforeBid_ = bidInfo_.raffleCumulativeWeight;
					if (executedBids_[executionIndex_].bidType !== "CST") {
						expectedBidRaffleWeight_ = tryIncreaseValueExponentially(expectedBidRaffleWeight_, ethBidPriceIncreaseDivisor_) + 1n;
					}
				}
				expect(await getEthDutchAuctionOpeningPrice(game_, version_, roundNum_), combinationDescription_).equal(ethDutchAuctionOpeningPrice_);
			}
			await finishGameRound(contracts_, game_);
		}, 3);
	});

	// Tests the V3+ late bid price premium: within a configurable duration before `mainPrizeTime`
	// (`getRoundLateBidDuration()`), both the ETH and the CST bid price get an exponentially growing
	// premium, reaching a total price of ~5x the base price at (and beyond) `mainPrizeTime` with the default parameters.
	it("adds an exponentially growing, capped premium to ETH and CST bid prices near mainPrizeTime", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			// #region Configure and activate the round.

			const bidder_ = contracts_.signers[1];

			// Slow the CST price decline down, so that the 200 CST opening price carried over from V1
			// declines to zero only after ~55 hours. That makes the CST bid price still nonzero within the late bid premium window,
			// which opens ~24 hours into the round, so the CST premium section below can sample nonzero prices.
			await waitForTransactionReceipt(game_.connect(contracts_.ownerSigner).setCstBidPriceDeclineMultiplier(10n ** 15n));

			await activateCurrentRound(game_, contracts_.ownerSigner);

			// #endregion
			// #region No bid in the round yet: no premium, even though the stale `mainPrizeTime` is in the past.

			{
				expect(await getLastBidderAddress(game_)).equal(hre.ethers.ZeroAddress);
				expect(await game_.getDurationUntilMainPrize()).lessThan(0n);
				const [ethDutchAuctionDuration_, elapsed_,] = await game_.getEthDutchAuctionDurations();
				const expectedPurePrice_ =
					ethDutchAuctionPrice(
						await getEthDutchAuctionOpeningPrice(game_, version_, roundNum_ - 1n),
						elapsed_,
						ethDutchAuctionDuration_,
						await game_.ethDutchAuctionEndingBidPriceDivisor()
					);
				expect(await game_.getNextEthBidPrice()).equal(expectedPurePrice_);
			}

			// #endregion
			// #region First bid; collect the parameters that drive the premium curve.

			await bidWithEthAt(game_, bidder_, (await getLatestBlockTimestamp()) + 1n);

			/** @type {bigint} */
			const mainPrizeTimeIncrementInMicroSeconds_ = await game_.mainPrizeTimeIncrementInMicroSeconds();
			/** @type {bigint} */
			const roundLateBidDurationDivisor_ = await game_.roundLateBidDurationDivisor();
			const roundLateBidDuration_ = mainPrizeTimeIncrementInMicroSeconds_ / roundLateBidDurationDivisor_;
			expect(await game_.getRoundLateBidDuration()).equal(roundLateBidDuration_);

			// The default 20-minute window grows with completed rounds.
			expect(roundLateBidDuration_).greaterThanOrEqual(20n * 60n);

			/** @type {bigint} */
			const baseMultiplier_ = await game_.roundLateBidPricePremiumAmountBaseMultiplier();
			/** @type {bigint} */
			const exponent_ = await game_.roundLateBidPricePremiumAmountExponent();
			/** @type {bigint} */
			const ethBidPriceBase_ = await game_.nextEthBidPrice();

			// #endregion
			// #region ETH premium curve: exact mirror, zero outside the window, monotonic and convex inside, ~4x cap.

			{
				/** @type {bigint} */
				const mainPrizeTime_ = await game_.mainPrizeTime();
				const ts_ = await getLatestBlockTimestamp();
				const adjustedPriceAt_ =
					(durationUntilMainPrize_) =>
					addRoundLateBidPricePremiumAmountIfNeeded(
						ethBidPriceBase_,
						durationUntilMainPrize_,
						roundLateBidDuration_,
						mainPrizeTimeIncrementInMicroSeconds_,
						baseMultiplier_,
						exponent_
					);

				// Exact-mirror sweep of the curve; `durationUntilMainPrize` decreases left to right.
				for (const durationUntilMainPrize_ of [
					roundLateBidDuration_ + SECONDS_PER_HOUR,
					roundLateBidDuration_ + 3n,
					roundLateBidDuration_ + 2n,
					roundLateBidDuration_ + 1n,
					roundLateBidDuration_,
					roundLateBidDuration_ - 1n,
					roundLateBidDuration_ - 2n,
					roundLateBidDuration_ - 3n,
					roundLateBidDuration_ / 2n,
					roundLateBidDuration_ / 3n,
					10n,
					3n,
					2n,
					1n,
					0n,
					-1n,
					-2n,
					-3n,
					( - SECONDS_PER_HOUR ),
					roundLateBidDuration_ * (-10n),
				]) {
					const currentTimeOffset_ = mainPrizeTime_ - durationUntilMainPrize_ - ts_;
					// console.info(`202609295 ${await game_._addRoundLateBidPricePremiumAmountIfNeeded(10n ** (4n * 9n), currentTimeOffset_)}`);
					expect(
						await game_.getNextEthBidPriceAdvanced(currentTimeOffset_),
						`ETH premium mismatch at durationUntilMainPrize == ${durationUntilMainPrize_}`
					).equal(adjustedPriceAt_(durationUntilMainPrize_));
				}
				// console.info();

				// No premium at or before the window opening.
				expect(adjustedPriceAt_(roundLateBidDuration_ + SECONDS_PER_HOUR)).equal(ethBidPriceBase_);
				expect(adjustedPriceAt_(roundLateBidDuration_)).equal(ethBidPriceBase_);

				// Uniform sweep across the window: on-chain values match the mirror, and the premium growth
				// is monotonically nondecreasing and convex (exponential acceleration).
				{
					const numUniformSamples_ = 8n;
					let prevIncrement_ = 0n;
					let prevPrice_ = ethBidPriceBase_;
					for (let sampleIndex_ = 1n; sampleIndex_ <= numUniformSamples_; ++ sampleIndex_) {
						const durationUntilMainPrize_ = roundLateBidDuration_ * (numUniformSamples_ - sampleIndex_) / numUniformSamples_;
						const currentTimeOffset_ = mainPrizeTime_ - durationUntilMainPrize_ - ts_;
						const onChainPrice_ = await game_.getNextEthBidPriceAdvanced(currentTimeOffset_);
						expect(onChainPrice_, `ETH premium mismatch at uniform sample ${sampleIndex_}`)
							.equal(adjustedPriceAt_(durationUntilMainPrize_));
						const increment_ = onChainPrice_ - prevPrice_;
						expect(increment_, `premium must not decrease at uniform sample ${sampleIndex_}`).greaterThanOrEqual(0n);
						expect(increment_, `premium growth must accelerate at uniform sample ${sampleIndex_}`).greaterThanOrEqual(prevIncrement_);
						prevIncrement_ = increment_;
						prevPrice_ = onChainPrice_;
					}
				}

				// The maximum premium AMOUNT is ~4x the price (Comment-202607119), so the adjusted price
				// is ~5x the price, and it stays constant after `mainPrizeTime`.
				const maxAdjustedPrice_ = adjustedPriceAt_(0n);
				expect(maxAdjustedPrice_ - ethBidPriceBase_).greaterThan(ethBidPriceBase_ * 4n * 99n / 100n);
				expect(maxAdjustedPrice_ - ethBidPriceBase_).lessThan(ethBidPriceBase_ * 4n * 101n / 100n);
				expect(adjustedPriceAt_(-1n)).equal(maxAdjustedPrice_);
				expect(adjustedPriceAt_(-SECONDS_PER_HOUR)).equal(maxAdjustedPrice_);
				expect(adjustedPriceAt_(roundLateBidDuration_ * (-10n))).equal(maxAdjustedPrice_);
			}

			// #endregion
			// #region A real ETH bid within the window must pay the premium-adjusted price.

			{
				/** @type {bigint} */
				const mainPrizeTime_ = await game_.mainPrizeTime();

				// Underpaying with the premium-free price must revert.
				{
					const bidTime_ = mainPrizeTime_ - roundLateBidDuration_ / 2n;
					await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_),]);
					await expect(game_.connect(bidder_).bidWithEth(-1n, "", 0n, {value: ethBidPriceBase_,}))
						.revertedWithCustomError(game_, "InsufficientReceivedBidAmount");
				}

				// Paying the premium-adjusted price one second later must succeed.
				{
					const bidTime_ = mainPrizeTime_ - roundLateBidDuration_ / 2n + 1n;
					const durationUntilMainPrize_ = mainPrizeTime_ - bidTime_;
					const adjustedPrice_ =
						addRoundLateBidPricePremiumAmountIfNeeded(
							ethBidPriceBase_,
							durationUntilMainPrize_,
							roundLateBidDuration_,
							mainPrizeTimeIncrementInMicroSeconds_,
							baseMultiplier_,
							exponent_
						);
					expect(adjustedPrice_).greaterThan(ethBidPriceBase_);
					await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_),]);
					const transactionReceipt_ =
						await waitForTransactionReceipt(game_.connect(bidder_).bidWithEth(-1n, "", 0n, {value: adjustedPrice_,}));
					let bidPlacedLog_;
					for (const log_ of transactionReceipt_.logs) {
						const parsedLog_ = game_.interface.parseLog(log_);
						if (parsedLog_?.name === "BidPlaced") {
							bidPlacedLog_ = parsedLog_;
							break;
						}
					}
					expect(bidPlacedLog_.args.paidEthPrice).equal(adjustedPrice_);

					// The next price grows from the base after the bid closes the premium window.
					const ethBidPriceIncreaseDivisor_ = await game_.ethBidPriceIncreaseDivisor();
					const newEthBidPriceBase_ = tryIncreaseValueExponentially(ethBidPriceBase_, ethBidPriceIncreaseDivisor_) + 1n;
					expect(await game_.nextEthBidPrice()).equal(newEthBidPriceBase_);
					expect((await game_.mainPrizeTime()) - (await getLatestBlockTimestamp())).greaterThan(roundLateBidDuration_);
					expect(await game_.getNextEthBidPrice()).equal(newEthBidPriceBase_);
				}
			}

			// #endregion
			// #region CST premium curve: exact mirror on top of the V3 linear CST price decline.

			{
				// No CST bid has been placed in this round, so the CST price declines from
				// `nextRoundFirstCstDutchAuctionOpeningPrice` (200 CST carried over from V1's initialization)
				// since the first bid of the round. With the slowed-down decline rate configured above,
				// that decline covers the whole premium window with nonzero prices.
				expect(await game_.lastCstBidderAddress()).equal(hre.ethers.ZeroAddress);
				const cstDutchAuctionOpeningTimeStamp_ = await game_.cstDutchAuctionOpeningTimeStamp();
				const cstDutchAuctionOpeningPrice_ = await game_.nextRoundFirstCstDutchAuctionOpeningPrice();
				const cstBidPriceDeclineMultiplier_ = await game_.cstBidPriceDeclineMultiplier();
				/** @type {bigint} */
				const mainPrizeTime_ = await game_.mainPrizeTime();
				const ts_ = await getLatestBlockTimestamp();
				expect(mainPrizeTime_ - roundLateBidDuration_).greaterThan(ts_);

				// The decline must overlap the whole premium window, and its derived duration getter must agree.
				{
					const cstDutchAuctionDerivedDuration_ =
						(cstDutchAuctionOpeningPrice_ + (cstBidPriceDeclineMultiplier_ - 1n)) / cstBidPriceDeclineMultiplier_;
					expect(cstDutchAuctionOpeningTimeStamp_ + cstDutchAuctionDerivedDuration_).greaterThan(mainPrizeTime_ + 60n);
					expect((await game_.getCstDutchAuctionDurations())[0]).equal(cstDutchAuctionDerivedDuration_);
				}

				for (const durationUntilMainPrize_ of [
					roundLateBidDuration_ + 60n,
					roundLateBidDuration_,
					roundLateBidDuration_ * 3n / 4n,
					roundLateBidDuration_ / 2n,
					roundLateBidDuration_ / 8n,
					0n,
					-60n,
				]) {
					const sampleTime_ = mainPrizeTime_ - durationUntilMainPrize_;

					// The V3 premium-free CST bid price declines linearly at `cstBidPriceDeclineMultiplier` per second.
					const cstBidPriceBase_ =
						cstDutchAuctionOpeningPrice_ - (sampleTime_ - cstDutchAuctionOpeningTimeStamp_) * cstBidPriceDeclineMultiplier_;
					expect(cstBidPriceBase_).greaterThan(0n);

					const adjustedCstPrice_ =
						addRoundLateBidPricePremiumAmountIfNeeded(
							cstBidPriceBase_,
							durationUntilMainPrize_,
							roundLateBidDuration_,
							mainPrizeTimeIncrementInMicroSeconds_,
							baseMultiplier_,
							exponent_
						);
					expect(
						await game_.getNextCstBidPriceAdvanced(sampleTime_ - ts_),
						`CST premium mismatch at durationUntilMainPrize == ${durationUntilMainPrize_}`
					).equal(adjustedCstPrice_);
					if (durationUntilMainPrize_ <= 0n) {
						// The maximum premium AMOUNT is ~4x the price (Comment-202607119).
						expect(adjustedCstPrice_ - cstBidPriceBase_).greaterThan(cstBidPriceBase_ * 4n * 99n / 100n);
					}
				}
			}

			// #endregion
			// #region

			await finishGameRound(contracts_, game_);

			// #endregion
		}, 3);
	});

	it("records premium-inclusive paid amounts without increasing price anchors or raffle weights", async function () {
		await testAcrossGameVersions(async (contracts_, game_, roundNum_, version_) => {
			const token_ = contracts_.cosmicSignatureToken;
			const [bidder1_, bidder2_] = contracts_.signers.slice(1, 3);

			// Keep the first CST Dutch auction open for twice this round's initial duration until main-prize.
			const cstBidPriceDeclineMultiplier_ =
				(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()) /
				(2n * (await game_.getInitialDurationUntilMainPrize()));
			expect(cstBidPriceDeclineMultiplier_).greaterThan(0n);
			await waitForTransactionReceipt(game_.connect(contracts_.ownerSigner).setCstBidPriceDeclineMultiplier(cstBidPriceDeclineMultiplier_));

			await activateCurrentRound(game_, contracts_.ownerSigner);
			await waitForTransactionReceipt(
				contracts_.randomWalkNft.connect(bidder2_).mint({ value: await contracts_.randomWalkNft.getMintPrice(), })
			);
			const randomWalkNftId_ = (await contracts_.randomWalkNft.totalSupply()) - 1n;
			const expectedStats_ = {
				numBids: 0n,
				numCstBids: 0n,
				totalSpentEthAmount: 0n,
				totalSpentCstAmount: 0n,
				maxEthBidPrice: 0n,
				maxCstBidPrice: 0n,
			};
			await assertRoundBidStats(game_, roundNum_, expectedStats_);
			const firstEthPrice_ = await game_.getNextEthBidPriceAdvanced(1n);
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 1n);
			expectedStats_.numBids = 1n;
			expectedStats_.totalSpentEthAmount = firstEthPrice_;
			expectedStats_.maxEthBidPrice = firstEthPrice_;
			await assertRoundBidStats(game_, roundNum_, expectedStats_);

			const gameAddress_ = await game_.getAddress();
			for (const donate_ of [
				() => game_.connect(bidder2_).donateEth({ value: 13n }),
				() => game_.connect(bidder2_).donateEthWithInfo("{}", { value: 19n }),
			]) {
				await waitForTransactionReceipt(donate_());
				await assertRoundBidStats(game_, roundNum_, expectedStats_);
			}

			// Model a forced ETH transfer's balance-only effect without calling a game entry point.
			const forcedBalance_ = (await hre.ethers.provider.getBalance(gameAddress_)) + 23n;
			await hre.ethers.provider.send("hardhat_setBalance", [gameAddress_, hre.ethers.toQuantity(forcedBalance_)]);
			expect(await hre.ethers.provider.getBalance(gameAddress_)).equal(forcedBalance_);
			await assertRoundBidStats(game_, roundNum_, expectedStats_);

			const mainPrizeTimeIncrement_ = await game_.mainPrizeTimeIncrementInMicroSeconds();
			const lateDuration_ = await game_.getRoundLateBidDuration();
			const increaseDivisor_ = await game_.ethBidPriceIncreaseDivisor();
			const ethDutchAuctionOpeningPrice_ = await getEthDutchAuctionOpeningPrice(game_, version_, roundNum_);
			let cumulativeWeight_ = (await game_.getBidInfoAt(roundNum_, 0n)).raffleCumulativeWeight;

			// Exercise deep-window ETH and receive bids, then an NFT-assisted bid past the deadline.
			for (const bidType_ of ["ETH", "receive", "NFT"]) {
				const bidder_ = (bidType_ === "NFT") ? bidder2_ : bidder1_;
				const ethBidPriceBase_ = await game_.nextEthBidPrice();
				const mainPrizeTime_ = await game_.mainPrizeTime();
				const bidTime_ = mainPrizeTime_ + ((bidType_ === "NFT") ? 123n : -lateDuration_ / 8n);
				const adjustedPrice_ = addRoundLateBidPricePremiumAmountIfNeeded(
					ethBidPriceBase_, mainPrizeTime_ - bidTime_, lateDuration_, mainPrizeTimeIncrement_
				);
				expect(adjustedPrice_).greaterThan(ethBidPriceBase_ * 2n);
				const quotedPrice_ = (bidType_ === "NFT") ? (adjustedPrice_ + 1n) / 2n : adjustedPrice_;

				// Equal EIP-1559 fee and priority caps make tx.gasprice equal to this value.
				const { maxFeePerGas: gasPrice_, } = await hre.ethers.provider.getFeeData();
				const swallowLimit_ = (await game_.ethBidRefundAmountInGasToSwallowMaxLimit()) * gasPrice_;
				expect(swallowLimit_).greaterThan(0n);

				// ETH refunds excess above the limit; receive() retains a one-wei excess; NFT pays exactly.
				const overpayment_ = (bidType_ === "ETH") ? swallowLimit_ + 1n : ((bidType_ === "receive") ? 1n : 0n);
				const paidPrice_ = quotedPrice_ + ((bidType_ === "receive") ? overpayment_ : 0n);
				const sentAmount_ = quotedPrice_ + overpayment_;
				// const spentBefore_ = (await game_.getBidderTotalSpentAmounts(roundNum_, bidder_.address))[0];
				const spentBefore_ = (await game_.biddersInfo(roundNum_, bidder_.address)).totalSpentEthAmount;
				const gameBalanceBefore_ = await hre.ethers.provider.getBalance(gameAddress_);
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_),]);
				const receipt_ = await waitForTransactionReceipt(
					(bidType_ === "receive") ?
					bidder_.sendTransaction({ to: gameAddress_, value: sentAmount_, maxFeePerGas: gasPrice_, maxPriorityFeePerGas: gasPrice_, }) :
					game_.connect(bidder_).bidWithEth((bidType_ === "NFT") ? randomWalkNftId_ : -1n, "", 0n, { value: sentAmount_, maxFeePerGas: gasPrice_, maxPriorityFeePerGas: gasPrice_, })
				);
				expect(receipt_.gasPrice).equal(gasPrice_);
				expect(findParsedEvent(receipt_, game_, "BidPlaced").args.paidEthPrice).equal(paidPrice_);
				// expect((await game_.getBidderTotalSpentAmounts(roundNum_, bidder_.address))[0] - spentBefore_).equal(paidPrice_);
				expect((await game_.biddersInfo(roundNum_, bidder_.address)).totalSpentEthAmount - spentBefore_).equal(paidPrice_);
				expect((await hre.ethers.provider.getBalance(gameAddress_)) - gameBalanceBefore_).equal(paidPrice_);
				++ expectedStats_.numBids;
				expectedStats_.totalSpentEthAmount += paidPrice_;
				if (paidPrice_ > expectedStats_.maxEthBidPrice) {
					expectedStats_.maxEthBidPrice = paidPrice_;
				}
				await assertRoundBidStats(game_, roundNum_, expectedStats_);
				const newEthBidPriceBase_ = tryIncreaseValueExponentially(ethBidPriceBase_, increaseDivisor_) + 1n;
				expect(await game_.nextEthBidPrice()).equal(newEthBidPriceBase_);
				expect(await game_.getNextEthBidPrice()).equal(newEthBidPriceBase_);
				expect(await getEthDutchAuctionOpeningPrice(game_, version_, roundNum_)).equal(ethDutchAuctionOpeningPrice_);
				cumulativeWeight_ += ethBidPriceBase_;
				// expect((await game_.getBidInfoAt(roundNum_, (await game_.getTotalNumBids(roundNum_)) - 1n)).raffleCumulativeWeight)
				// 	.equal(cumulativeWeight_);
				expect((await game_.getBidInfoAt(roundNum_, (await game_.roundStats(roundNum_)).numBids - 1n)).raffleCumulativeWeight)
					.equal(cumulativeWeight_);
			}

			// Only the first CST bid sets the next round's anchor; neither reset includes a premium.
			let nextRoundCstOpeningPrice_;
			for (let bidIndex_ = 0; bidIndex_ < 2; ++ bidIndex_) {
				const ethBidPriceBase_ = await game_.nextEthBidPrice();
				const mainPrizeTime_ = await game_.mainPrizeTime();
				const bidTime_ = mainPrizeTime_ - lateDuration_ / 4n;
				const openingPrice_ = (bidIndex_ === 0) ?
					await game_.nextRoundFirstCstDutchAuctionOpeningPrice() : await game_.cstDutchAuctionOpeningPrice();
				const cstBidPriceBase_ = openingPrice_ -
					(bidTime_ - await game_.cstDutchAuctionOpeningTimeStamp()) * (await game_.cstBidPriceDeclineMultiplier());
				expect(cstBidPriceBase_).greaterThan(0n);
				const adjustedPrice_ = addRoundLateBidPricePremiumAmountIfNeeded(
					cstBidPriceBase_, mainPrizeTime_ - bidTime_, lateDuration_, mainPrizeTimeIncrement_
				);
				expect(adjustedPrice_).greaterThan(cstBidPriceBase_);
				const bidder_ = (bidIndex_ === 0) ? bidder1_ : bidder2_;

				// Share naturally earned CST rewards to fund the second premium-bearing CST bid.
				if (bidIndex_ > 0) {
					await waitForTransactionReceipt(token_.connect(bidder1_).transfer(bidder2_.address, adjustedPrice_));
				}

				const balanceBefore_ = await token_.balanceOf(bidder_.address);
				// const spentBefore_ = (await game_.getBidderTotalSpentAmounts(roundNum_, bidder_.address))[1];
				const spentBefore_ = (await game_.biddersInfo(roundNum_, bidder_.address)).totalSpentCstAmount;
				await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_),]);
				const receipt_ = await waitForTransactionReceipt(game_.connect(bidder_).bidWithCst(adjustedPrice_, "", 0n));
				expect(findParsedEvent(receipt_, game_, "BidPlaced").args.paidCstPrice).equal(adjustedPrice_);
				expect(balanceBefore_ - await token_.balanceOf(bidder_.address)).equal(adjustedPrice_);
				// expect((await game_.getBidderTotalSpentAmounts(roundNum_, bidder_.address))[1] - spentBefore_).equal(adjustedPrice_);
				expect((await game_.biddersInfo(roundNum_, bidder_.address)).totalSpentCstAmount - spentBefore_).equal(adjustedPrice_);
				++ expectedStats_.numBids;
				++ expectedStats_.numCstBids;
				expectedStats_.totalSpentCstAmount += adjustedPrice_;
				if (adjustedPrice_ > expectedStats_.maxCstBidPrice) {
					expectedStats_.maxCstBidPrice = adjustedPrice_;
				}
				await assertRoundBidStats(game_, roundNum_, expectedStats_);
				const minLimit_ = maxBigInt(
					await game_.cstDutchAuctionOpeningPriceMinLimit(),
					(await game_.cstBidPriceDeclineMultiplier()) * CST_DUTCH_AUCTION_DURATION_MIN_LIMIT
				);
				const newOpeningPrice_ = maxBigInt(cstBidPriceBase_ * 2n, minLimit_);
				expect(await game_.cstDutchAuctionOpeningPrice()).equal(newOpeningPrice_);
				expect(await game_.getNextCstBidPrice()).equal(newOpeningPrice_);
				if (bidIndex_ === 0) {
					nextRoundCstOpeningPrice_ = newOpeningPrice_;
				}
				expect(await game_.nextRoundFirstCstDutchAuctionOpeningPrice()).equal(nextRoundCstOpeningPrice_);
				expect(await game_.nextEthBidPrice()).equal(ethBidPriceBase_);
				cumulativeWeight_ += ethBidPriceBase_;
				// expect((await game_.getBidInfoAt(roundNum_, (await game_.getTotalNumBids(roundNum_)) - 1n)).raffleCumulativeWeight)
				// 	.equal(cumulativeWeight_);
				expect((await game_.getBidInfoAt(roundNum_, (await game_.roundStats(roundNum_)).numBids - 1n)).raffleCumulativeWeight)
					.equal(cumulativeWeight_);
			}

			// After the premium window closes, the last ETH bid can cost less than an earlier bid.
			const lastEthPrice_ = await game_.getNextEthBidPriceAdvanced(1n);
			expect(lastEthPrice_).equal(await game_.nextEthBidPrice());
			expect(lastEthPrice_).lessThan(expectedStats_.maxEthBidPrice);
			await bidWithEthAt(game_, bidder1_, (await getLatestBlockTimestamp()) + 1n);
			++ expectedStats_.numBids;
			expectedStats_.totalSpentEthAmount += lastEthPrice_;
			await assertRoundBidStats(game_, roundNum_, expectedStats_);
			await finishGameRound(contracts_, game_);
			expect(await game_.getNextEthBidPrice()).equal(firstEthPrice_ * ETH_DUTCH_AUCTION_OPENING_PRICE_MULTIPLIER);
			await assertRoundBidStats(game_, roundNum_, expectedStats_);
			await assertRoundBidStats(game_, roundNum_ + 1n, {
				numBids: 0n,
				numCstBids: 0n,
				totalSpentEthAmount: 0n,
				totalSpentCstAmount: 0n,
				maxEthBidPrice: 0n,
				maxCstBidPrice: 0n,
			});
		}, 3);
	});

	it("rejects an opening CST bid in V3+ before and after round activation", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			const token_ = contracts_.cosmicSignatureToken;
			const bidder_ = contracts_.signers[2];

			// Keep the round inactive while advancing past the derived end of the CST Dutch auction.
			// At that point the zero CST price cannot mask the attempted reward mint to `address(0)`.
			let latestTimeStamp_ = await getLatestBlockTimestamp();
			const cstDutchAuctionEndTime_ =
				(await game_.cstDutchAuctionOpeningTimeStamp()) + (await game_.getCstDutchAuctionDurations())[0];
			let bidTime_ = (cstDutchAuctionEndTime_ > latestTimeStamp_) ? cstDutchAuctionEndTime_ : latestTimeStamp_ + 1n;
			await waitForTransactionReceipt(game_.connect(contracts_.ownerSigner).setRoundActivationTime(bidTime_ + 1_000n));
			latestTimeStamp_ = await getLatestBlockTimestamp();
			if (bidTime_ <= latestTimeStamp_) {
				bidTime_ = latestTimeStamp_ + 1n;
			}

			const currentTimeOffset_ = bidTime_ - latestTimeStamp_;
			expect(await game_.getNextCstBidPriceAdvanced(currentTimeOffset_)).equal(0n);
			expect(await game_.getBidCstRewardAmountAdvanced(currentTimeOffset_)).greaterThan(0n);
			expect(await game_.getDurationUntilRoundActivation()).greaterThan(0n);
			const totalSupplyBefore_ = await token_.totalSupply();

			// Comment-202501044. The Token rejects the mint even before the Game checks round activation.
			const expectOpeningCstBidToRevert_ = async () => {
				await expect(game_.connect(bidder_).bidWithCst(hre.ethers.MaxUint256, "", 0n))
					.revertedWithCustomError(token_, "ERC20InvalidReceiver")
					.withArgs(hre.ethers.ZeroAddress);

				expect(await getLastBidderAddress(game_)).equal(hre.ethers.ZeroAddress);
				// expect(await game_.getTotalNumBids(await game_.roundNum())).equal(0n);
				expect((await game_.roundStats(await game_.roundNum())).numBids).equal(0n);
				expect(await token_.totalSupply()).equal(totalSupplyBefore_);
			};

			await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(bidTime_),]);
			await expectOpeningCstBidToRevert_();
			await mineAtOrAfter(await game_.roundActivationTime());
			expect(await game_.getDurationUntilRoundActivation()).lessThanOrEqual(0n);
			await expectOpeningCstBidToRevert_();
			await bidAndClaimMainPrize(contracts_, game_);
		}, 3);
	});

	it("a reentrancy attempt via the ETH bid overpayment refund reverts the attacker's own bid only", async function () {
		await testAcrossGameVersions(async (contracts_, game_) => {
			const { hostileBidder_ } = await configureRewardAndDeployHostileBidder(contracts_, game_);
			const deployerOfHostileContract_ = contracts_.signers[10];
			const eoaBidder1_ = contracts_.signers[1];

			await bidWithEthAt(game_, eoaBidder1_, (await getLatestBlockTimestamp()) + 10n);

			// Mode 4 makes the contract reenter `bidWithEth` when it receives ETH.
			// A significantly overpaying bid triggers the refund, the refund triggers the reentry attempt,
			// the reentrancy guard reverts it, and that reverts the refund and the entire hostile bid.
			await waitForTransactionReceipt(hostileBidder_.setHostilityModeCode(4n));
			const ethBidPrice_ = await game_.getNextEthBidPriceAdvanced(2n);
			const roundNum_ = await game_.roundNum();
			const statsBefore_ = await game_.roundStats(roundNum_);
			await expect(
				hostileBidder_.connect(deployerOfHostileContract_).doBidWithEth(-1n, "reentry attempt", 0n, {value: ethBidPrice_ + 10n ** 18n,})
			).revertedWithCustomError(game_, "ReentrancyGuardReentrantCall");

			// The game is unaffected: the EOA is still the last bidder, and bidding continues normally.
			expect(await getLastBidderAddress(game_)).equal(eoaBidder1_.address);
			expect(await game_.roundStats(roundNum_)).deep.equal(statsBefore_);
			await bidWithEthAt(game_, eoaBidder1_, (await getLatestBlockTimestamp()) + 30n);
			await finishGameRound(contracts_, game_);
		}, 3);
	});
});
