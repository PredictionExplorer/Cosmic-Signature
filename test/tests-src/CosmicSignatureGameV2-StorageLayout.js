"use strict";

const { randomInt } = require("node:crypto");
const { expect } = require("chai");
const { describe, it } = require("mocha");
const hre = require("hardhat");
const { MICROSECONDS_PER_SECOND, INITIAL_CST_DUTCH_AUCTION_DURATION, DEFAULT_BID_CST_REWARD_AMOUNT_RADICAND_MULTIPLIER, DEFAULT_TIMEOUT_DURATION_TO_CLAIM_MAIN_PRIZE_V2, SECONDS_PER_DAY } = require("../../src/CosmicSignatureConstants.js");
const { waitForTransactionReceipt } = require("../../src/Helpers.js");
const { COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX, withCodebaseSnapshotArtifacts } = require("../../src/CodebaseSnapshotTestHelpers.js");
const { loadFixtureDeployContractsForTesting } = require("../../src/ContractTestingHelpers.js");
const { completeRoundZero, upgradeGameToV2, assertDefaultGameV2Initialization, expectUnknownSelector, getLatestBlockTimestamp } = require("../src/GameV2UpgradeTestHelpers.js");

async function randomizeV1Settings(game_, signers_) {
	const randomSignerAddress_ = () => signers_[randomInt(signers_.length)].address;
	const randomCstAmount_ = () => BigInt(randomInt(1, 4001)) * 10n ** 18n;

	// Five ETH shares of 1-19% each leave at least 5% in the game.
	const randomEthPercentage_ = () => randomInt(1, 20);

	const settings_ = {
		// Keep the round inactive through the remaining setters and the upgrade.
		setRoundActivationTime: (await getLatestBlockTimestamp()) + BigInt(randomInt(1, 31)) * SECONDS_PER_DAY,

		setDelayDurationBeforeRoundActivation: randomInt(600, 3601),
		setEthDutchAuctionDurationDivisor: randomInt(10_000, 60_001),
		setEthDutchAuctionEndingBidPriceDivisor: randomInt(3, 401),
		setEthBidPriceIncreaseDivisor: randomInt(10, 201),
		setEthBidRefundAmountInGasToSwallowMaxLimit: randomInt(1000, 10_001),
		setCstDutchAuctionDurationDivisor: randomInt(50_000, 100_001),
		setCstDutchAuctionBeginningBidPriceMinLimit: randomCstAmount_(),
		setBidMessageLengthMaxLimit: randomInt(64, 513),
		setBidCstRewardAmount: randomCstAmount_(),
		setCstPrizeAmount: randomCstAmount_(),
		setChronoWarriorEthPrizeAmountPercentage: randomEthPercentage_(),
		setRaffleTotalEthPrizeAmountForBiddersPercentage: randomEthPercentage_(),
		setNumRaffleEthPrizesForBidders: randomInt(1, 17),
		setNumRaffleCosmicSignatureNftsForBidders: randomInt(1, 17),
		setNumRaffleCosmicSignatureNftsForRandomWalkNftStakers: randomInt(1, 17),
		setCosmicSignatureNftStakingTotalEthRewardAmountPercentage: randomEthPercentage_(),
		setInitialDurationUntilMainPrizeDivisor: randomInt(20_000, 80_001),
		setMainPrizeTimeIncrementInMicroSeconds: BigInt(randomInt(1800, 7201)) * MICROSECONDS_PER_SECOND,
		setMainPrizeTimeIncrementIncreaseDivisor: randomInt(10, 201),
		setTimeoutDurationToClaimMainPrize: randomInt(3600, 86_401),
		setMainEthPrizeAmountPercentage: randomEthPercentage_(),
		setCosmicSignatureToken: randomSignerAddress_(),
		setRandomWalkNft: randomSignerAddress_(),
		setCosmicSignatureNft: randomSignerAddress_(),
		setPrizesWallet: randomSignerAddress_(),
		setStakingWalletRandomWalkNft: randomSignerAddress_(),
		setStakingWalletCosmicSignatureNft: randomSignerAddress_(),
		setMarketingWallet: randomSignerAddress_(),
		setMarketingWalletCstContributionAmount: randomCstAmount_(),
		setCharityAddress: randomSignerAddress_(),
		setCharityEthDonationAmountPercentage: randomEthPercentage_(),
	};
	for (const [setterName_, value_] of Object.entries(settings_)) {
		await waitForTransactionReceipt(game_[setterName_](value_));
	}
}

async function snapshotCarriedState(game_) {
	return {
		owner: await game_.owner(),
		roundNum: await game_.roundNum(),
		delayDurationBeforeRoundActivation: await game_.delayDurationBeforeRoundActivation(),
		roundActivationTime: await game_.roundActivationTime(),
		ethDutchAuctionDurationDivisor: await game_.ethDutchAuctionDurationDivisor(),
		ethDutchAuctionBeginningBidPrice: await game_.ethDutchAuctionBeginningBidPrice(),
		ethDutchAuctionEndingBidPriceDivisor: await game_.ethDutchAuctionEndingBidPriceDivisor(),
		nextEthBidPrice: await game_.nextEthBidPrice(),
		ethBidPriceIncreaseDivisor: await game_.ethBidPriceIncreaseDivisor(),
		ethBidRefundAmountInGasToSwallowMaxLimit: await game_.ethBidRefundAmountInGasToSwallowMaxLimit(),
		cstDutchAuctionBeginningTimeStamp: await game_.cstDutchAuctionBeginningTimeStamp(),
		cstDutchAuctionBeginningBidPrice: await game_.cstDutchAuctionBeginningBidPrice(),
		nextRoundFirstCstDutchAuctionBeginningBidPrice: await game_.nextRoundFirstCstDutchAuctionBeginningBidPrice(),
		cstDutchAuctionBeginningBidPriceMinLimit: await game_.cstDutchAuctionBeginningBidPriceMinLimit(),
		bidMessageLengthMaxLimit: await game_.bidMessageLengthMaxLimit(),
		cstPrizeAmount: await game_.cstPrizeAmount(),
		chronoWarriorEthPrizeAmountPercentage: await game_.chronoWarriorEthPrizeAmountPercentage(),
		raffleTotalEthPrizeAmountForBiddersPercentage: await game_.raffleTotalEthPrizeAmountForBiddersPercentage(),
		numRaffleEthPrizesForBidders: await game_.numRaffleEthPrizesForBidders(),
		numRaffleCosmicSignatureNftsForBidders: await game_.numRaffleCosmicSignatureNftsForBidders(),
		numRaffleCosmicSignatureNftsForRandomWalkNftStakers: await game_.numRaffleCosmicSignatureNftsForRandomWalkNftStakers(),
		cosmicSignatureNftStakingTotalEthRewardAmountPercentage: await game_.cosmicSignatureNftStakingTotalEthRewardAmountPercentage(),
		initialDurationUntilMainPrizeDivisor: await game_.initialDurationUntilMainPrizeDivisor(),
		mainPrizeTimeIncrementInMicroSeconds: await game_.mainPrizeTimeIncrementInMicroSeconds(),
		mainPrizeTimeIncrementIncreaseDivisor: await game_.mainPrizeTimeIncrementIncreaseDivisor(),
		mainEthPrizeAmountPercentage: await game_.mainEthPrizeAmountPercentage(),
		token: await game_.token(),
		randomWalkNft: await game_.randomWalkNft(),
		nft: await game_.nft(),
		prizesWallet: await game_.prizesWallet(),
		stakingWalletRandomWalkNft: await game_.stakingWalletRandomWalkNft(),
		stakingWalletCosmicSignatureNft: await game_.stakingWalletCosmicSignatureNft(),
		marketingWallet: await game_.marketingWallet(),
		marketingWalletCstContributionAmount: await game_.marketingWalletCstContributionAmount(),
		charityAddress: await game_.charityAddress(),
		charityEthDonationAmountPercentage: await game_.charityEthDonationAmountPercentage(),
		lastBidderAddress: await game_.lastBidderAddress(),
		lastCstBidderAddress: await game_.lastCstBidderAddress(),
		enduranceChampionAddress: await game_.enduranceChampionAddress(),
		chronoWarriorAddress: await game_.chronoWarriorAddress(),
	};
}

async function assertCarriedStateUnchanged(game_, snapshot_) {
	for (const [name_, value_] of Object.entries(snapshot_)) {
		expect(await game_[name_](), `${name_} should survive V2 upgrade unchanged`).equal(value_);
	}
}

describe("CosmicSignatureGameV2-StorageLayout", function () {
	it("preserves carried state, repurposes only documented slots, and removes old selectors", async function () {
		const contracts_ = { ...await loadFixtureDeployContractsForTesting(2n) };
		await completeRoundZero(contracts_);

		const gameV1_ = contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner);

		await randomizeV1Settings(gameV1_, contracts_.signers);

		const carriedState_ = await snapshotCarriedState(gameV1_);

		// Each V1 slot that V2 will overwrite must start with a different value.
		expect(await gameV1_.cstDutchAuctionDurationDivisor()).not.equal(INITIAL_CST_DUTCH_AUCTION_DURATION);
		expect(await gameV1_.bidCstRewardAmount()).not.equal(DEFAULT_BID_CST_REWARD_AMOUNT_RADICAND_MULTIPLIER);
		expect(await gameV1_.timeoutDurationToClaimMainPrize()).not.equal(DEFAULT_TIMEOUT_DURATION_TO_CLAIM_MAIN_PRIZE_V2);

		await withCodebaseSnapshotArtifacts(
			COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX,
			async () => {
				const cosmicSignatureGameV2Factory_ =
					await hre.ethers.getContractFactory("CosmicSignatureGameV2", contracts_.ownerSigner);
				await hre.upgrades.validateUpgrade(
					contracts_.cosmicSignatureGameProxy,
					cosmicSignatureGameV2Factory_,

					// `validateUpgrade` accepts validation options only; the initializer call is exercised by `upgradeGameToV2` below.
					{ kind: "uups" }
				);
			}
		);

		await upgradeGameToV2(contracts_);
		const gameV2_ = contracts_.cosmicSignatureGameV2Proxy;

		await assertCarriedStateUnchanged(gameV2_, carriedState_);

		// Also checks cstDutchAuctionDurationChangeDivisor, which is new in V2.
		await assertDefaultGameV2Initialization(gameV2_);

		await expectUnknownSelector(gameV2_, hre.ethers.id("cstDutchAuctionDurationDivisor()").slice(0, 10));
		await expectUnknownSelector(gameV2_, hre.ethers.id("bidCstRewardAmount()").slice(0, 10));
		await expectUnknownSelector(gameV2_, hre.ethers.id("cstRewardAmountForBidding()").slice(0, 10));
	});
});
