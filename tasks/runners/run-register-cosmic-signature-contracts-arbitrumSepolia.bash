#!/usr/bin/env bash

# [Comment-202511024]
# Multiple similar scripts exist.
# Issue. The other script was deleted from `live-blockchain-testing/` under the project root folder.
# Comment-202612114 relates.
# [/Comment-202511024]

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

	local -i -r -x HARDHAT_MODE_CODE=2
	local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	local -r -x ENABLE_ASSERTS=true
	local -i -r -x ENABLE_SMTCHECKER=1

	if ! npx hardhat register-cosmic-signature-contracts \
		--deployconfigfilepath tasks/config/deploy-cosmic-signature-contracts-config-arbitrumSepolia.json \
		--network arbitrumSepolia ; then
		read -r -n 1 -s -p 'Error. The register-cosmic-signature-contracts task failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
	echo 1>&2
}

main
