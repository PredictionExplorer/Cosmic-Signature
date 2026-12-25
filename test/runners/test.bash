#!/usr/bin/env bash

# Comment-202503282 relates.

declare -g -i outcomeCodeBitMask=0

function main()
{
	clear

	# [Comment-202702022]
	# Keeping the trailing slash, or an empty prefix if we were launched like `bash script.bash` in this script's folder.
	# Ignoring `CDPATH` and following physical folder paths when locating the project root folder.
	# Issue. Launching through a standalone symlink outside the project is unsupported.
	# [/Comment-202702022]
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}../.." ; then
		if [[ "${1}" == -b ]] ; then
			echo 'Error. Could not cd to the project root folder.' 1>&2
		else
			read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
			echo 1>&2
		fi
		return 4
	fi

	# local -i -r -x FORCE_COLOR=0
	# local -r -x NO_COLOR=

	# local -r -x HACK_SUPPORT_BIGINT_TOJSON=true
	local -i -r -x HARDHAT_MODE_CODE=1
	# local -i -r -x LONG_TEST_MODE_CODE=1

	# Preprocessor, asserts, no SMTChecker.
	# Running in this mode first because we enable Hardhat console in this mode.
	tryHardhatTest "${1}" true true 0

	# Preprocessor, asserts, preprocess for SMTChecker, don't run SMTChecker.
	tryHardhatTest "${1}" true true 1

	# Preprocessor, no asserts, no SMTChecker.
	# This combination of arguments generates a warning near Comment-202409025.
	tryHardhatTest "${1}" true false 0

	# No preprocessor.
	# Comment-202408155 relates and/or applies.
	# Comment-202410099 relates and/or applies.
	tryHardhatTest "${1}" false false 0

	return "${outcomeCodeBitMask}"
}

function tryHardhatTest()
{
	if (( outcomeCodeBitMask & 4 )) ; then
		return
	fi

	local -r -x ENABLE_HARDHAT_PREPROCESSOR="${2}"
	local -r -x ENABLE_ASSERTS="${3}"
	local -i -r -x ENABLE_SMTCHECKER="${4}"

	# if ! npx hardhat test --grep '^CosmicSignatureGame-All-Versions-Upgrade ' ; then
	# if ! npx hardhat test --grep '^PrizesWallet-Misc |^StakingWalletCosmicSignatureNft |^CharityWallet ' ; then
	# if ! npx hardhat test --grep '^PrizesWallet-Misc Contract parameter setters$' ; then
	# if ! npx hardhat test --grep '^[^ ]+(?<!-Old) ' ; then
	# if ! npx hardhat test --grep-exclude ' Long-term aggressive bidding behaves correctly$' ; then
	if ! npx hardhat test ; then
		if [[ "${1}" == -b ]] ; then
			echo 'Error. Hardhat Test failed. We will skip any remaining tests.' 1>&2
		else
			read -r -n 1 -s -p 'Error. Hardhat Test failed. We will skip any remaining tests. Press any key to finish.'
			echo 1>&2
		fi
		outcomeCodeBitMask=$(( outcomeCodeBitMask | 4 ))
	fi
}

main "${@}"
