"use strict";

const { randomInt } = require("node:crypto");
const { expect } = require("chai");
const { describe, it } = require("mocha");
const hre = require("hardhat");
const {
	COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX,
	COSMIC_SIGNATURE_GAME_V3_SNAPSHOT_INDEX,
	CURRENT_CODEBASE_SNAPSHOT_INDEX,
	withCodebaseSnapshotArtifacts,
} = require("../../src/CodebaseSnapshotTestingHelpers.js");
const {
	MICROSECONDS_PER_SECOND,
	ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER,
	DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER,
	INITIAL_CST_BID_PRICE_DECLINE_MULTIPLIER,
	ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_RESOLUTION_EXPONENT,
	DEFAULT_BID_CST_REWARD_AMOUNT_RADICAND_MULTIPLIER,
} = require("../../src/CosmicSignatureConstants.js");
const { waitForTransactionReceipt } = require("../../src/Helpers.js");
const { loadFixtureDeployContractsForTesting } = require("../../src/ContractTestingHelpers.js");
const { completeRoundZero, upgradeGameToV2, activateCurrentRound, assertDefaultGameV2Initialization, expectUnknownSelector, getLatestBlockTimestamp } = require("../src/GameV2UpgradeTestHelpers.js");
const { upgradeGameToV3, assertDefaultGameV3Initialization } = require("../src/GameV3UpgradeTestHelpers.js");
const { upgradeGameToV4 } = require("../src/GameV4UpgradeTestHelpers.js");
const { finishGameRound } = require("../src/GameRoundTestHelpers.js");
const { getPriceAndBidWithEthAt, getPriceAndBidWithCstAt } = require("../src/BidCstRewardTestHelpers.js");

const gameAddressSettingNames = [
	"token", "randomWalkNft", "nft", "prizesWallet", "stakingWalletRandomWalkNft",
	"stakingWalletCosmicSignatureNft", "marketingWallet", "charityAddress",
];

async function readGameAddressSettings(game_) {
	const addresses_ = {};
	for (const name_ of gameAddressSettingNames) {
		addresses_[name_] = await game_[name_]();
	}
	return addresses_;
}

async function randomizeGameSettings(game_, signers_, version_) {
	const randomBigInt_ = (min_, maxExclusive_) => BigInt(randomInt(min_, maxExclusive_));
	const randomCstAmount_ = () => randomBigInt_(2, 4001) * 10n ** 18n;
	const settings_ = {
		// Leave about an hour for the remaining setters and the upgrade.
		roundActivationTime: (await getLatestBlockTimestamp()) + randomBigInt_(1800, 5401),

		delayDurationBeforeRoundActivation: randomBigInt_(600, 3601),
		ethDutchAuctionDurationDivisor: randomBigInt_(10_000, 60_001),
		ethDutchAuctionEndingBidPriceDivisor: randomBigInt_(3, 401),
		ethBidPriceIncreaseDivisor: randomBigInt_(10, 201),
		ethBidRefundAmountInGasToSwallowMaxLimit: randomBigInt_(1000, 10_001),
		cstDutchAuctionBeginningBidPriceMinLimit: randomCstAmount_(),
		bidMessageLengthMaxLimit: randomBigInt_(64, 513),
		cstPrizeAmount: randomCstAmount_(),

		// The five shares total less than 100% and each differs from its V3 initialization value.
		chronoWarriorEthPrizeAmountPercentage: randomBigInt_(1, 15),
		raffleTotalEthPrizeAmountForBiddersPercentage: randomBigInt_(6, 20),
		cosmicSignatureNftStakingTotalEthRewardAmountPercentage: randomBigInt_(6, 20),
		mainEthPrizeAmountPercentage: randomBigInt_(1, 20),
		charityEthDonationAmountPercentage: randomBigInt_(6, 20),

		numRaffleEthPrizesForBidders: randomBigInt_(1, 17),
		numRaffleCosmicSignatureNftsForBidders: randomBigInt_(1, 17),
		numRaffleCosmicSignatureNftsForRandomWalkNftStakers: randomBigInt_(1, 17),
		initialDurationUntilMainPrizeDivisor: randomBigInt_(20_000, 80_001),
		mainPrizeTimeIncrementInMicroSeconds: randomBigInt_(1800, 7201) * MICROSECONDS_PER_SECOND,
		mainPrizeTimeIncrementIncreaseDivisor: randomBigInt_(10, 201),
		timeoutDurationToClaimMainPrize: randomBigInt_(3600, 86_401),
		marketingWalletCstContributionAmount: randomCstAmount_(),
	};

	if (version_ === 1) {
		settings_.cstDutchAuctionDurationDivisor = randomBigInt_(50_000, 100_001);
		settings_.bidCstRewardAmount = randomCstAmount_();
	} else if (version_ === 2) {
		settings_.cstDutchAuctionDuration = randomBigInt_(21_600, 64_801);
		settings_.cstDutchAuctionDurationChangeDivisor = randomBigInt_(100, 501);
		settings_.bidCstRewardAmountMultiplier = DEFAULT_BID_CST_REWARD_AMOUNT_RADICAND_MULTIPLIER * randomBigInt_(101, 201) / 100n;
	} else {
		settings_.bidCstRewardAmountMultiplier = DEFAULT_BID_CST_REWARD_AMOUNT_MULTIPLIER * randomBigInt_(101, 201) / 100n;
		settings_.cstBidPriceDeclineMultiplier = INITIAL_CST_BID_PRICE_DECLINE_MULTIPLIER * randomBigInt_(101, 201) / 100n;
		settings_.cstBidPriceDeclineMultiplierChangeDivisor = randomBigInt_(10, 201);
		settings_.roundLateBidDurationDivisor = randomBigInt_(2_000_000, 4_000_001);
		settings_.roundLateBidPricePremiumAmountBaseMultiplier = (settings_.roundLateBidDurationDivisor << ROUND_LATE_BID_PRICE_PREMIUM_AMOUNT_RESOLUTION_EXPONENT) * randomBigInt_(110, 131) / 100n;
		settings_.roundLateBidPricePremiumAmountExponent = randomBigInt_(2, 8);
		settings_.mainPrizeNumCosmicSignatureNfts = randomBigInt_(1, 17);
	}

	for (const name_ of gameAddressSettingNames) {
		settings_[name_] = signers_[randomInt(signers_.length)].address;
	}
	await setGameSettings(game_, settings_);
	return settings_;
}

async function setGameSettings(game_, settings_) {
	const setterNames_ = { token: "setCosmicSignatureToken", nft: "setCosmicSignatureNft" };
	for (const [name_, value_] of Object.entries(settings_)) {
		const setter_ = setterNames_[name_] ?? `set${name_[0].toUpperCase()}${name_.slice(1)}`;
		await waitForTransactionReceipt(game_[setter_](value_));
	}
}

async function snapshotBeforeUpgrade(game_, settings_, extraGetters_ = []) {
	const state_ = {};
	for (const getter_ of [
		...Object.keys(settings_), ...extraGetters_, "owner", "roundNum", "lastBidderAddress", "lastCstBidderAddress",
		"ethDutchAuctionBeginningBidPrice", "nextEthBidPrice", "cstDutchAuctionBeginningTimeStamp",
		"cstDutchAuctionBeginningBidPrice", "nextRoundFirstCstDutchAuctionBeginningBidPrice", "mainPrizeTime",
		"enduranceChampionAddress", "chronoWarriorAddress",
	]) {
		state_[getter_] = await game_[getter_]();
		if (Object.hasOwn(settings_, getter_)) {
			expect(state_[getter_], getter_).equal(settings_[getter_]);
		}
	}
	return state_;
}

async function assertStateAfterUpgrade(game_, before_, resetGetters_ = [], renamedGetters_ = {}) {
	for (const [getter_, oldValue_] of Object.entries(before_)) {
		const newGetter_ = renamedGetters_[getter_] ?? getter_;
		const actual_ = await game_[newGetter_]();
		if (resetGetters_.includes(getter_) || Object.hasOwn(renamedGetters_, getter_)) {
			expect(actual_, `${newGetter_} should be reinitialized`).not.equal(oldValue_);
		} else {
			expect(actual_, `${getter_} should survive the upgrade`).equal(oldValue_);
		}
	}
}

async function validateUpgrade(proxy_, contractName_, snapshotIndex_) {
	await withCodebaseSnapshotArtifacts(snapshotIndex_, async () => {
		const factory_ = await hre.ethers.getContractFactory(contractName_);
		await hre.upgrades.validateUpgrade(proxy_, factory_, { kind: "uups" });
	});
}

async function assertRoundZeroHistory(game_, version_, bidderAddress_, bidderInfo_) {
	if (version_ < 3) {
		expect(await game_.roundStats(0n)).equal(1n);
		expect(await game_.getBidderAddressAt(0n, 0n)).equal(bidderAddress_);
	} else {
		expect(await game_.roundStats(0n)).deep.equal([1n, ...Array(8).fill(0n)]);
		expect(await game_.getBidInfoAt(0n, 0n)).deep.equal([bidderAddress_, 0n]);
	}
	expect(await game_.biddersInfo(0n, bidderAddress_)).deep.equal(bidderInfo_);
}

async function playAndRecordV3Round(contracts_, game_, roundZeroBidder_) {
	const roundNum_ = await game_.roundNum();
	const ethBidder_ = contracts_.signers[2];
	await activateCurrentRound(game_, contracts_.ownerSigner);
	const { ethBidPrice_ } = await getPriceAndBidWithEthAt(game_, ethBidder_, (await getLatestBlockTimestamp()) + 1n);

	// The sole bidder in round zero earned enough CST to pay the next round's opening CST price.
	const { cstBidPrice_ } = await getPriceAndBidWithCstAt(game_, roundZeroBidder_, (await getLatestBlockTimestamp()) + 1n);
	await finishGameRound(contracts_, game_);

	const history_ = await readV3RoundHistory(game_, roundNum_);
	expect(ethBidPrice_).greaterThan(0n);
	expect(cstBidPrice_).greaterThan(0n);
	expect(history_.stats.numBids).equal(2n);
	expect(history_.stats.numCstBids).equal(1n);
	expect(history_.stats.totalSpentEthAmount).equal(ethBidPrice_);
	expect(history_.stats.totalSpentCstAmount).equal(cstBidPrice_);
	expect(history_.stats.maxEthBidPrice).equal(ethBidPrice_);
	expect(history_.stats.maxCstBidPrice).equal(cstBidPrice_);
	expect(history_.stats.enduranceChampionDuration).greaterThan(0n);
	expect(history_.stats.chronoWarriorDuration).greaterThan(0n);
	expect(history_.bids[0].bidderAddress).equal(ethBidder_.address);
	expect(history_.bids[1].bidderAddress).equal(roundZeroBidder_.address);
	expect(history_.bids[0].raffleCumulativeWeight).greaterThan(0n);
	expect(history_.bids[1].raffleCumulativeWeight).greaterThan(history_.bids[0].raffleCumulativeWeight);
	expect(history_.bidders[0].totalSpentEthAmount).equal(ethBidPrice_);
	expect(history_.bidders[1].totalSpentCstAmount).equal(cstBidPrice_);
	return { roundNum: roundNum_, history: history_ };
}

async function readV3RoundHistory(game_, roundNum_) {
	const stats_ = await game_.roundStats(roundNum_);
	const bids_ = await Promise.all([game_.getBidInfoAt(roundNum_, 0n), game_.getBidInfoAt(roundNum_, 1n)]);
	const bidders_ = await Promise.all(bids_.map((bid_) => game_.biddersInfo(roundNum_, bid_.bidderAddress)));
	return { stats: stats_, bids: bids_, bidders: bidders_ };
}

describe("CosmicSignatureGame-All-Versions-StorageLayout", function () {
	it("preserves settings and bid history across the V1 -> V2 -> V3 -> V4 upgrades", async function () {
		const contracts_ = { ...await loadFixtureDeployContractsForTesting(2n) };
		const { bidder_: roundZeroBidder_ } = await completeRoundZero(contracts_);
		const gameV1_ = contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner);
		const originalAddresses_ = await readGameAddressSettings(gameV1_);

		// V1 -> V2
		const roundZeroBidderInfo_ = await gameV1_.biddersInfo(0n, roundZeroBidder_.address);
		expect(roundZeroBidderInfo_.totalSpentEthAmount).greaterThan(0n);
		expect(roundZeroBidderInfo_.totalSpentCstAmount).equal(0n);
		expect(roundZeroBidderInfo_.lastBidTimeStamp).greaterThan(0n);
		expect(await gameV1_.roundStats(0n)).equal(1n);
		expect(await gameV1_.getBidderAddressAt(0n, 0n)).equal(roundZeroBidder_.address);
		const v1Settings_ = await randomizeGameSettings(gameV1_, contracts_.signers, 1);
		const beforeV2_ = await snapshotBeforeUpgrade(gameV1_, v1Settings_);
		await validateUpgrade(gameV1_, "CosmicSignatureGameV2", COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX);
		await upgradeGameToV2(contracts_);
		const gameV2_ = contracts_.cosmicSignatureGameV2Proxy;
		await assertStateAfterUpgrade(gameV2_, beforeV2_, ["timeoutDurationToClaimMainPrize"], {
			cstDutchAuctionDurationDivisor: "cstDutchAuctionDuration",
			bidCstRewardAmount: "bidCstRewardAmountMultiplier",
		});
		await assertDefaultGameV2Initialization(gameV2_);
		await assertRoundZeroHistory(gameV2_, 2, roundZeroBidder_.address, roundZeroBidderInfo_);
		for (const getter_ of ["cstDutchAuctionDurationDivisor", "bidCstRewardAmount", "cstRewardAmountForBidding"]) {
			await expectUnknownSelector(gameV2_, hre.ethers.id(`${getter_}()`).slice(0, 10));
		}

		// V2 -> V3
		const v2Settings_ = await randomizeGameSettings(gameV2_, contracts_.signers, 2);
		const beforeV3_ = await snapshotBeforeUpgrade(gameV2_, v2Settings_);
		for (const getter_ of [
			"cstBidPriceDeclineMultiplier", "cstBidPriceDeclineMultiplierChangeDivisor", "roundLateBidDurationDivisor",
			"roundLateBidPricePremiumAmountBaseMultiplier", "roundLateBidPricePremiumAmountExponent", "mainPrizeNumCosmicSignatureNfts",
		]) {
			await expectUnknownSelector(gameV2_, hre.ethers.id(`${getter_}()`).slice(0, 10));
		}
		await validateUpgrade(gameV2_, "CosmicSignatureGameV3", COSMIC_SIGNATURE_GAME_V3_SNAPSHOT_INDEX);
		await upgradeGameToV3(contracts_);
		const gameV3_ = contracts_.cosmicSignatureGameV3Proxy;
		await assertStateAfterUpgrade(gameV3_, beforeV3_, [
			"cstDutchAuctionBeginningBidPriceMinLimit", "bidCstRewardAmountMultiplier", "chronoWarriorEthPrizeAmountPercentage",
			"raffleTotalEthPrizeAmountForBiddersPercentage", "cosmicSignatureNftStakingTotalEthRewardAmountPercentage",
			"mainEthPrizeAmountPercentage", "charityEthDonationAmountPercentage",
		]);
		await assertDefaultGameV3Initialization(gameV3_);
		await assertRoundZeroHistory(gameV3_, 3, roundZeroBidder_.address, roundZeroBidderInfo_);

		// Comment-202610021 applies: ignore the indeterminate return value.
		await gameV3_.getBidCstRewardAmount();

		expect(await gameV3_.getNextEthBidPrice()).greaterThan(0n);

		// V3 -> V4. Restore the real contracts for bidding and prize distribution.
		await setGameSettings(gameV3_, originalAddresses_);
		const v3Round_ = await playAndRecordV3Round(contracts_, gameV3_, roundZeroBidder_);
		const v3Settings_ = await randomizeGameSettings(gameV3_, contracts_.signers, 3);
		const { lastBidderAddress, ethDutchAuctionBeginningBidPrice, cstDutchAuctionDuration, cstDutchAuctionDurationChangeDivisor, prizesWallet, ...carriedV3State_ } =
			await snapshotBeforeUpgrade(gameV3_, v3Settings_, ["cstDutchAuctionDuration", "cstDutchAuctionDurationChangeDivisor"]);
		expect(ethDutchAuctionBeginningBidPrice).equal(v3Round_.history.bids[0].raffleCumulativeWeight * ETH_DUTCH_AUCTION_BEGINNING_BID_PRICE_MULTIPLIER);
		const retiredStartTimeStampWord_ = await hre.ethers.provider.getStorage(gameV3_.target, 262);
		await expectUnknownSelector(gameV3_, hre.ethers.id("getLastBidderAddress()").slice(0, 10));
		await expectUnknownSelector(gameV3_, hre.ethers.id("chronoStartTimeStamp()").slice(0, 10));
		await validateUpgrade(gameV3_, "CosmicSignatureGameV4", CURRENT_CODEBASE_SNAPSHOT_INDEX);
		await upgradeGameToV4(contracts_);
		const gameV4_ = contracts_.cosmicSignatureGameV4Proxy;
		await assertStateAfterUpgrade(gameV4_, carriedV3State_);
		expect(await gameV4_.getLastBidderAddress()).equal(lastBidderAddress);
		await assertRoundZeroHistory(gameV4_, 4, roundZeroBidder_.address, roundZeroBidderInfo_);
		expect(await readV3RoundHistory(gameV4_, v3Round_.roundNum)).deep.equal(v3Round_.history);
		expect(await gameV4_.getNextEthBidPrice()).equal(ethDutchAuctionBeginningBidPrice);

		// The game carries the wallet address through the upgrade. A later transaction registers the new wallet.
		const upgradeReceipt_ = await gameV4_.deployTransaction.wait();
		expect(await gameV4_.prizesWallet({ blockTag: upgradeReceipt_.blockNumber })).equal(prizesWallet);
		expect(contracts_.prizesWalletAddress).not.equal(prizesWallet);
		expect(await gameV4_.prizesWallet()).equal(contracts_.prizesWalletAddress);

		// The V3 ABI can still encode these calls. V4 removes the selectors.
		for (const [name_, args_] of [
			["lastBidderAddress", []],
			["enduranceChampionStartTimeStamp", []], ["prevEnduranceChampionDuration", []],
			["ethDutchAuctionBeginningBidPrice", []],
			["cstDutchAuctionDuration", []], ["setCstDutchAuctionDuration", [1n]],
			["cstDutchAuctionDurationChangeDivisor", []], ["setCstDutchAuctionDurationChangeDivisor", [1n]],
		]) {
			expect(gameV4_.interface.getFunction(name_)).equal(null);
			await expect(gameV3_[name_].staticCall(...args_)).revertedWithoutReason();
		}
		expect(gameV4_.interface.getFunction("_retiredEnduranceChampionStartTimeStamp")).equal(null);
		expect(BigInt(await hre.ethers.provider.getStorage(gameV4_.target, 271))).equal(ethDutchAuctionBeginningBidPrice);
		expect(BigInt(await hre.ethers.provider.getStorage(gameV4_.target, 277))).equal(cstDutchAuctionDuration);
		expect(BigInt(await hre.ethers.provider.getStorage(gameV4_.target, 307))).equal(cstDutchAuctionDurationChangeDivisor);

		// V4 derives the last bidder from the bid history and reuses the previous duration slot for the Chrono-Warrior start.
		await setGameSettings(gameV4_, { ...originalAddresses_, prizesWallet: contracts_.prizesWalletAddress });
		await activateCurrentRound(gameV4_, contracts_.ownerSigner);
		const firstBidTimeStamp_ = (await getLatestBlockTimestamp()) + 1n;
		await getPriceAndBidWithEthAt(gameV4_, contracts_.signers[1], firstBidTimeStamp_);
		expect(await gameV4_.getLastBidderAddress()).equal(contracts_.signers[1].address);
		await getPriceAndBidWithEthAt(gameV4_, contracts_.signers[2], firstBidTimeStamp_ + 1n);
		expect(await gameV4_.getLastBidderAddress()).equal(contracts_.signers[2].address);
		expect(await gameV4_.enduranceChampionAddress()).equal(contracts_.signers[1].address);
		expect(await gameV4_.chronoStartTimeStamp()).equal(firstBidTimeStamp_);
		expect(BigInt(await hre.ethers.provider.getStorage(gameV4_.target, 257))).equal(BigInt(lastBidderAddress));
		expect(await hre.ethers.provider.getStorage(gameV4_.target, 262)).equal(retiredStartTimeStampWord_);
		expect(BigInt(await hre.ethers.provider.getStorage(gameV4_.target, 264))).equal(firstBidTimeStamp_);
	});
});
