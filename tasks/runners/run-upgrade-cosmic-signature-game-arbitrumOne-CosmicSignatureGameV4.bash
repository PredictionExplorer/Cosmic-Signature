#!/usr/bin/bash

function main()
{
	local -i outcomeCodeBitMask_=0
	clear

	local -i -r -x HARDHAT_MODE_CODE=2
	# local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	# local -r -x ENABLE_ASSERTS=true
	# local -i -r -x ENABLE_SMTCHECKER=1

	# Comment-202607131 applies.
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
		if ! npx hardhat upgrade-cosmic-signature-game \
			--upgradeconfigfilepath ../config/upgrade-cosmic-signature-game-config-arbitrumOne-CosmicSignatureGameV4.json \
			--network arbitrumOne ; then
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
			read -r -n 1 -s -p 'Error. The upgrade-cosmic-signature-game task failed. Press any key to finish.'
		fi
		echo 1>&2
	fi

	return "${outcomeCodeBitMask_}"
}

main
