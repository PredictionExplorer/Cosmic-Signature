// #region

"use strict";

// #endregion
// #region

const { expect } = require("chai");
const { describe, it } = require("mocha");
const hre = require("hardhat");
// const { chai } = require("@nomicfoundation/hardhat-chai-matchers");
const { INITIAL_CST_DUTCH_AUCTION_DURATION } = require("../../src/CosmicSignatureConstants.js");
const { ENABLE_ASSERTS, waitForTransactionReceipt } = require("../../src/Helpers.js");
const {
	COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX,
	CURRENT_CODEBASE_SNAPSHOT_INDEX,
	withCodebaseSnapshotArtifacts,
} = require("../../src/CodebaseSnapshotTestingHelpers.js");
const { loadFixtureDeployContractsForTesting } = require("../../src/ContractTestingHelpers.js");
const { completeRoundZero, upgradeGameToV2, assertDefaultGameV2Initialization } = require("../src/GameV2UpgradeTestHelpers.js");
const { upgradeGameToV3, assertDefaultGameV3Initialization } = require("../src/GameV3UpgradeTestHelpers.js");
const { upgradeGameToV4 } = require("../src/GameV4UpgradeTestHelpers.js");
const { LATEST_PLAYABLE_GAME_VERSION_NUMBER, deployGameAndUpgradeToV4, deployGameAndCompleteFirstV3Round, getNumGameRounds, testGameRounds, activateRoundBidAndClaimMainPrize } = require("../src/GameRoundTestHelpers.js");

// #endregion
// #region

const gameUpgrades = [
	{ versionNumber: 2, upgrade: upgradeGameToV2, assertInitialization: assertDefaultGameV2Initialization },
	{ versionNumber: 3, upgrade: upgradeGameToV3, assertInitialization: assertDefaultGameV3Initialization },
	{ versionNumber: 4, upgrade: upgradeGameToV4 },
];

// #endregion
// #region

async function expectReinitializeUnavailable(game_, signer_, ...args_) {
	const expectation_ = expect(game_.connect(signer_).reinitialize(...args_));
	if (ENABLE_ASSERTS) {
		// The version/round assertions precede the reinitializer guard.
		await expectation_.revertedWithPanic(0x01n);
	} else {
		await expectation_.revertedWithCustomError(game_, "InvalidInitialization");
	}
}

// #endregion
// #region `describe`

describe("CosmicSignatureGame-All-Versions-Upgrade", function () {
	it("Smoke-test", async function () {
		const contracts_ = await loadFixtureDeployContractsForTesting(-1_000_000_000n);

		expect(await contracts_.cosmicSignatureGameImplementation.owner()).equal(hre.ethers.ZeroAddress);
		await expect(contracts_.cosmicSignatureGameImplementation.initialize(contracts_.ownerSigner.address)).revertedWithCustomError(contracts_.cosmicSignatureGameImplementation, "InvalidInitialization");
		await expect(contracts_.cosmicSignatureGameImplementation.connect(contracts_.ownerSigner).initialize(contracts_.ownerSigner.address)).revertedWithCustomError(contracts_.cosmicSignatureGameImplementation, "InvalidInitialization");
		expect(await contracts_.cosmicSignatureGameProxy.owner()).equal(contracts_.ownerSigner.address);
		await expect(contracts_.cosmicSignatureGameProxy.initialize(contracts_.ownerSigner.address)).revertedWithCustomError(contracts_.cosmicSignatureGameProxy, "InvalidInitialization");
		await expect(contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner).initialize(contracts_.ownerSigner.address)).revertedWithCustomError(contracts_.cosmicSignatureGameProxy, "InvalidInitialization");
	});

	it("Upgrading CosmicSignatureGame ==> CosmicSignatureGameV2 ==> CosmicSignatureGameV3 ==> CosmicSignatureGameV4 ==> MockCosmicSignatureGameVNext", async function () {
		// #region

		const mockVNextVersionNumber_ = LATEST_PLAYABLE_GAME_VERSION_NUMBER + 1;

		// #endregion
		// #region

		const contracts_ = {... await loadFixtureDeployContractsForTesting(-1_000_000_000n),};

		// #endregion
		// #region

		await expect(contracts_.cosmicSignatureGameProxy.deploymentTransaction()).emit(contracts_.cosmicSignatureGameProxy, "Initialized").withArgs(1n);

		// [Comment-202606139]
		// Similar logic exists in multiple places.
		// [/Comment-202606139]
		const cosmicSignatureGameImplementationByteCodeSize_ =
			(await hre.ethers.provider.getCode(contracts_.cosmicSignatureGameImplementationAddress)).length / 2 - 1;
		console.info(
			"CosmicSignatureGame implementation bytecode size is %d bytes, which is less than the maximum allowed by %d.",
			cosmicSignatureGameImplementationByteCodeSize_,
			24 * 1024 - cosmicSignatureGameImplementationByteCodeSize_
		);

		// #endregion
		// #region

		await testGameRounds(contracts_, contracts_.cosmicSignatureGameProxy, activateRoundBidAndClaimMainPrize, getNumGameRounds(1, mockVNextVersionNumber_));

		// #endregion
		// #region

		await upgradeGameToV2(contracts_);
		await expect(contracts_.cosmicSignatureGameV2Proxy.deployTransaction).emit(contracts_.cosmicSignatureGameV2Proxy, "Initialized").withArgs(2n);
		expect(await contracts_.cosmicSignatureGameV2Proxy.getAddress()).equal(contracts_.cosmicSignatureGameProxyAddress);
		await expect(contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner).initialize(contracts_.ownerSigner.address)).revertedWithoutReason();
		await expectReinitializeUnavailable(contracts_.cosmicSignatureGameV2Proxy, contracts_.ownerSigner);
		await expectReinitializeUnavailable(contracts_.cosmicSignatureGameV2Proxy, contracts_.signers[9]);
		const cosmicSignatureGameV2Implementation_ = contracts_.cosmicSignatureGameV2Factory.attach(contracts_.cosmicSignatureGameV2ImplementationAddress);
		await expectReinitializeUnavailable(cosmicSignatureGameV2Implementation_, contracts_.ownerSigner);
		expect(await contracts_.cosmicSignatureGameV2Proxy.cstDutchAuctionDurationChangeDivisor()).equal(250n);
		await waitForTransactionReceipt(contracts_.cosmicSignatureGameV2Proxy.connect(contracts_.ownerSigner).setCstDutchAuctionDurationChangeDivisor(234n));
		expect(await contracts_.cosmicSignatureGameV2Proxy.cstDutchAuctionDurationChangeDivisor()).equal(234n);
		expect(await cosmicSignatureGameV2Implementation_.owner()).equal(hre.ethers.ZeroAddress);
		expect(await cosmicSignatureGameV2Implementation_.cstDutchAuctionDurationChangeDivisor()).equal(0n);

		// Comment-202606139 applies.
		const cosmicSignatureGameV2ImplementationByteCodeSize_ =
			(await hre.ethers.provider.getCode(contracts_.cosmicSignatureGameV2ImplementationAddress)).length / 2 - 1;
		console.info(
			"CosmicSignatureGameV2 implementation bytecode size is %d bytes, which is less than the maximum allowed by %d.",
			cosmicSignatureGameV2ImplementationByteCodeSize_,
			24 * 1024 - cosmicSignatureGameV2ImplementationByteCodeSize_
		);

		// #endregion
		// #region

		await testGameRounds(contracts_, contracts_.cosmicSignatureGameV2Proxy, activateRoundBidAndClaimMainPrize, getNumGameRounds(2, mockVNextVersionNumber_));

		// #endregion
		// #region

		await upgradeGameToV3(contracts_);
		await expect(contracts_.cosmicSignatureGameV3Proxy.deployTransaction).emit(contracts_.cosmicSignatureGameV3Proxy, "Initialized").withArgs(3n);
		expect(await contracts_.cosmicSignatureGameV3Proxy.getAddress()).equal(contracts_.cosmicSignatureGameProxyAddress);
		await expect(contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner).initialize(contracts_.ownerSigner.address)).revertedWithoutReason();
		await expectReinitializeUnavailable(contracts_.cosmicSignatureGameV3Proxy, contracts_.ownerSigner);
		await expectReinitializeUnavailable(contracts_.cosmicSignatureGameV3Proxy, contracts_.signers[9]);
		const cosmicSignatureGameV3Implementation_ = contracts_.cosmicSignatureGameV3Factory.attach(contracts_.cosmicSignatureGameV3ImplementationAddress);
		await expectReinitializeUnavailable(cosmicSignatureGameV3Implementation_, contracts_.ownerSigner);
		expect(await contracts_.cosmicSignatureGameV3Proxy.mainPrizeNumCosmicSignatureNfts()).equal(3n);
		await waitForTransactionReceipt(contracts_.cosmicSignatureGameV3Proxy.connect(contracts_.ownerSigner).setMainPrizeNumCosmicSignatureNfts(5n));
		expect(await contracts_.cosmicSignatureGameV3Proxy.mainPrizeNumCosmicSignatureNfts()).equal(5n);
		expect(await cosmicSignatureGameV3Implementation_.owner()).equal(hre.ethers.ZeroAddress);
		expect(await cosmicSignatureGameV3Implementation_.mainPrizeNumCosmicSignatureNfts()).equal(0n);

		// Comment-202606139 applies.
		const cosmicSignatureGameV3ImplementationByteCodeSize_ =
			(await hre.ethers.provider.getCode(contracts_.cosmicSignatureGameV3ImplementationAddress)).length / 2 - 1;
		console.info(
			"CosmicSignatureGameV3 implementation bytecode size is %d bytes, which is less than the maximum allowed by %d.",
			cosmicSignatureGameV3ImplementationByteCodeSize_,
			24 * 1024 - cosmicSignatureGameV3ImplementationByteCodeSize_
		);

		// #endregion
		// #region

		await testGameRounds(contracts_, contracts_.cosmicSignatureGameV3Proxy, activateRoundBidAndClaimMainPrize, getNumGameRounds(3, mockVNextVersionNumber_));

		// #endregion
		// #region

		await upgradeGameToV4(contracts_);
		await expect(contracts_.cosmicSignatureGameV4Proxy.deployTransaction).emit(contracts_.cosmicSignatureGameV4Proxy, "Initialized").withArgs(4n);
		expect(await contracts_.cosmicSignatureGameV4Proxy.getAddress()).equal(contracts_.cosmicSignatureGameProxyAddress);
		await expect(contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner).initialize(contracts_.ownerSigner.address)).revertedWithoutReason();
		await expectReinitializeUnavailable(contracts_.cosmicSignatureGameV4Proxy, contracts_.ownerSigner, contracts_.prizesWalletAddress);
		await expectReinitializeUnavailable(contracts_.cosmicSignatureGameV4Proxy, contracts_.signers[9], contracts_.prizesWalletAddress);
		const cosmicSignatureGameV4Implementation_ = contracts_.cosmicSignatureGameV4Factory.attach(contracts_.cosmicSignatureGameV4ImplementationAddress);
		await expectReinitializeUnavailable(cosmicSignatureGameV4Implementation_, contracts_.ownerSigner, contracts_.prizesWalletAddress);
		expect(await contracts_.cosmicSignatureGameV4Proxy.prizesWallet()).equal(contracts_.prizesWalletAddress);
		expect(await contracts_.prizesWallet.game()).equal(contracts_.cosmicSignatureGameProxyAddress);
		expect(await contracts_.cosmicSignatureGameV4Proxy.mainPrizeNumCosmicSignatureNfts()).equal(5n);
		expect(await cosmicSignatureGameV4Implementation_.owner()).equal(hre.ethers.ZeroAddress);
		expect(await cosmicSignatureGameV4Implementation_.mainPrizeNumCosmicSignatureNfts()).equal(0n);

		// Comment-202606139 applies.
		const cosmicSignatureGameV4ImplementationByteCodeSize_ =
			(await hre.ethers.provider.getCode(contracts_.cosmicSignatureGameV4ImplementationAddress)).length / 2 - 1;
		console.info(
			"CosmicSignatureGameV4 implementation bytecode size is %d bytes, which is less than the maximum allowed by %d.",
			cosmicSignatureGameV4ImplementationByteCodeSize_,
			24 * 1024 - cosmicSignatureGameV4ImplementationByteCodeSize_
		);

		// #endregion
		// #region

		await testGameRounds(contracts_, contracts_.cosmicSignatureGameV4Proxy, activateRoundBidAndClaimMainPrize, getNumGameRounds(4, mockVNextVersionNumber_));

		// #endregion
		// #region V4 to VNext

		const roundNum_ = await contracts_.cosmicSignatureGameV4Proxy.roundNum();
		const completedRoundNum_ = roundNum_ - 1n;
		const roundStats_ = await contracts_.cosmicSignatureGameV4Proxy.roundStats(completedRoundNum_);
		expect(roundStats_.numBids).greaterThan(0n);
		const mockCosmicSignatureGameVNextFactory_ = await hre.ethers.getContractFactory("MockCosmicSignatureGameVNext", contracts_.ownerSigner);
		const mockCosmicSignatureGameVNextProxy_ = await hre.upgrades.upgradeProxy(contracts_.cosmicSignatureGameV4Proxy, mockCosmicSignatureGameVNextFactory_, {kind: "uups", call: "reinitialize",});

		// The upgrades plugin attaches the upgrade transaction to the existing proxy.
		await expect(mockCosmicSignatureGameVNextProxy_.deployTransaction).emit(mockCosmicSignatureGameVNextProxy_, "Initialized").withArgs(BigInt(mockVNextVersionNumber_));

		expect(await mockCosmicSignatureGameVNextProxy_.getAddress()).equal(contracts_.cosmicSignatureGameProxyAddress);
		const mockCosmicSignatureGameVNextImplementationAddress_ = await hre.upgrades.erc1967.getImplementationAddress(contracts_.cosmicSignatureGameProxyAddress);
		expect(mockCosmicSignatureGameVNextImplementationAddress_).not.equal(contracts_.cosmicSignatureGameV4ImplementationAddress);
		expect(await mockCosmicSignatureGameVNextProxy_.owner()).equal(contracts_.ownerSigner.address);
		expect(await mockCosmicSignatureGameVNextProxy_.prizesWallet()).equal(contracts_.prizesWalletAddress);
		expect(await mockCosmicSignatureGameVNextProxy_.mainPrizeNumCosmicSignatureNfts()).equal(5n);
		expect(await mockCosmicSignatureGameVNextProxy_.roundNum()).equal(roundNum_);
		expect(await mockCosmicSignatureGameVNextProxy_.roundStats(completedRoundNum_)).deep.equal(roundStats_);
		await expect(mockCosmicSignatureGameVNextProxy_.reinitialize()).revertedWithCustomError(mockCosmicSignatureGameVNextProxy_, "InvalidInitialization");
		const mockCosmicSignatureGameVNextImplementation_ = mockCosmicSignatureGameVNextFactory_.attach(mockCosmicSignatureGameVNextImplementationAddress_);
		await expectReinitializeUnavailable(mockCosmicSignatureGameVNextImplementation_, contracts_.ownerSigner);

		// #endregion
	});

	it("CosmicSignatureGameV4.reinitialize reverts on invalid argument", async function () {
		const contracts_ = await deployGameAndCompleteFirstV3Round();
		const gameV3_ = contracts_.cosmicSignatureGameV3Proxy;
		const factory_ = await hre.ethers.getContractFactory("CosmicSignatureGameV4", contracts_.ownerSigner);
		await expect(hre.upgrades.upgradeProxy(gameV3_, factory_, {
			kind: "uups",
			call: { fn: "reinitialize", args: [hre.ethers.ZeroAddress] },
		})).revertedWithCustomError(factory_, "ZeroAddress").withArgs("The provided address is zero.");
		expect(await hre.upgrades.erc1967.getImplementationAddress(contracts_.cosmicSignatureGameProxyAddress))
			.equal(contracts_.cosmicSignatureGameV3ImplementationAddress);
		expect(await gameV3_.prizesWallet()).equal(contracts_.prizesWalletAddress);
	});

	it("only the latest initialized game version can upgrade to VNext and reinitialize it in one call", async function () {
		const contracts_ = { ...await loadFixtureDeployContractsForTesting(2n) };
		await completeRoundZero(contracts_);
		const factory_ = await hre.ethers.getContractFactory("MockCosmicSignatureGameVNext", contracts_.ownerSigner);
		const freshProxy_ = await hre.upgrades.deployProxy(factory_, [], { kind: "uups", initializer: false });
		await freshProxy_.waitForDeployment();
		await expectReinitializeUnavailable(freshProxy_, contracts_.ownerSigner);

		const implementationAddress_ = await hre.upgrades.erc1967.getImplementationAddress(await freshProxy_.getAddress());
		const reinitializeCall_ = factory_.interface.encodeFunctionData("reinitialize");
		const gameProxy_ = contracts_.cosmicSignatureGameProxy.connect(contracts_.ownerSigner);

		// Call the proxy directly to exercise the on-chain predecessor guard for every version.
		const upgradeToVNext_ = () => gameProxy_.upgradeToAndCall(implementationAddress_, reinitializeCall_);

		for (const upgrade_ of gameUpgrades) {
			const prevImplementationAddress_ = await hre.upgrades.erc1967.getImplementationAddress(contracts_.cosmicSignatureGameProxyAddress);
			await expect(upgradeToVNext_()).revertedWithCustomError(freshProxy_, "InvalidInitialization");
			expect(await hre.upgrades.erc1967.getImplementationAddress(contracts_.cosmicSignatureGameProxyAddress)).equal(prevImplementationAddress_);
			await upgrade_.upgrade(contracts_);
			if (upgrade_.versionNumber === 3) {
				await activateRoundBidAndClaimMainPrize(contracts_, contracts_.cosmicSignatureGameV3Proxy);
			}
		}

		await waitForTransactionReceipt(upgradeToVNext_());
		expect(await hre.upgrades.erc1967.getImplementationAddress(contracts_.cosmicSignatureGameProxyAddress)).equal(implementationAddress_);
	});

	it("documents that roundNum > 0 is assert-only in reinitialize", async function () {
		const contracts_ = { ...await loadFixtureDeployContractsForTesting(-1_000_000_000n) };
		expect(await contracts_.cosmicSignatureGameProxy.roundNum()).equal(0n);

		if (ENABLE_ASSERTS) {
			await expect(upgradeGameToV2(contracts_)).revertedWithPanic(0x1);
		} else {
			await upgradeGameToV2(contracts_);
			expect(await contracts_.cosmicSignatureGameV2Proxy.roundNum()).equal(0n);
			expect(await contracts_.cosmicSignatureGameV2Proxy.getNextEthBidPrice()).equal(0n);
		}
	});

	it("documents that roundNum > 0 is assert-only in reinitialize, through the whole V1 -> V2 -> V3 -> V4 chain", async function () {
		const contracts_ = { ...await loadFixtureDeployContractsForTesting(-1_000_000_000n) };
		expect(await contracts_.cosmicSignatureGameProxy.roundNum()).equal(0n);

		if (ENABLE_ASSERTS) {
			// The chain already stops at the V2 upgrade (`_onlyNonFirstRound` fires).
			await expect(upgradeGameToV2(contracts_)).revertedWithPanic(0x1);
		} else {
			// Deliberately skip both required rounds. The production build permits the upgrades.
			await upgradeGameToV2(contracts_);
			await upgradeGameToV3(contracts_);
			const gameV3_ = contracts_.cosmicSignatureGameV3Proxy;
			expect(await gameV3_.roundNum()).equal(0n);
			await assertDefaultGameV3Initialization(gameV3_);
			expect(await gameV3_.getNextEthBidPrice()).equal(0n);
			await upgradeGameToV4(contracts_);
			expect(await contracts_.cosmicSignatureGameV4Proxy.roundNum()).equal(0n);
		}
	});

	it("a bare upgrade leaves one permissionless reinitialize call per version", async function () {
		const contracts_ = { ...await loadFixtureDeployContractsForTesting(-1_000_000_000n) };
		await testGameRounds(contracts_, contracts_.cosmicSignatureGameProxy, activateRoundBidAndClaimMainPrize, getNumGameRounds(1));
		for (const upgrade_ of gameUpgrades) {
			const prevPrizesWalletAddress_ = contracts_.prizesWalletAddress;

			// Deliberately omit the atomic reinitialize call. In V4 this lets anyone choose the prizes wallet.
			await upgrade_.upgrade(contracts_, { call: undefined });

			const game_ = contracts_[`cosmicSignatureGameV${upgrade_.versionNumber}Proxy`];
			if (upgrade_.versionNumber === 2) {
				expect(await game_.cstDutchAuctionDuration()).not.equal(INITIAL_CST_DUTCH_AUCTION_DURATION);
			} else if (upgrade_.versionNumber === 3) {
				expect(await game_.mainPrizeNumCosmicSignatureNfts()).equal(0n);
			} else if (upgrade_.versionNumber === 4) {
				expect(await game_.prizesWallet()).equal(prevPrizesWalletAddress_);
				expect(contracts_.prizesWalletAddress).not.equal(prevPrizesWalletAddress_);
			}
			const args_ = (upgrade_.versionNumber === 4) ? [contracts_.prizesWalletAddress] : [];
			await expect(game_.connect(contracts_.signers[9]).reinitialize(...args_)).emit(game_, "Initialized").withArgs(BigInt(upgrade_.versionNumber));
			expect(await game_.prizesWallet()).equal(contracts_.prizesWalletAddress);
			await upgrade_.assertInitialization?.(game_);
			await expectReinitializeUnavailable(game_, contracts_.ownerSigner, ...args_);
			await expectReinitializeUnavailable(game_, contracts_.signers[9], ...args_);
			await testGameRounds(contracts_, game_, activateRoundBidAndClaimMainPrize, getNumGameRounds(upgrade_.versionNumber));
		}
	});

	it("asserts that the preceding version was initialized", async function () {
		for (let skippedUpgradeIndex_ = 0; skippedUpgradeIndex_ < gameUpgrades.length - 1; ++ skippedUpgradeIndex_) {
			const nextUpgrade_ = gameUpgrades[skippedUpgradeIndex_ + 1];
			const contracts_ = { ...await loadFixtureDeployContractsForTesting(-1_000_000_000n) };
			await testGameRounds(contracts_, contracts_.cosmicSignatureGameProxy, activateRoundBidAndClaimMainPrize, getNumGameRounds(1, nextUpgrade_.versionNumber));
			for (let upgradeIndex_ = 0; upgradeIndex_ < skippedUpgradeIndex_; ++ upgradeIndex_) {
				const upgrade_ = gameUpgrades[upgradeIndex_];
				await upgrade_.upgrade(contracts_);
				await testGameRounds(contracts_, contracts_[`cosmicSignatureGameV${upgrade_.versionNumber}Proxy`], activateRoundBidAndClaimMainPrize, getNumGameRounds(upgrade_.versionNumber, nextUpgrade_.versionNumber));
			}
			const skippedUpgrade_ = gameUpgrades[skippedUpgradeIndex_];
			await skippedUpgrade_.upgrade(contracts_, { call: undefined });
			const skippedGame_ = contracts_[`cosmicSignatureGameV${skippedUpgrade_.versionNumber}Proxy`];
			const rawCstDutchAuctionDuration_ = await skippedGame_.cstDutchAuctionDuration();
			if (skippedUpgrade_.versionNumber === 2) {
				expect(rawCstDutchAuctionDuration_).not.equal(INITIAL_CST_DUTCH_AUCTION_DURATION);
			}
			if (ENABLE_ASSERTS) {
				await expect(nextUpgrade_.upgrade(contracts_)).revertedWithPanic(0x01n);
			} else {
				await nextUpgrade_.upgrade(contracts_);
				const game_ = contracts_[`cosmicSignatureGameV${nextUpgrade_.versionNumber}Proxy`];
				await nextUpgrade_.assertInitialization?.(game_);
				if (skippedUpgrade_.versionNumber === 2) {
					// V3 does not initialize the repurposed V2 duration slot.
					expect(await game_.cstDutchAuctionDuration()).equal(rawCstDutchAuctionDuration_);
				}
			}
		}
	});

	it("Unauthorized or incorrect CosmicSignatureGame upgrade attempts", async function () {
		const contracts_ = await loadFixtureDeployContractsForTesting(2n);

		await waitForTransactionReceipt(contracts_.cosmicSignatureGameProxy.connect(contracts_.signers[1]).bidWithEth(-1n, "", {value: 10n ** 18n,}));
		const mainPrizeTime_ = await contracts_.cosmicSignatureGameProxy.mainPrizeTime();
		await hre.ethers.provider.send("evm_setNextBlockTimestamp", [Number(mainPrizeTime_),]);
		// await hre.ethers.provider.send("evm_mine");
		await waitForTransactionReceipt(contracts_.cosmicSignatureGameProxy.connect(contracts_.signers[1]).claimMainPrize());

		const upgradeTargets_ = [
			{ name: "CosmicSignatureGameV2", codebaseSnapshotIndex: COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX },
			{ name: "MockCosmicSignatureGameVNext", codebaseSnapshotIndex: CURRENT_CODEBASE_SNAPSHOT_INDEX },
		];

		async function attemptUpgrade(target_, proxy_, signer_) {
			return withCodebaseSnapshotArtifacts(
				target_.codebaseSnapshotIndex,
				async () => {
					const factory_ = await hre.ethers.getContractFactory(target_.name, signer_);
					return hre.upgrades.upgradeProxy(proxy_, factory_, {kind: "uups", call: "reinitialize",});
				}
			);
		}

		// A non-compliant proxy contract.
		for (const target_ of upgradeTargets_) {
			for (const contractProxyAddress_ of [contracts_.cosmicSignatureGameImplementationAddress, contracts_.charityWalletAddress, hre.ethers.ZeroAddress,]) {
				// /** @type {Promise<import("hardhat").ethers.TransactionResponse>} */
				const transactionResponsePromise_ =
					attemptUpgrade(target_, contractProxyAddress_, contracts_.ownerSigner);
				try {
					// await waitForTransactionReceipt(transactionResponsePromise_);
					await transactionResponsePromise_;
					expect(false).true;
				} catch (errorObject_) {
					// console.error("%s", `<***>${errorObject_.message}<***>`);
					expect(errorObject_.message.startsWith(`Contract at ${contractProxyAddress_} doesn't look like an ERC 1967 proxy with a logic contract address`)).true;
				}
			}
		}

		// A non-compliant implementation contract.
		{
			// Using `CharityWallet` from the current Git checkout. The fixture may have deployed its snapshot version.
			const charityWalletFactory_ = await hre.ethers.getContractFactory("CharityWallet", contracts_.ownerSigner);

			const transactionResponsePromise_ =
				hre.upgrades.upgradeProxy(contracts_.cosmicSignatureGameProxy, charityWalletFactory_, {kind: "uups",});
			try {
				// await waitForTransactionReceipt(transactionResponsePromise_);
				await transactionResponsePromise_;
				expect(false).true;
			} catch (errorObject_) {
				// console.error("%s", `<***>${errorObject_.message}<***>`);
				expect(errorObject_.message.startsWith("Contract `contracts/production/CharityWallet.sol:CharityWallet` is not upgrade safe")).true;
			}
		}

		for (const target_ of upgradeTargets_) {
			const game_ = (target_.codebaseSnapshotIndex === COSMIC_SIGNATURE_GAME_V2_SNAPSHOT_INDEX) ?
				contracts_.cosmicSignatureGameProxy :
				(await deployGameAndUpgradeToV4()).cosmicSignatureGameV4Proxy;

			await expect(attemptUpgrade(target_, game_, contracts_.signers[5]))
				.revertedWithCustomError(game_, "OwnableUnauthorizedAccount");
			await waitForTransactionReceipt(game_.connect(contracts_.ownerSigner).setRoundActivationTime(123n));
			await expect(attemptUpgrade(target_, game_, contracts_.ownerSigner))
				.revertedWithCustomError(game_, "RoundIsActive");
		}
	});
});

// #endregion
