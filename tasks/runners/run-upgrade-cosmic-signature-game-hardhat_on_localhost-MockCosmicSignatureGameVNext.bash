#!/usr/bin/env bash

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

	if ! npx hardhat upgrade-cosmic-signature-game \
		--upgradeconfigfilepath tasks/config/upgrade-cosmic-signature-game-config-hardhat_on_localhost-MockCosmicSignatureGameVNext.json \
		--network hardhat_on_localhost ; then
		read -r -n 1 -s -p 'Error. The upgrade-cosmic-signature-game task failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
	echo 1>&2
}

main
