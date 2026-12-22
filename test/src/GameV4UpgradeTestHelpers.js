"use strict";

const { expect } = require("chai");
const hre = require("hardhat");
const { ENABLE_ASSERTS, waitForTransactionReceipt } = require("../../src/Helpers.js");

/** Comment-202612193 applies. */
async function upgradeGameToV4(contracts_, upgradeOptions_ = {}) {
	const cosmicSignatureGameV4Factory_ = await hre.ethers.getContractFactory("CosmicSignatureGameV4", contracts_.ownerSigner);
	const cosmicSignatureGameV4Proxy_ =
		await hre.upgrades.upgradeProxy(
			contracts_.cosmicSignatureGameV3Proxy,
			cosmicSignatureGameV4Factory_,
			{kind: "uups", call: "reinitialize", ... upgradeOptions_,}
		);
	const cosmicSignatureGameV4ImplementationAddress_ = await hre.upgrades.erc1967.getImplementationAddress(contracts_.cosmicSignatureGameProxyAddress);
	expect(cosmicSignatureGameV4ImplementationAddress_).not.equal(contracts_.cosmicSignatureGameV3ImplementationAddress);

	const prizesWalletFactory_ = await hre.ethers.getContractFactory("PrizesWalletV2", contracts_.ownerSigner);
	const prizesWallet_ = await prizesWalletFactory_.deploy(contracts_.cosmicSignatureGameProxyAddress);
	await prizesWallet_.waitForDeployment();
	const prizesWalletAddress_ = await prizesWallet_.getAddress();
	await waitForTransactionReceipt(cosmicSignatureGameV4Proxy_.setPrizesWallet(prizesWalletAddress_));

	// Comment-202610038 applies. The previous round's records belong to the original wallet.
	if (ENABLE_ASSERTS) {
		const firstRoundNum_ = await cosmicSignatureGameV4Proxy_.roundNum();
		if (firstRoundNum_ > 0n) {
			await waitForTransactionReceipt(prizesWallet_.setBypassSomeAsserts(true));
			contracts_.prizesWalletFirstRoundNum = firstRoundNum_;
		}
	}

	Object.assign(
		contracts_,
		{
			cosmicSignatureGameV4Factory: cosmicSignatureGameV4Factory_,
			cosmicSignatureGameV4Proxy: cosmicSignatureGameV4Proxy_,
			cosmicSignatureGameV4ImplementationAddress: cosmicSignatureGameV4ImplementationAddress_,
			prizesWalletFactory: prizesWalletFactory_,
			prizesWallet: prizesWallet_,
			prizesWalletAddress: prizesWalletAddress_,
		}
	);
}

/**
Call after validating the first main prize claim handled by the replacement wallet.
Comment-202610038 applies.
*/
async function restorePrizesWalletAssertsAfterFirstRound(contracts_) {
	if (contracts_.prizesWalletFirstRoundNum !== undefined &&
		(await contracts_.prizesWallet.mainPrizeBeneficiaryAddresses(contracts_.prizesWalletFirstRoundNum)) !== hre.ethers.ZeroAddress) {
		await waitForTransactionReceipt(contracts_.prizesWallet.connect(contracts_.ownerSigner).setBypassSomeAsserts(false));
		delete contracts_.prizesWalletFirstRoundNum;
		return true;
	}
	return false;
}

module.exports = {
	upgradeGameToV4,
	restorePrizesWalletAssertsAfterFirstRound,
};
