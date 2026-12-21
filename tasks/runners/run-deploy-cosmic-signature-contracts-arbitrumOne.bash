#!/usr/bin/env bash

function main()
{
	local -i outcomeCodeBitMask_=0
	clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}../.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local -i -r -x HARDHAT_MODE_CODE=2
	# local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	# local -r -x ENABLE_ASSERTS=true
	# local -i -r -x ENABLE_SMTCHECKER=1

	# [Comment-202607131]
	# For production deployments, ensuring that Hardhat will not forget to compile any recent contract refactorings
	# and that Hardhat global cache is not corrupt.
	# [/Comment-202607131]
	if ! npx hardhat clean ; then
		outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
		read -r -n 1 -s -p 'Error. Hardhat Clean failed. Press any key to finish.'
	fi
	echo 1>&2
	if (( (outcomeCodeBitMask_ & 4) == 0 )) ; then
		if ! npx hardhat clean --global ; then
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
			read -r -n 1 -s -p 'Error. Hardhat Clean Global failed. Press any key to finish.'
		fi
		echo 1>&2
	fi

	if (( (outcomeCodeBitMask_ & 4) == 0 )) ; then
		if ! npx hardhat deploy-cosmic-signature-contracts \
			--deployconfigfilepath tasks/config/deploy-cosmic-signature-contracts-config-arbitrumOne.json \
			--network arbitrumOne ; then
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
			read -r -n 1 -s -p 'Error. The deploy-cosmic-signature-contracts task failed. Press any key to finish.'
		fi
		echo 1>&2
	fi

	return "${outcomeCodeBitMask_}"
}

main
