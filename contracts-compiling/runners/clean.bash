#!/usr/bin/bash

# [Comment-202503282]
# This script uses the same build configurations as `${workspaceFolder}/test/runners/test.bash`.
# Comments there apply.
# [/Comment-202503282]

declare -g -i outcomeCodeBitMask=0

function main()
{
	# clear

	local -i -r -x HARDHAT_MODE_CODE=1

	tryHardhatClean "${1}" true true 0
	tryHardhatClean "${1}" true true 1
	tryHardhatClean "${1}" true false 0
	tryHardhatClean "${1}" false false 0

	return "${outcomeCodeBitMask}"
}

function tryHardhatClean()
{
	if (( outcomeCodeBitMask & 4 )) ; then
		return
	fi

	local -r -x ENABLE_HARDHAT_PREPROCESSOR="${2}"
	local -r -x ENABLE_ASSERTS="${3}"
	local -i -r -x ENABLE_SMTCHECKER="${4}"

	if ! npx hardhat clean ; then
		outcomeCodeBitMask=$(( outcomeCodeBitMask | 4 ))
		if [[ "${1}" == -b ]] ; then
			printf '%s' 'Error. Hardhat Clean failed. We will skip any remaining cleans.' 1>&2
		else
			read -r -n 1 -s -p 'Error. Hardhat Clean failed. We will skip any remaining cleans. Press any key to finish.'
		fi
	fi
	echo 1>&2
}

main "${@}"
