#!/usr/bin/env bash

# Comment-202503282 applies.

declare -g -i outcomeCodeBitMask=0

function main()
{
	clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}../.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local -i -r -x HARDHAT_MODE_CODE=1

	tryHardhatCompileForce true true 0
	tryHardhatCompileForce true true 1
	tryHardhatCompileForce true false 0
	tryHardhatCompileForce false false 0

	return "${outcomeCodeBitMask}"
}

function tryHardhatCompileForce()
{
	if (( outcomeCodeBitMask & 4 )) ; then
		return
	fi

	local -r -x ENABLE_HARDHAT_PREPROCESSOR="${1}"
	local -r -x ENABLE_ASSERTS="${2}"
	local -i -r -x ENABLE_SMTCHECKER="${3}"

	if ! npx hardhat compile --force ; then
		outcomeCodeBitMask=$(( outcomeCodeBitMask | 4 ))
		read -r -n 1 -s -p 'Error. Hardhat Compile Force failed. We will skip any remaining compiles. Press any key to finish.'
	fi
	echo 1>&2
}

main
