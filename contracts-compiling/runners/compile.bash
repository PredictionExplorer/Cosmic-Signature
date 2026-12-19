#!/usr/bin/bash

# Comment-202503282 applies.

declare -g -i outcomeCodeBitMask=0

function main()
{
	clear

	local -i -r -x HARDHAT_MODE_CODE=1

	tryHardhatCompile true true 0
	tryHardhatCompile true true 1
	tryHardhatCompile true false 0
	tryHardhatCompile false false 0

	return "${outcomeCodeBitMask}"
}

function tryHardhatCompile()
{
	if (( outcomeCodeBitMask & 4 )) ; then
		return
	fi

	local -r -x ENABLE_HARDHAT_PREPROCESSOR="${1}"
	local -r -x ENABLE_ASSERTS="${2}"
	local -i -r -x ENABLE_SMTCHECKER="${3}"

	if ! npx hardhat compile ; then
		outcomeCodeBitMask=$(( outcomeCodeBitMask | 4 ))
		read -r -n 1 -s -p 'Error. Hardhat Compile failed. We will skip any remaining compiles. Press any key to finish.'
	fi
	echo 1>&2
}

main
