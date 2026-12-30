// #region

"use strict";

// #endregion
// #region

const nodeFs = require("node:fs");

// Comment-202409255 relates.
const {
	HARDHAT_MODE_CODE,
	ENABLE_HARDHAT_PREPROCESSOR,
	ENABLE_ASSERTS,
	ENABLE_SMTCHECKER,
	parseBooleanEnvironmentVariable,
} = require("./src/Helpers.js");

// #endregion
// #region

// [Comment-202503272]
// The use of different folders prevents a rebuild of some Solidity sources
// when using a different combination of environment variables.
// [/Comment-202503272]
// [Comment-202503302]
// A similar folder name exists in multiple places.
// [/Comment-202503302]
const solidityCompilationCacheSubFolderName =
	ENABLE_HARDHAT_PREPROCESSOR ?
	`debug-${ENABLE_ASSERTS}-${ENABLE_SMTCHECKER > 0}` :
	"production";

// #endregion
// #region

// [Comment-202409011]
// Issue. Hardhat would automatically install `solc-js`, but `solc-js` terminates with an error when SMTChecker is enabled.
// It could be a `solc-js` bug.
// todo-3 Check if they have now fixed it.
// So you must install the binary `solc` of a particular version and we must tell Hardhat to use it.
//
// To install `solc`, use the `solc-select` tool.
// It's documented at https://github.com/crytic/solc-select .
// Install it:
//    `pip3 install solc-select`
// Install and switch to a particular `solc` version:
//    `solc-select use 0.8.39 --always-install`
// It's OK if afterwards you switch to a different version. As long as the given version remains installed, we will find and use it.
//
// To run `solc` with SMTChecker enabled, you might have to install the `z3` package.
//    `sudo apt install z3`
//
// Note that Hardhat will not necessarily validate `solc` of what version it's executing,
// so it's your responsibility to correctly configure all the relevant parameters that reference this comment.
// [/Comment-202409011]

// Comment-202409011 applies.
// todo-1 Periodically check out known Solidity compiler bugs at https://docs.soliditylang.org/en/latest/bugs.html .
// [ToDo-202409098-2]
// When changing this, remember to revisit the configuration near Comment-202411136, Comment-202408026, Comment-202408025.
// [/ToDo-202409098-2]
const solidityVersion = "0.8.39";

// Comment-202409011 applies.
// [Comment-202411136]
// Hardhat docs says that this is used as extra information in the build-info files, but other than that is not important.
// To find out this value, execute:
//    `solc --version`
// Make sure you are executing the executable pointed at by the `solidityCompilerPath` variable.
// We log it near Comment-202411143.
//
// Note that the binary `solc` long version looks like "0.8.XX+commit.1234abcd.Linux.g++".
// Problem is that's too long for EtherScan. It dislikes the ".Linux.g++" suffix.
// The supported versions listed at https://etherscan.io/solcversions contain no suffixes.
// `solc-js` is said to report its version without the suffix.
// So we must do the same here.
// [/Comment-202411136]
const solidityCompilerLongVersion = solidityVersion + "+commit.ce47f2c8";

// Comment-202409011 applies.
// Comment-202411136 relates.
let solidityCompilerPath = `${process.env.HOME}/.solc-select/artifacts/solc-${solidityVersion}/solc-${solidityVersion}`;
if ( ! nodeFs.statSync(solidityCompilerPath, {throwIfNoEntry: false,})?.isFile() ) {
	// Issue. This is unlikely to exist.
	solidityCompilerPath = `${process.env.HOME}/.local/bin/solc`;
}

// #endregion
// #region

if (ENABLE_HARDHAT_PREPROCESSOR) {
	console.warn("%s", "Warning. Hardhat Preprocessor is enabled. Assuming it's intentional.");
	if (ENABLE_SMTCHECKER <= 0 && ( ! ENABLE_ASSERTS )) {
		// [Comment-202409025/]
		console.warn("%s", "Warning. Neither the preprocessing for SMTChecker nor asserts are enabled. Assuming it's intentional.");
	}
	if (ENABLE_SMTCHECKER > 0 && ( ! ENABLE_ASSERTS )) {
		console.warn("%s", "Warning. The preprocessing for SMTChecker is enabled, but asserts are disabled. Is it intentional?");
	}
	if (ENABLE_SMTCHECKER >= 2) {
		console.info("%s", "SMTChecker execution is enabled.");
	}
} else {
	console.warn("%s", "Warning. Hardhat Preprocessor is disabled. Assuming it's intentional.");
}

// [Comment-202411143/]
// Comment-202409011 relates.
// Comment-202411136 relates.
console.warn("%s", `Warning. Make sure \`${solidityCompilerPath}\` version is \`${solidityCompilerLongVersion}\`. Hardhat will not necessarily validate that.`);

// #endregion
// #region

const nodeOs = require("node:os");

// This imports a bunch of Hardhat packages. Don't import them here.
require("@nomicfoundation/hardhat-toolbox");

const { vars, subtask } = require("hardhat/config");
if (ENABLE_HARDHAT_PREPROCESSOR) {
	require("hardhat-preprocessor");
}

// // [Comment-202510064]
// // I feel that we don't need this.
// // ABIs of all contracts are anyway created under the `artifacts` folder on compile.
// // I have deleted the following from the `package.json` file:
// // `"hardhat-abi-exporter": "~2.11.0"`,
// // [/Comment-202510064]
// require("hardhat-abi-exporter");

// // Issue. After I upgraded to Hardhat 2.26.1, this import started to cause all Solidity files recompile
// // on each Hardhat Test task run. So I have commented it out and deleted the following line from `package.json`:
// // `"hardhat-docgen": "~1.3.0"`,
// require("hardhat-docgen");

require("@nomiclabs/hardhat-solhint");
require("hardhat-tracer");

// // It appears that it's unnecessary to include this into `package.json` or import this.
// require("@nomiclabs/hardhat-etherscan");

const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD, } = require("hardhat/builtin-tasks/task-names");
require("@openzeppelin/hardhat-upgrades");

// Comment-202409255 relates.
require("./tasks/src/cosmic-signature-tasks.js");

// #endregion
// #region

const arbitrumOneRpcUrl = "https://arb1.arbitrum.io/rpc";
const forkArbitrumOne = parseBooleanEnvironmentVariable("FORK_ARBITRUM_ONE", false);

// #endregion
// #region

/** @type {boolean | undefined} */
let networkIsMainNet = undefined;

/**
@param {import("hardhat")} hre
*/
function populateNetworkIsMainNetOnce(hre) {
	if (networkIsMainNet !== undefined) {
		return;
	}

	// [Comment-202408313]
	// To be safe, checking if the network is a known testnet. Otherwise we will suspect that it could be a mainnet.
	// [/Comment-202408313]
	switch (hre.network.name) {
		case "hardhat":
		case "hardhat_on_localhost":
		case "sepolia":
		case "arbitrumSepolia":
		case "arbitrumOneFork": {
			networkIsMainNet = false;
			break;
		}
		default: {
			networkIsMainNet = true;
			break;
		}
	}
}

// #endregion
// #region

subtask(
	TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD,
	// eslint-disable-next-line @typescript-eslint/require-await -- Hardhat actions must return a Promise.
	async (args/*, hre, runSuper*/) => {
		if (args.solcVersion == solidityVersion) {
			return {
				compilerPath: solidityCompilerPath,
				isSolcJs: false,
				version: solidityVersion,

				// Comment-202411136 applies.
				longVersion: solidityCompilerLongVersion,
			};
		}
	
		// This point is supposed to be unreachable.
		throw new Error(`Hardhat is trying to use a wrong Solidity compiler version: \`${args.solcVersion}\`.`);

		// // Calling the default implementation.
		// return runSuper();
	}
);

// #endregion
// #region

const solidityLinePreProcessingRegExp = ENABLE_HARDHAT_PREPROCESSOR ? createSolidityLinePreProcessingRegExp() : undefined;

function createSolidityLinePreProcessingRegExp() {
	const regExpPatternPart1 =
		(ENABLE_ASSERTS ? "enable_asserts" : "disable_asserts") +
		"|" +
		((ENABLE_SMTCHECKER > 0) ? "enable_smtchecker" : "disable_smtchecker");
	const regExpPatternPart2 = `\\/\\/[ \\t]*\\#(?:${regExpPatternPart1})(?: |\\b)`;
	const regExpPattern = `^([ \\t]*)${regExpPatternPart2}(?:[ \\t]*${regExpPatternPart2})*`;
	const regExp = new RegExp(regExpPattern, "s");
	return regExp;
}

// #endregion
// #region

/**
@param {import("hardhat")} hre
@param {string} line
*/
function preProcessSolidityLine(hre, line) {
	populateNetworkIsMainNetOnce(hre);
	if (networkIsMainNet) {
		// [Comment-202408261/]
		throw new Error("The network appears to be a mainnet, but you forgot to disable Hardhat Preprocessor.");
	}
	line = line.replace(solidityLinePreProcessingRegExp, "$1");
	return line;
}

// #endregion
// #region

/** @type {import("hardhat/config").HardhatUserConfig} */
const hardhatUserConfig = {
	// #region

	// These paths are relative to the project root folder containing this configuration file.
	paths: {
		// Comment-202503272 relates.
		cache: "./cache/" + solidityCompilationCacheSubFolderName,
		artifacts: "./artifacts/" + solidityCompilationCacheSubFolderName,

		tests: "./test/tests-src",
	},

	// #endregion
	// #region

	solidity: {
		version: solidityVersion,
		settings: {
			// [Comment-202408025]
			// See https://v2.hardhat.org/hardhat-runner/docs/reference/solidity-support
			// [/Comment-202408025]
			// Is this going to become `true` by default in a future Solidity version?
			// As of the 0.8.39, this is `false` by default.
			viaIR: true,

			// [Comment-202408026]
			// By default, this is "paris".
			// See https://v2.hardhat.org/hardhat-runner/docs/config#default-evm-version
			// But we want this to be the latest Arbitrum-compatible.
			// [/Comment-202408026]
			evmVersion: "osaka",

			// Comment-202408025 applies.
			optimizer: {
				enabled: true,

				// By default, this is 200.
				// A big value here can cause excessive inlining, which can results in the Game contract bytecode size
				// exceeding the max allowed limit.
				runs: /* 20_000, */ 400,

				// details: {
				// 	yulDetails: {
				// 		// Hardhat docs at https://v2.hardhat.org/hardhat-runner/docs/reference/solidity-support says that
				// 		// this setting makes Hardhat "work as well as possible".
				// 		// Issue. But it appears to increase contract bytecode size and, possibly, gas use.
				// 		// So we not necessarily need this.
				// 		// Although it could make sense to enable this if Hardhat Preprocessor is enabled.
				// 		optimizerSteps: "u",
				// 	},
				// },
			},

			metadata: {
				// // [Comment-202610032]
				// // This reduces contract bytecode size a little.
				// // This does not make it impossible to verify contracts on EtherScan or ArbiScan.
				// // But this does make it impossible to verify contracts on Sourcify.
				// // Taras actually wants to register the contracts on Sourcify, so I have commented this out.
				// // Comment-202509112 relates.
				// // [/Comment-202610032]
				// appendCBOR: false,

				// // When `appendCBOR` is `false`, this does not affect contract bytecode size.
				// bytecodeHash: "none",
			},

			// // This appears to be a legacy setting.
			// // The latest Hardhat 2.x ignores this.
			// outputSelection: {
			// 	"*": {
			// 		"*": [
			// 			"storageLayout",
			// 			// "ir",
			// 			// "irOptimized",
			// 			// "bytecode",
			// 		],
			// 	},
			// },
		},
	},

	// #endregion
	// #region

	// The `hardhat-preprocessor` package configuration.
	preprocess: {
		eachLine:
			(hre) => (
				{
					// In case Hardhat Preprocessor is disabled, it doesn't matter whether this object exists or changed.
					// In that case, Hardhat will recompile only the modified contracts, which is the normal behavior of Hardhat.
					// Further comments apply if the preprocesor is enabled.
					// Regardless if this object exists or changed, Hardhat will unconditionally execute the preprocesor.
					// As a result, the logic that can lead to an error being thrown near Comment-202408261 is guaranteed to run.
					// If this object doesn't exist or if it changed, Hardhat will recompile all contracts.
					// Otherwise, if the preprocessor generats a different output, Hardhat will recompile only the modified contracts.
					// Note that this configuration is not designed to address the issue described in Comment-202409012.
					settings: {
						// // We don't need these variables here for 2 separate reasons, each of which is sufficient:
						// //    1. We need to recompile only changed preprocessor output.
						// //    2. We use a different `solidityCompilationCacheSubFolderName` for each combination of these variables.
						// //       Comment-202503272 relates.
						// enableAsserts: ENABLE_ASSERTS,
						// enableSmtChecker: ENABLE_SMTCHECKER > 0,
					},

					// // This undocumented parameter appears to make it possible to specify what files to preprocess.
					// // It appears to be unnecessary to configure this.
					// // Comment-202408173 relates.
					// files: "???",

					transform: (line) => (preProcessSolidityLine(hre, line)),
				}
			),
	},

	// #endregion
	// #region //

	// // Comment-202510064 applies.
	// abiExporter: {
	// 	// [Comment-202408024]
	// 	// This folder name exists in multiple places.
	// 	// [/Comment-202408024]
	// 	path: "./abi",
	//
	// 	// runOnCompile: true,
	// 	clear: true,
	// 	flat: true,
	//
	// 	// todo-9 This list is incomplete.
	// 	only: [
	// 		"CosmicSignatureToken",
	// 		"RandomWalkNFT",
	// 		"CosmicSignatureNft",
	// 		"PrizesWalletV2",
	// 		"CharityWallet",
	// 		"CosmicSignatureDao",
	// 		// "CosmicSignatureGameProxy",
	// 	],
	//
	// 	spacing: 2,
	// 	pretty: true,
	// },

	// #endregion
	// #region

	// todo-2 When making changes to the networks, remember to refactor the logic near Comment-202408313.
	networks: {
		hardhat: {
			chainId: 31337,

			// [Comment-202612246]
			// Hardhat Node runs on this network.
			// Run `scripts/hardhat-node-arbitrumOneFork.bash` to start it.
			// Clients connect via `arbitrumOneFork`.
			// Remember about Comment-202612236.
			// [/Comment-202612246]
			forking:
				forkArbitrumOne ?
				{
					// This endpoint provides historical state.
					url: "https://arb-mainnet.g.alchemy.com/v2",

					httpHeaders: { Authorization: `Bearer ${vars.get("althemyTestAppApiKey")}` },

					// [Comment-202612236]
					// Remember to provide an appropriate value here.
					// [/Comment-202612236]
					blockNumber: 535000000,
				} :
				undefined,

			// Comment-202501193 relates and/or applies.
			// We also use this near Comment-202510196.
			initialDate: (HARDHAT_MODE_CODE === 1 && ( ! forkArbitrumOne )) ? "2025-01-01" : undefined,

			// By default, this is `false`.
			// Comment-202501193 relates and/or applies.
			allowBlocksWithSameTimestamp: (HARDHAT_MODE_CODE !== 2) ? false : true,

			allowUnlimitedContractSize: true,

			// [Comment-202507272]
			// Providing a particular value, rather than "auto", improves Hardhat Network performance.
			// By default, this value is taken from `blockGasLimit`.
			// But, as explained in Comment-202510018, the "auto" is not always honored.
			// We also use this near Comment-202508223.
			// Comment-202507252 relates.
			// Comment-202508265 relates and/or applies.
			// [/Comment-202507272]
			// [Comment-202508267]
			// Similar magic numbers exist in multiple places.
			// [/Comment-202508267]
			gas: (HARDHAT_MODE_CODE == 1) ? 30_000_000 : "auto",

			// // [Comment-202509209]
			// // We also use this near Comment-202509185.
			// // [/Comment-202509209]
			// gasMultiplier: 1.0,

			// [Comment-202507252]
			// By default, this is 30_000_000.
			// When automining is disabled and the `gas` parameter is a fraction of this,
			// a bigger value allows to mine many transactions per block with a single "evm_mine".
			// Comment-202507272 relates.
			// Comment-202508265 relates and/or applies.
			// [/Comment-202507252]
			// Comment-202508267 applies.
			blockGasLimit: 10_000 * 30_000_000,

			// // Comment-202505294 relates.
			// initialBaseFeePerGas: 1e9,
			// minGasPrice: 100,

			// [Comment-202501193]
			// When `HARDHAT_MODE_CODE` is 1, this configures to deterministically mine a block
			// when a transaction request arrives.
			// Block timestamp increment is always 1 second and is not configurable, with caveats described in the issue 3.
			// Issue 1. So we cannot easily test adjacent blocks with equal timestamps.
			// 
			// Issue 2.  Hardhat Network advances the next block time to at least the current system time.
			// As a result, if `loadFixture` was already called, after it's called again, the next block time can leap by many seconds
			// from the "latest" block timestamp.
			// If that's undesirable, these are possible options to prevent that.
			// (1) Set the next block time to the "latest" block timestamp plus 1.
			// (2) Mine a dummy block.
			// (3) For a more deterministic behavior, set the next block time to a constant in the future and mine a dummy block,
			//     which we do near Comment-202510198.
			// 
			// Issue 3. Even if the last block timestamp is ahead of the current system time,
			// the next block time will be increased by the number of times the system time reached the beginning of a second
			// since the last block was mined.
			// Calling the "evm_increaseTime" JSON RPC method will add its argument to the above value.
			// Additionally, the next block time will be forced to be bigger than the last one by at least 1,
			// although that functionality can be disabled by the `allowBlocksWithSameTimestamp` parameter.
			// So to increase the chance of deterministic behavior when the current system time is approaching the beginning of a second,
			// we must wait until the next second and then subtract 1 (or more) from the value we are to pass to "evm_increaseTime".
			//
			// Note that a constant `initialDate` parameter does not change the behavior. It only changes the initial block time.
			// System time passage still drives block time increses.
			// [/Comment-202501193]
			mining: {
				// By default, this is `true`.
				auto: (HARDHAT_MODE_CODE === 1) ? true : false,

				// By default, this is 0.
				// In interval mode, approximate Arbitrum One's 250 ms block time on the fork.
				// Comment-202510221 relates.
				interval: (HARDHAT_MODE_CODE === 1) ? 0 : (forkArbitrumOne ? 250 : 100),

				mempool: {
					// By default, this is "priority".
					order: (HARDHAT_MODE_CODE === 1) ? "fifo" : "priority",
				},
			},

			// loggingEnabled: false,
		},
		hardhat_on_localhost: {
			chainId: 31337,
			url: "http://127.0.0.1:8545/",

			// Comment-202509209 applies.
			gasMultiplier: 1.4,
		},
		sepolia: {
			chainId: 11155111,
			url:
				// "http://170.187.142.12:22545/",
				"https://ethereum-sepolia.publicnode.com",

			// Comment-202509209 applies.
			gasMultiplier: 1.4,

			// accounts: ((process.env.SEPOLIA_PRIVATE_KEY ?? "").length > 0) ? [process.env.SEPOLIA_PRIVATE_KEY] : [],
		},
		arbitrumSepolia: {
			chainId: 421614,
			url: "https://sepolia-rollup.arbitrum.io/rpc",

			// Comment-202509209 applies.
			gasMultiplier: 1.4,

			// accounts: ((process.env.ARBITRUM_SEPOLIA_PRIVATE_KEY ?? "").length > 0) ? [process.env.ARBITRUM_SEPOLIA_PRIVATE_KEY] : [],
		},

		// Comment-202612246 relates and/or applies.
		arbitrumOneFork: {
			chainId: 31337,
			url: "http://127.0.0.1:8546/",

			// Comment-202509209 applies.
			gasMultiplier: 1.4,
		},

		arbitrumOne: {
			chainId: 42161,
			url: arbitrumOneRpcUrl,

			// Comment-202509209 applies.
			gasMultiplier: 1.4,

			// accounts: ((process.env.MAINNET_PRIVATE_KEY ?? "").length > 0) ? [process.env.MAINNET_PRIVATE_KEY] : [],
		},
	},

	// #endregion
	// #region

	// Comment-202509112 relates.
	etherscan: {
		// apiKey: process.env.ETHERSCAN_API_KEY,
	},

	// #endregion
	// #region //

	// // [Comment-202509112]
	// // It appears that we can get by without this.
	// // Comment-202610032 relates.
	// // [/Comment-202509112]
	// sourcify: {
	// 	enabled: true,
	// },

	// #endregion
	// #region

	mocha: {
		parallel: true,

		// Issue. OpenZeppelin serializes validation-cache reads. Large worker pools can exhaust its lock retries.
		// This is a quick fix. It only reduces the chance of the error.
		// A better solution would be to give each worker a private copy of the current build's validation cache,
		// as we already do for codebase snapshots (see Comment-202702023).
		// todo-2 To be revisited.
		jobs: Math.max(1, Math.min(4, nodeOs.availableParallelism() - 1)),

		timeout: 18 * 60 * 60 * 1000,

		// Comment-202508265 relates and/or applies.
		require: ["./src/MochaHooks.js",],
	},

	// #endregion
};

// #endregion
// #region

if (ENABLE_SMTCHECKER >= 2) {
	// See https://docs.soliditylang.org/en/latest/using-the-compiler.html#compiler-input-and-output-json-description
	// On that page, find: modelChecker
	hardhatUserConfig.solidity.settings.modelChecker = {
		// [Comment-202409013]
		// If you don't list any contracts here, all contracts under the "contracts" folder tree, except abstract ones, will be analyzed.
		// [Comment-202408173]
		// Hardhat preprocessor always preprocesses all Solidity sources, regardless of what you list here, if anything.
		// [/Comment-202408173]
		// [Comment-202409012]
		// Issue. Previously compiled contracts that don't need a recompile won't be analyzed.
		// Therefore we must force-compile them.
		// [/Comment-202409012]
		// See https://docs.soliditylang.org/en/latest/smtchecker.html#verified-contracts
		// todo-3 This list is incomplete.
		// [/Comment-202409013]
		contracts: {
			// "contracts/production/CosmicSignatureToken.sol": ["CosmicSignatureToken"],
			// "contracts/external/RandomWalkNFT.sol": ["RandomWalkNFT"],
			// "contracts/production/CosmicSignatureNft.sol": ["CosmicSignatureNft"],
			// "contracts/production/DonatedTokenHolder.sol": ["DonatedTokenHolder"],
			// "contracts/production/PrizesWalletV2.sol": ["PrizesWalletV2"],
			// "contracts/production/StakingWalletRandomWalkNft.sol": ["StakingWalletRandomWalkNft"],
			// "contracts/production/StakingWalletCosmicSignatureNft.sol": ["StakingWalletCosmicSignatureNft"],
			// "contracts/production/MarketingWallet.sol": ["MarketingWallet"],
			"contracts/production/CharityWallet.sol": ["CharityWallet"],
			// "contracts/production/CosmicSignatureDao.sol": ["CosmicSignatureDao"],
			// "contracts/production/CosmicSignatureGameV4.sol": ["CosmicSignatureGameV4"],
		},

		// // It appears to be unnecessary to configure this.
		// // See https://docs.soliditylang.org/en/latest/smtchecker.html#division-and-modulo-with-slack-variables
		// divModNoSlacks: ...

		// It appears to be documented that by default, all model checking engines will run, which is probably the best option.
		// Issue. Actually, without this being configured explicitly, no engines appear to run.
		// See https://docs.soliditylang.org/en/latest/smtchecker.html#model-checking-engines
		// See https://docs.soliditylang.org/en/latest/smtchecker.html#bounded-model-checker-bmc
		// See https://docs.soliditylang.org/en/latest/smtchecker.html#constrained-horn-clauses-chc
		engine: "all",

		// [Comment-202502057]
		// When we make an external call like `Contract1(address1).method1()`, SMTChecker will, by default, expect that
		// we are calling into potentially malicious code.
		// This parameter results in SMTChecker assuming that we are calling our own known contract.
		// This implies that for this to work correct we must cast an address to a specific contract, rather than to its interface.
		// We also must avoid low level calls, like `call` or `delegatecall`, which SMTChecker doesn't recognize.
		// See https://docs.soliditylang.org/en/latest/smtchecker.html#trusted-external-calls
		// Comment-202502043 relates.
		// [/Comment-202502057]
		extCalls: "trusted",

		// See https://docs.soliditylang.org/en/latest/smtchecker.html#reported-inferred-inductive-invariants
		invariants: [
			// "contract",
			"reentrancy",
		],

		// // We probably rarely need this.
		// // See https://docs.soliditylang.org/en/latest/smtchecker.html#proved-targets
		// showProvedSafe: true,

		// See https://docs.soliditylang.org/en/latest/smtchecker.html#unproved-targets
		showUnproved: true,

		// See https://docs.soliditylang.org/en/latest/smtchecker.html#unsupported-language-features
		showUnsupported: true,

		// // It appears to be unnecessary to configure this.
		// // See https://docs.soliditylang.org/en/latest/smtchecker.html#smt-and-horn-solvers
		// solvers: ["z3"],

		// By default, SMTChecker won't discover integer overflow and underflow.
		// To enable the discovery of those, list them explicitly, together with whatever others.
		// See https://docs.soliditylang.org/en/latest/smtchecker.html#verification-targets
		targets: [
			"assert",
			"underflow",
			"overflow",
			"divByZero",
			"constantCondition",
			"popEmptyArray",
			"outOfBounds",
			"balance",
			//"default",
		],

		// Milliseconds.
		timeout: 24 * 60 * 60 * 1000,
	};
}

// #endregion
// #region

module.exports = hardhatUserConfig;

// #endregion
