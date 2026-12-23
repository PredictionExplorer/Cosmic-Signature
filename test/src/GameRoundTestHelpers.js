"use strict";

const { expect } = require("chai");
const hre = require("hardhat");
const { COSMIC_SIGNATURE_GAME_VERSION_NUMBER } = require("../../src/CosmicSignatureConstants.js");
const { generateRandomUInt8, generateRandomUInt16, waitForTransactionReceipt } = require("../../src/Helpers.js");
const { loadFixtureDeployContractsForTesting } = require("../../src/ContractTestingHelpers.js");
const { upgradeGameToV2, activateCurrentRound, setNextBlockTimeToAtLeast, getLatestBlockTimestamp, blockTimestampOfReceipt } = require("./GameV2UpgradeTestHelpers.js");
const { deployGameV1CompleteRoundZeroAndUpgradeToV2AndV3, upgradeGameToV3 } = require("./GameV3UpgradeTestHelpers.js");
const { upgradeGameToV4, restorePrizesWalletAssertsAfterFirstRound } = require("./GameV4UpgradeTestHelpers.js");

const LATEST_PLAYABLE_GAME_VERSION_NUMBER = COSMIC_SIGNATURE_GAME_VERSION_NUMBER;

async function deployGameAndUpgradeToV4() {
	const contracts_ = await deployGameAndCompleteFirstV3Round();
	await upgradeGameToV4(contracts_);
	return contracts_;
}

async function deployGameAndCompleteFirstV3Round() {
	const contracts_ = await deployGameV1CompleteRoundZeroAndUpgradeToV2AndV3();
	await activateRoundBidAndClaimMainPrize(contracts_, contracts_.cosmicSignatureGameV3Proxy);
	return contracts_;
}

/**
Plays rounds on the specified game versions.
Comment-202612204 applies.
*/
async function testAcrossGameVersions(testRound_, firstVersion_ = 1, lastVersion_ = LATEST_PLAYABLE_GAME_VERSION_NUMBER, numRoundsInLastVersion_ = 4) {
	if (lastVersion_ > LATEST_PLAYABLE_GAME_VERSION_NUMBER) {
		throw new RangeError("This helper only upgrades to playable game versions.");
	}
	const contracts_ = { ...await loadFixtureDeployContractsForTesting(-1_000_000_000n) };
	for (let version_ = 1; version_ <= lastVersion_; ++ version_) {
		if (version_ === 2) {
			await upgradeGameToV2(contracts_);
		} else if (version_ === 3) {
			await upgradeGameToV3(contracts_);
		} else if (version_ === 4) {
			await upgradeGameToV4(contracts_);
		}
		const game_ = (version_ === 1) ? contracts_.cosmicSignatureGameProxy : contracts_[`cosmicSignatureGameV${version_}Proxy`];
		await testGameRounds(
			contracts_,
			game_,
			async (contracts_, game_, roundNum_) => {
				if (version_ >= firstVersion_) {
					await testRound_(contracts_, game_, roundNum_, version_);
				} else {
					await activateRoundBidAndClaimMainPrize(contracts_, game_);
				}
			},
			getNumGameRounds(version_, lastVersion_, numRoundsInLastVersion_)
		);
	}
}

/**
[Comment-202612204]
Before upgrading, each version plays 0-4 random rounds, except V1 and V3 play 1-4.
V1 must complete round zero. V4 needs the first bid's raffle weight from a completed V3 round.
The final version plays a fixed number of rounds, normally 4.
Mock VNext can only be upgraded to and plays none.
[/Comment-202612204]
*/
function getNumGameRounds(version_, lastVersion_ = LATEST_PLAYABLE_GAME_VERSION_NUMBER, numRoundsInLastVersion_ = 4) {
	if (version_ === LATEST_PLAYABLE_GAME_VERSION_NUMBER + 1) {
		return 0;
	}
	if (version_ === lastVersion_) {
		return numRoundsInLastVersion_;
	}
	return (version_ === 1 || version_ === 3) ? (1 + (generateRandomUInt8() & 3)) : (generateRandomUInt16() % 5);
}

/** Repeats the scenario on successive rounds, without restoring snapshots between rounds. */
async function testGameRounds(contracts_, game_, testRound_, numRounds_ = 4) {
	for (let roundIndex_ = 0; roundIndex_ < numRounds_; ++ roundIndex_) {
		const roundNum_ = await game_.roundNum();
		await testRound_(contracts_, game_, roundNum_);

		// Normally, this is greater by 1, but it's OK if this is greater by 2+.
		expect(await game_.roundNum(), "the scenario must finish its round").greaterThan(roundNum_);

		expect(await getLastBidderAddress(game_)).equal(hre.ethers.ZeroAddress);
		await restorePrizesWalletAssertsAfterFirstRound(contracts_);
	}
}

/** Activates the round, places one ETH bid, and claims its main prize. */
async function activateRoundBidAndClaimMainPrize(contracts_, game_) {
	await activateCurrentRound(game_, contracts_.ownerSigner);
	return bidAndClaimMainPrize(contracts_, game_);
}

/** Plays a minimal round without changing its activation time. */
async function bidAndClaimMainPrize(contracts_, game_) {
	expect(await getLastBidderAddress(game_)).equal(hre.ethers.ZeroAddress);
	await bidWithEthAt(game_, contracts_.signers[1], (await getLatestBlockTimestamp()) + 1n);
	return finishGameRound(contracts_, game_);
}

/** Claims an already-started round as its last bidder; never places a bid. */
async function finishGameRound(contracts_, game_) {
	const lastBidderAddress_ = await getLastBidderAddress(game_);
	const winner_ = contracts_.signers[contracts_.signerAddressToIndexMapping[lastBidderAddress_]];
	expect(winner_, "the round helper needs a signer for the last bidder").not.undefined;
	await setNextBlockTimeToAtLeast(await game_.mainPrizeTime());
	return waitForTransactionReceipt(game_.connect(winner_).claimMainPrize());
}

/** Pays the exact quoted price at the specified timestamp, using the current implementation's ABI. */
async function bidWithEthAt(game_, bidder_, timeStamp_) {
	expect(timeStamp_).greaterThan(await getLatestBlockTimestamp());
	const price_ = await game_.getNextEthBidPriceAdvanced(timeStamp_ - await getLatestBlockTimestamp());
	const args_ = [-1n, ""];
	if (game_.interface.getFunction("bidWithEth").inputs.length === 3) {
		args_.push(0n);
	}
	await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(timeStamp_)]);
	const receipt_ = await waitForTransactionReceipt(game_.connect(bidder_).bidWithEth(...args_, { value: price_ }));
	expect(await blockTimestampOfReceipt(receipt_)).equal(timeStamp_);
	return receipt_;
}

/** V4 replaces the public storage getter with a function that reads the current round's bid history. */
function getLastBidderAddress(game_) {
	return game_.interface.hasFunction("getLastBidderAddress") ? game_.getLastBidderAddress() : game_.lastBidderAddress();
}

/** Reads the address stored for an individual bid using the active implementation's ABI. */
async function getBidderAddressAt(game_, version_, roundNum_, bidIndex_) {
	if (version_ < 3) {
		return /* await */ game_.getBidderAddressAt(roundNum_, bidIndex_);
	}
	return (await game_.getBidInfoAt(roundNum_, bidIndex_)).bidderAddress;
}

module.exports = {
	LATEST_PLAYABLE_GAME_VERSION_NUMBER,
	deployGameAndUpgradeToV4,
	deployGameAndCompleteFirstV3Round,
	testAcrossGameVersions,
	getNumGameRounds,
	testGameRounds,
	activateRoundBidAndClaimMainPrize,
	bidAndClaimMainPrize,
	finishGameRound,
	bidWithEthAt,
	getLastBidderAddress,
	getBidderAddressAt,
};
