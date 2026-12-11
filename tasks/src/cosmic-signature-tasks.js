"use strict";

const nodeOs = require("node:os");
const nodePath = require("node:path");
const nodeFs = require("node:fs");
const { vars, task } = require("hardhat/config");

// Comment-202409255 relates.
const { waitForTransactionReceipt, safeErc1967GetChangedImplementationAddress } = require("../../src/Helpers.js");

// Comment-202409255 relates.
const { deployContractsAdvanced, /*setRoundActivationTimeIfNeeded,*/ } = require("../../src/ContractDeploymentHelpers.js");

task("deploy-cosmic-signature-contracts", "Deploys Cosmic Signature contracts to a blockchain", async (args, hre) => {
	console.info("%s", `${nodeOs.EOL}deploy-cosmic-signature-contracts task is running.${nodeOs.EOL}`);
	const deployConfigFilePath = args.deployconfigfilepath;
	const deployConfigJsonString = await nodeFs.promises.readFile(deployConfigFilePath, "utf8");
	const deployConfigObject = JSON.parse(deployConfigJsonString);
	if (deployConfigObject.deployerPrivateKey.length <= 0) {
		// [Comment-202610253]
		// Issue. This comment is no longer referenced anywhere. It used to be referenced in a now deleted file
		// under `../../live-blockchain-testing/`.
      // Comment-202612114 relates.
		// [/Comment-202610253]
		deployConfigObject.deployerPrivateKey = vars.get(`deployerPrivateKey_${hre.network.name}`);
	}
	{
		console.info("%s", "Using configuration:");
		// const deployerPrivateKey = deployConfigObject.deployerPrivateKey;
		// deployConfigObject.deployerPrivateKey = "******";

		// [Comment-202610237]
		// Issue. This logs secrets.
		// [/Comment-202610237]
		console.info("%o%s", deployConfigObject, nodeOs.EOL);

		// deployConfigObject.deployerPrivateKey = deployerPrivateKey;
	}
	if (nodeFs.existsSync(deployConfigObject.reportFilePath)) {
		throw new Error(`${deployConfigObject.reportFilePath} already exists.`);
	}
	const deployerSigner = new hre.ethers.Wallet(deployConfigObject.deployerPrivateKey, hre.ethers.provider);

	await hre.run("compile");

	console.info("%s", `${nodeOs.EOL}Deploying contracts.`);
	const contracts =
		await deployContractsAdvanced(
			deployerSigner,
			deployConfigObject.cosmicSignatureGameContractName,
			deployConfigObject.randomWalkNftAddress,
			"PrizesWalletV2",
			deployConfigObject.charityAddress,
			deployConfigObject.transferContractOwnershipToCosmicSignatureDao,
			BigInt(deployConfigObject.roundActivationTime)
		);

	console.info(/*"%s",*/ `${nodeOs.EOL}CosmicSignatureToken address:`, contracts.cosmicSignatureTokenAddress);
	console.info(/*"%s",*/ "RandomWalkNFT address:", contracts.randomWalkNftAddress);
	console.info(/*"%s",*/ "CosmicSignatureNft address:", contracts.cosmicSignatureNftAddress);
	console.info(/*"%s",*/ "PrizesWalletV2 address:", contracts.prizesWalletAddress);
	console.info(/*"%s",*/ "StakingWalletRandomWalkNft address:", contracts.stakingWalletRandomWalkNftAddress);
	console.info(/*"%s",*/ "StakingWalletCosmicSignatureNft address:", contracts.stakingWalletCosmicSignatureNftAddress);
	console.info(/*"%s",*/ "MarketingWallet address:", contracts.marketingWalletAddress);
	console.info(/*"%s",*/ "CharityWallet address:", contracts.charityWalletAddress);
	console.info(/*"%s",*/ "CosmicSignatureDao address:", contracts.cosmicSignatureDaoAddress);
	console.info(/*"%s",*/ `${deployConfigObject.cosmicSignatureGameContractName} implementation address:`, contracts.cosmicSignatureGameImplementationAddress);
	console.info(/*"%s",*/ `${deployConfigObject.cosmicSignatureGameContractName} proxy address:`, contracts.cosmicSignatureGameProxyAddress);
	console.info(
		"%s",
		`${nodeOs.EOL}INSERT INTO cg_contracts VALUES('` +
		contracts.cosmicSignatureGameProxyAddress +
		"','" +
		contracts.cosmicSignatureNftAddress +
		"','" +
		contracts.cosmicSignatureTokenAddress +
		"','" +
		contracts.cosmicSignatureDaoAddress +
		"','" +
		contracts.charityWalletAddress +
		"','" +
		contracts.prizesWalletAddress +
		"','" +
		contracts.randomWalkNftAddress +
		"','" +
		contracts.stakingWalletCosmicSignatureNftAddress +
		"','" +
		contracts.stakingWalletRandomWalkNftAddress +
		"','" +
		contracts.marketingWalletAddress +
		"','" +
		contracts.cosmicSignatureGameImplementationAddress +
		"')" +
		nodeOs.EOL
	);
	const reportObject = {
		cosmicSignatureTokenAddress: contracts.cosmicSignatureTokenAddress,
		randomWalkNftAddress: contracts.randomWalkNftAddress,
		cosmicSignatureNftAddress: contracts.cosmicSignatureNftAddress,
		prizesWalletAddress: contracts.prizesWalletAddress,
		stakingWalletRandomWalkNftAddress: contracts.stakingWalletRandomWalkNftAddress,
		stakingWalletCosmicSignatureNftAddress: contracts.stakingWalletCosmicSignatureNftAddress,
		marketingWalletAddress: contracts.marketingWalletAddress,
		charityWalletAddress: contracts.charityWalletAddress,
		cosmicSignatureDaoAddress: contracts.cosmicSignatureDaoAddress,
		cosmicSignatureGameImplementationAddress: contracts.cosmicSignatureGameImplementationAddress,
		cosmicSignatureGameProxyAddress: contracts.cosmicSignatureGameProxyAddress,
	};
	const reportJsonString = JSON.stringify(reportObject, null, 3);
	try {
		await nodeFs.promises.mkdir(nodePath.dirname(deployConfigObject.reportFilePath), {recursive: true,});
		await nodeFs.promises.writeFile(deployConfigObject.reportFilePath, reportJsonString);
	} catch (errorObject) {
		console.info("%s", "Report:");
		console.info("%s", reportJsonString);
		console.error();
		throw errorObject;
	}
	console.info("%s", `Report saved to ${deployConfigObject.reportFilePath} .${nodeOs.EOL}`);

	if (deployConfigObject.donateEthToCosmicSignatureGame) {
		const ethDonationAmountInEthAsString = deployConfigObject.ethDonationToCosmicSignatureGameAmountInEth.toFixed(18);
		const ethDonationAmountInWei = hre.ethers.parseEther(ethDonationAmountInEthAsString);
		await waitForTransactionReceipt(contracts.cosmicSignatureGameProxy.donateEth({value: ethDonationAmountInWei,}));
		console.info("%s", `Donated ${ethDonationAmountInEthAsString} ETH to the ${deployConfigObject.cosmicSignatureGameContractName} proxy contract.${nodeOs.EOL}`);
	}

	console.info("%s", `deploy-cosmic-signature-contracts task is done.${nodeOs.EOL}`);
})
	.addParam("deployconfigfilepath", "Deployment configuration file (JSON) path");

task("register-cosmic-signature-contracts", "Verifies and registers deployed Cosmic Signature contracts", async (args, hre) => {
	const deployConfigFilePath = args.deployconfigfilepath;
	const deployConfigJsonString = await nodeFs.promises.readFile(deployConfigFilePath, "utf8");
	const deployConfigObject = JSON.parse(deployConfigJsonString);
	const deployCosmicSignatureContractsReportJsonString = await nodeFs.promises.readFile(deployConfigObject.reportFilePath, "utf8");
	const deployCosmicSignatureContractsReportObject = JSON.parse(deployCosmicSignatureContractsReportJsonString);
	hre.config.etherscan.apiKey = vars.get(`etherScanApiKey_${hre.network.name}`);

	console.info("%s", `${nodeOs.EOL}Registering CosmicSignatureToken.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.cosmicSignatureTokenAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress,],
	});

	// console.info("%s", `${nodeOs.EOL}Registering RandomWalkNFT.`);
	// await hre.run("verify:verify", {
	// 	address: deployCosmicSignatureContractsReportObject.randomWalkNftAddress,
	// 	constructorArguments: [???],
	// });

	console.info("%s", `${nodeOs.EOL}Registering CosmicSignatureNft.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.cosmicSignatureNftAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress,],
	});

	console.info("%s", `${nodeOs.EOL}Registering PrizesWalletV2.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.prizesWalletAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress,],
	});

	console.info("%s", `${nodeOs.EOL}Registering StakingWalletRandomWalkNft.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.stakingWalletRandomWalkNftAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.randomWalkNftAddress,],
	});

	console.info("%s", `${nodeOs.EOL}Registering StakingWalletCosmicSignatureNft.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.stakingWalletCosmicSignatureNftAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.cosmicSignatureNftAddress, deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress,],
	});

	console.info("%s", `${nodeOs.EOL}Registering MarketingWallet.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.marketingWalletAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.cosmicSignatureTokenAddress,],
	});

	console.info("%s", `${nodeOs.EOL}Registering CharityWallet.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.charityWalletAddress,
		// constructorArguments: [],
	});

	console.info("%s", `${nodeOs.EOL}Registering CosmicSignatureDao.`);
	await hre.run("verify:verify", {
		address: deployCosmicSignatureContractsReportObject.cosmicSignatureDaoAddress,
		constructorArguments: [deployCosmicSignatureContractsReportObject.cosmicSignatureTokenAddress,],
	});

	// console.info("%s", `${nodeOs.EOL}Registering ${deployConfigObject.cosmicSignatureGameContractName} implementation.`);
	// await hre.run("verify:verify", {
	// 	address: deployCosmicSignatureContractsReportObject.cosmicSignatureGameImplementationAddress,
	// 	// constructorArguments: [],
	// });

	// Performing the more likely to fail registration the last.
	// Issue. But would it be better to perform it first? Not necessarily?
	console.info("%s", `${nodeOs.EOL}Registering ${deployConfigObject.cosmicSignatureGameContractName} proxy and implementation.`);
	try {
		await hre.run("verify:verify", {
			address: deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress,
			// constructorArguments: [],
		});
	} catch (errorObject) {
		// [Comment-202509125/]
		{
			const regExpPattern =
				"^\\s*Verification completed with the following errors\\.\\s*" +
				"Error 1\\: Failed to verify ERC1967Proxy contract at " +
				deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress +
				"\\: Already Verified\\s*$";
			const regExp = new RegExp(regExpPattern, "s");
			if ( ! regExp.test(errorObject.message) ) {
				throw errorObject;
			}
			console.warn("%s", "Warning. Ignored the following error:");
			console.warn("%o", errorObject);
		}
	}

	console.info("%s", `${nodeOs.EOL}Done.`);
})
	.addParam("deployconfigfilepath", "Deployment configuration file (JSON) path");

task("upgrade-cosmic-signature-game", "Upgrades the CosmicSignatureGame contract to a new version", async (args, hre) => {
	console.info();
	const upgradeConfigFilePath = args.upgradeconfigfilepath;
	const upgradeConfigJsonString = await nodeFs.promises.readFile(upgradeConfigFilePath, "utf8");
	const upgradeConfigObject = JSON.parse(upgradeConfigJsonString);
	if (nodeFs.existsSync(upgradeConfigObject.reportFilePath)) {
		throw new Error(`${upgradeConfigObject.reportFilePath} already exists.`);
	}
	const deployConfigJsonString = await nodeFs.promises.readFile(upgradeConfigObject.deploymentConfigurationFilePath, "utf8");
	const deployConfigObject = JSON.parse(deployConfigJsonString);
	if (deployConfigObject.deployerPrivateKey.length <= 0) {
		deployConfigObject.deployerPrivateKey = vars.get(`deployerPrivateKey_${hre.network.name}`);
	}
	const deployCosmicSignatureContractsReportJsonString = await nodeFs.promises.readFile(deployConfigObject.reportFilePath, "utf8");
	const deployCosmicSignatureContractsReportObject = JSON.parse(deployCosmicSignatureContractsReportJsonString);
	const deployerSigner = new hre.ethers.Wallet(deployConfigObject.deployerPrivateKey, hre.ethers.provider);

	await hre.run("compile");
	console.info();

	// // Testing.
	// {
	// 	const cosmicSignatureGameFactory =
	// 		await hre.ethers.getContractFactory(deployConfigObject.cosmicSignatureGameContractName, deployerSigner);
	// 	const cosmicSignatureGameProxy = cosmicSignatureGameFactory.attach(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress);
	// 	await setRoundActivationTimeIfNeeded(cosmicSignatureGameProxy, 60n);
	// }

	const newCosmicSignatureGameFactory =
		await hre.ethers.getContractFactory(upgradeConfigObject.newCosmicSignatureGameContractName, deployerSigner);
	const upgradeProxyOptions =
		{
			kind: "uups",
			unsafeAllowRenames: upgradeConfigObject.unsafeAllowRenames,
			unsafeSkipStorageCheck: upgradeConfigObject.unsafeSkipStorageCheck,
		};
	if (upgradeConfigObject.newInitializerMethodName.length > 0) {
		upgradeProxyOptions.call = upgradeConfigObject.newInitializerMethodName;
	}

	// [Comment-202606198]
	// This will be different from `deployCosmicSignatureContractsReportObject.cosmicSignatureGameImplementationAddress`
	// if we are upgrading to V3+. It's possible to get this from the previous version deployment or upgrade report,
	// but keeping it simple.
	// [/Comment-202606198]
	const existingCosmicSignatureGameImplementationAddress = await hre.upgrades.erc1967.getImplementationAddress(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress);

	console.info("%s", `Upgrading to ${upgradeConfigObject.newCosmicSignatureGameContractName}.`);
	// const newCosmicSignatureGameProxy =
		await hre.upgrades.upgradeProxy(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress, newCosmicSignatureGameFactory, upgradeProxyOptions);
	// await newCosmicSignatureGameProxy.waitForDeployment();

	// Issue. As per Comment-202510208, the transaction is still being mined.
	console.info("%s", "Submitted an upgrade transaction.");

	const reportObject = {
		newCosmicSignatureGameImplementationAddress: await safeErc1967GetChangedImplementationAddress(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress, existingCosmicSignatureGameImplementationAddress),
	};
	console.warn();
	const reportJsonString = JSON.stringify(reportObject, null, 3);
	try {
		await nodeFs.promises.mkdir(nodePath.dirname(upgradeConfigObject.reportFilePath), {recursive: true,});
		await nodeFs.promises.writeFile(upgradeConfigObject.reportFilePath, reportJsonString);
	} catch (errorObject) {
		console.info("%s", "Report:");
		console.info("%s", reportJsonString);
		console.error();
		throw errorObject;
	}
	console.info("%s", `Done. Report saved to ${upgradeConfigObject.reportFilePath} .${nodeOs.EOL}`);

	// // [Comment-202607153]
	// // Pairing the new game contract with a fresh `PrizesWalletV2`.
	// // The round must still be inactive for `setPrizesWallet` to succeed.
	// // When testing an assert-enabled `PrizesWalletV2`, Comment-202610038 relates: bypass the round-sequence asserts
	// // for its first main prize claim, then re-enable them for subsequent rounds.
	// // Comment-202607156 relates.
	// // [/Comment-202607153]
	// {
	// 	console.info("%s", `${nodeOs.EOL}Deploying a new PrizesWalletV2.`);
	// 	const prizesWalletFactory = await hre.ethers.getContractFactory("PrizesWalletV2", deployerSigner);
	// 	const newPrizesWallet = await prizesWalletFactory.deploy(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress);
	// 	await newPrizesWallet.waitForDeployment();
	// 	const newPrizesWalletAddress = await newPrizesWallet.getAddress();
	// 	console.info(/*"%s",*/ "New PrizesWalletV2 address:", newPrizesWalletAddress);
	// 
	// 	console.info("%s", "Pointing the game proxy contract at the new PrizesWalletV2.");
	// 	const newCosmicSignatureGameProxy =
	// 		newCosmicSignatureGameFactory.attach(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress);
	// 	await waitForTransactionReceipt(newCosmicSignatureGameProxy.setPrizesWallet(newPrizesWalletAddress));
	// 
	// 	console.info("%s", "Done.");
	// 	console.info(
	// 		"%s",
	// 		`${nodeOs.EOL}Reminder. Update prizesWalletAddress in ${deployConfigObject.reportFilePath} and any its copies, as well as on the web site.`
	// 	);
	// }
})
	.addParam("upgradeconfigfilepath", "Upgrade configuration file (JSON) path");

task("register-upgraded-cosmic-signature-game", "Verifies and registers a newly upgraded CosmicSignatureGame contract", async (args, hre) => {
	const upgradeConfigFilePath = args.upgradeconfigfilepath;
	const upgradeConfigJsonString = await nodeFs.promises.readFile(upgradeConfigFilePath, "utf8");
	const upgradeConfigObject = JSON.parse(upgradeConfigJsonString);
	const upgradeCosmicSignatureGameReportJsonString = await nodeFs.promises.readFile(upgradeConfigObject.reportFilePath, "utf8");
	const upgradeCosmicSignatureGameReportObject = JSON.parse(upgradeCosmicSignatureGameReportJsonString);
	hre.config.etherscan.apiKey = vars.get(`etherScanApiKey_${hre.network.name}`);

	console.info("%s", `${nodeOs.EOL}Registering ${upgradeConfigObject.newCosmicSignatureGameContractName} implementation.`);
	await hre.run("verify:verify", {
		address: upgradeCosmicSignatureGameReportObject.newCosmicSignatureGameImplementationAddress,
		// constructorArguments: [],
	});

	// // [Comment-202607156]
	// // Registering the new `PrizesWalletV2` deployed near Comment-202607153.
	// // *** Before running this, edit the hardcoded addresses.
	// // [/Comment-202607156]
	// {
	// 	// *** Remember to provide this value.
	// 	const cosmicSignatureGameProxyAddress = "0x0000000000000000000000000000000000000000";
	// 
	// 	// *** Remember to provide this value.
	// 	// Take it from the upgrade-cosmic-signature-game task console output.
	// 	const newPrizesWalletAddress = "0x0000000000000000000000000000000000000000";
	// 
	// 	console.info("%s", `${nodeOs.EOL}Registering PrizesWalletV2.`);
	// 	await hre.run("verify:verify", {
	// 		address: newPrizesWalletAddress,
	// 		constructorArguments: [cosmicSignatureGameProxyAddress,],
	// 	});
	// }

	console.info("%s", `${nodeOs.EOL}Done.`);
})
	.addParam("upgradeconfigfilepath", "Upgrade configuration file (JSON) path");
