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

	# [Comment-202610239/]
	local -r -x ENABLE_HARDHAT_PREPROCESSOR=true
	local -r -x ENABLE_ASSERTS=true
	local -i -r -x ENABLE_SMTCHECKER=1

	if ! node live-blockchain-testing/src/live-blockchain-tests.js ; then
		read -r -n 1 -s -p 'Error. live-blockchain-tests.js failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
