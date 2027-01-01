// The runner Bash scripts switch to the project root folder before invoking Hardhat.
// Relative paths in task arguments and JSON files, as well as OpenZeppelin's default
// `.openzeppelin/` folder for public networks, depend on this working folder.

"use strict";

const nodeOs = require("node:os");
const nodePath = require("node:path");
const nodeFs = require("node:fs");
const { vars, task, types } = require("hardhat/config");

// Comment-202409255 relates.
const { secureLoadJsonFromFile, secureCreateWallet, waitForTransactionReceipt, safeErc1967GetChangedImplementationAddress } = require("../../src/Helpers.js");

// Comment-202409255 relates.
const { deployContractsAdvanced, /*setRoundActivationTimeIfNeeded,*/ } = require("../../src/ContractDeploymentHelpers.js");

task("deploy-cosmic-signature-contracts", "Deploys Cosmic Signature contracts to a blockchain", async (
	/** @type {{deployconfigfilepath: string, allowprintsecrets: boolean}} */
	args,
	hre
) => {
	console.info("%s", `${nodeOs.EOL}deploy-cosmic-signature-contracts task is running.${nodeOs.EOL}`);
	const deployConfigObject = await secureLoadJsonFromFile(args.deployconfigfilepath);
	if (deployConfigObject.deployerPrivateKey.length <= 0) {
		// [Comment-202610253]
		// Issue. This comment is no longer referenced anywhere. It used to be referenced in a now deleted file
		// under `live-blockchain-testing/` in the project root folder.
		// Comment-202612114 relates.
		// [/Comment-202610253]
		deployConfigObject.deployerPrivateKey = vars.get(`deployerPrivateKey_${hre.network.name}`);
	}
	{
		console.info("%s", "Using configuration:");
		let deployerPrivateKey;
		if ( ! args.allowprintsecrets ) {
			deployerPrivateKey = deployConfigObject.deployerPrivateKey;
			deployConfigObject.deployerPrivateKey = "******";
		}
		console.info("%o%s", deployConfigObject, nodeOs.EOL);
		if ( ! args.allowprintsecrets ) {
			deployConfigObject.deployerPrivateKey = deployerPrivateKey;
		}
	}
	if (nodeFs.existsSync(deployConfigObject.reportFilePath)) {
		throw new Error(`${deployConfigObject.reportFilePath} already exists.`);
	}
	const deployerSigner = secureCreateWallet(deployConfigObject.deployerPrivateKey);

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
	await saveReport(deployConfigObject.reportFilePath, reportObject);
	console.info("%s", `Report saved to ${deployConfigObject.reportFilePath} .${nodeOs.EOL}`);

	if (deployConfigObject.donateEthToCosmicSignatureGame) {
		const ethDonationAmountInEthAsString = deployConfigObject.ethDonationToCosmicSignatureGameAmountInEth.toFixed(18);
		const ethDonationAmountInWei = hre.ethers.parseEther(ethDonationAmountInEthAsString);
		await waitForTransactionReceipt(contracts.cosmicSignatureGameProxy.donateEth({value: ethDonationAmountInWei,}));
		console.info("%s", `Donated ${ethDonationAmountInEthAsString} ETH to the ${deployConfigObject.cosmicSignatureGameContractName} proxy contract.${nodeOs.EOL}`);
	}

	console.info("%s", `deploy-cosmic-signature-contracts task is done.${nodeOs.EOL}`);
})
	.addParam("deployconfigfilepath", "Deployment configuration file (JSON) path")
	.addOptionalParam("allowprintsecrets", "Show secrets, like private keys, in the printed output", false, types.boolean);

task("register-cosmic-signature-contracts", "Verifies and registers deployed Cosmic Signature contracts", async (
	/** @type {{deployconfigfilepath: string}} */
	args,
	hre
) => {
	const deployConfigObject = await secureLoadJsonFromFile(args.deployconfigfilepath);
	const deployCosmicSignatureContractsReportObject = await secureLoadJsonFromFile(deployConfigObject.reportFilePath);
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

task("upgrade-cosmic-signature-game", "Upgrades the CosmicSignatureGame contract to a new version", async (
	/** @type {{upgradeconfigfilepath: string}} */
	args,
	hre
) => {
	console.info();
	const upgradeConfigObject = await secureLoadJsonFromFile(args.upgradeconfigfilepath);
	if (nodeFs.existsSync(upgradeConfigObject.reportFilePath)) {
		throw new Error(`${upgradeConfigObject.reportFilePath} already exists.`);
	}
	const deployConfigObject = await secureLoadJsonFromFile(upgradeConfigObject.deploymentConfigurationFilePath);
	const deployCosmicSignatureContractsReportObject = await secureLoadJsonFromFile(deployConfigObject.reportFilePath);
	const deployerPrivateKey = deployConfigObject.deployerPrivateKey || vars.get(`deployerPrivateKey_${hre.network.name}`);
	const deployerSigner = secureCreateWallet(deployerPrivateKey);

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
		upgradeProxyOptions.call = {fn: upgradeConfigObject.newInitializerMethodName, args: upgradeConfigObject.newInitializerMethodParams,};
	}

	// [Comment-202606198]
	// This will be different from `deployCosmicSignatureContractsReportObject.cosmicSignatureGameImplementationAddress`
	// if we are upgrading to V3+. It's possible to get this from the previous version deployment or upgrade report,
	// but keeping it simple.
	// [/Comment-202606198]
	const existingCosmicSignatureGameImplementationAddress = await hre.upgrades.erc1967.getImplementationAddress(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress);

	console.info("%s", `Upgrading to ${upgradeConfigObject.newCosmicSignatureGameContractName}.`);
	const newCosmicSignatureGameProxy =
		await hre.upgrades.upgradeProxy(deployCosmicSignatureContractsReportObject.cosmicSignatureGameProxyAddress, newCosmicSignatureGameFactory, upgradeProxyOptions);

	// Comment-202510208 applies.
	const reportObject = {
		newCosmicSignatureGameImplementationAddress:
			await safeErc1967GetChangedImplementationAddress(newCosmicSignatureGameProxy, existingCosmicSignatureGameImplementationAddress),
	};

	await saveReport(upgradeConfigObject.reportFilePath, reportObject);
	console.info("%s", `Done. Report saved to ${upgradeConfigObject.reportFilePath} .${nodeOs.EOL}`);
})
	.addParam("upgradeconfigfilepath", "Upgrade configuration file (JSON) path");

task("register-upgraded-cosmic-signature-game", "Verifies and registers a newly upgraded CosmicSignatureGame contract", async (
	/** @type {{upgradeconfigfilepath: string}} */
	args,
	hre
) => {
	const upgradeConfigObject = await secureLoadJsonFromFile(args.upgradeconfigfilepath);
	const upgradeCosmicSignatureGameReportObject = await secureLoadJsonFromFile(upgradeConfigObject.reportFilePath);
	hre.config.etherscan.apiKey = vars.get(`etherScanApiKey_${hre.network.name}`);

	console.info("%s", `${nodeOs.EOL}Registering ${upgradeConfigObject.newCosmicSignatureGameContractName} implementation.`);
	await hre.run("verify:verify", {
		address: upgradeCosmicSignatureGameReportObject.newCosmicSignatureGameImplementationAddress,
		// constructorArguments: [],
	});

	console.info("%s", `${nodeOs.EOL}Done.`);
})
	.addParam("upgradeconfigfilepath", "Upgrade configuration file (JSON) path");

task("deploy-cosmic-signature-game-v4-companion-contracts", "Deploys the companion contracts for CosmicSignatureGameV4", async (
	/** @type {{deployconfigfilepath: string}} */
	args,
	hre
) => {
	const { deploymentConfigurationFilePath, reportFilePath } = await secureLoadJsonFromFile(args.deployconfigfilepath);
	if (nodeFs.existsSync(reportFilePath)) {
		throw new Error(`${reportFilePath} already exists.`);
	}
	const deployConfigObject = await secureLoadJsonFromFile(deploymentConfigurationFilePath);
	const { cosmicSignatureGameProxyAddress } = await secureLoadJsonFromFile(deployConfigObject.reportFilePath);
	const deployerPrivateKey = deployConfigObject.deployerPrivateKey || vars.get(`deployerPrivateKey_${hre.network.name}`);
	const deployerSigner = secureCreateWallet(deployerPrivateKey);

	await hre.run("compile");

	// [Comment-202607153]
	// Deploying `PrizesWalletV2` for the existing proxy. The V4 upgrade will point the proxy at it.
	// For the first main prize claim with asserts enabled, Comment-202610038 applies.
	// Comment-202607156 relates.
	// [/Comment-202607153]
	console.info("%s", `${nodeOs.EOL}Deploying PrizesWalletV2.`);
	const prizesWalletFactory = await hre.ethers.getContractFactory("PrizesWalletV2", deployerSigner);
	const prizesWallet = await prizesWalletFactory.deploy(cosmicSignatureGameProxyAddress);
	await prizesWallet.waitForDeployment();
	const prizesWalletAddress = await prizesWallet.getAddress();
	console.info(/*"%s",*/ "PrizesWalletV2 address:", prizesWalletAddress);

	await saveReport(reportFilePath, { prizesWalletAddress });
	console.info("%s", `Report saved to ${reportFilePath} .`);
})
	.addParam("deployconfigfilepath", "V4 companion contracts deployment configuration file (JSON) path");

task("register-cosmic-signature-game-v4-companion-contracts", "Verifies and registers the companion contracts for CosmicSignatureGameV4", async (
	/** @type {{deployconfigfilepath: string}} */
	args,
	hre
) => {
	const { deploymentConfigurationFilePath, reportFilePath } = await secureLoadJsonFromFile(args.deployconfigfilepath);
	const deployConfigObject = await secureLoadJsonFromFile(deploymentConfigurationFilePath);
	const { cosmicSignatureGameProxyAddress } = await secureLoadJsonFromFile(deployConfigObject.reportFilePath);
	const { prizesWalletAddress } = await secureLoadJsonFromFile(reportFilePath);
	hre.config.etherscan.apiKey = vars.get(`etherScanApiKey_${hre.network.name}`);

	// [Comment-202607156]
	// Using the same proxy address passed to the `PrizesWalletV2` constructor near Comment-202607153.
	// [/Comment-202607156]
	console.info("%s", `${nodeOs.EOL}Registering PrizesWalletV2.`);
	await hre.run("verify:verify", {
		address: prizesWalletAddress,
		constructorArguments: [cosmicSignatureGameProxyAddress,],
	});

	console.info("%s", `${nodeOs.EOL}Done.`);
})
	.addParam("deployconfigfilepath", "V4 companion contracts deployment configuration file (JSON) path");

/**
@param {string} reportFilePath
@param {object} reportObject
*/
async function saveReport(reportFilePath, reportObject) {
	const reportJsonString = JSON.stringify(reportObject, null, 3);
	try {
		await nodeFs.promises.mkdir(nodePath.dirname(reportFilePath), {recursive: true,});
		await nodeFs.promises.writeFile(reportFilePath, reportJsonString, {flag: "wx",});
	} catch (errorObject) {
		console.info("%s", "Report:");
		console.info("%s", reportJsonString);
		console.error();
		throw errorObject;
	}
}
