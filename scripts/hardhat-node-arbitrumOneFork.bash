#!/usr/bin/env bash

# Comment-202612246 relates and/or applies.

function main()
{
	clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# Remember to specify the fork block near Comment-202612236.
	local -r -x FORK_ARBITRUM_ONE=true

	local -i -r -x HARDHAT_MODE_CODE=2

	# Comment-202702021 applies.
	if ! npx hardhat node --hostname 127.0.0.1 --port 8546 ; then

		read -r -n 1 -s -p 'Error. Hardhat Node failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
