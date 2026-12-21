#!/usr/bin/env bash

function main()
{
	# clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}../.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local -i -r -x HARDHAT_MODE_CODE=1
	if ! npx hardhat clean --global ; then
		read -r -n 1 -s -p 'Error. Hardhat Clean Global failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
