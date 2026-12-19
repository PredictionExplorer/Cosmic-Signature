#!/usr/bin/bash

# Comment-202505289 relates and/or applies.

function main()
{
	clear

	if ! cd -- ../.. ; then
		if [[ "${1}" == -b ]] ; then
			echo 'Error 202505288.' 1>&2
		else
			read -r -n 1 -s -p 'Error 202505288. Press any key to finish.'
			echo 1>&2
		fi
		return 4
	fi

	# # Hardhat docs recommend setting this environment variable.
	# # Although it doesn't necessarily make a difference for our setup, so let's not set it until something starts failing.
	# local -r -x SOLIDITY_COVERAGE=true

	# local -r -x HACK_SUPPORT_BIGINT_TOJSON=true
	local -i -r -x HARDHAT_MODE_CODE=1
	# local -i -r -x LONG_TEST_MODE_CODE=1

	# local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	# local -r -x ENABLE_ASSERTS=true
	# local -i -r -x ENABLE_SMTCHECKER=1

	# if ! npx hardhat coverage --testfiles test/tests-src/CosmicSignatureGameV1-MainPrize.js ; then
	# if ! npx hardhat coverage --testfiles 'test/tests-src/{PrizesWallet-Misc.js,StakingWalletCosmicSignatureNft.js,CosmicSignatureGame-All-Versions-SystemManagement.js,CosmicSignatureGame-All-Versions-BidStatistics.js,CosmicSignatureGameV1-Bidding.js,CosmicSignatureGameV1-MainPrize.js,BidderContract.js,BlockTimeStamps.js}' ; then
	if ! npx hardhat coverage ; then
		if [[ "${1}" == -b ]] ; then
			echo 'Error. Hardhat Coverage failed.' 1>&2
		else
			read -r -n 1 -s -p 'Error. Hardhat Coverage failed. Press any key to finish.'
			echo 1>&2
		fi
		return 4
	fi
}

main "${@}"
