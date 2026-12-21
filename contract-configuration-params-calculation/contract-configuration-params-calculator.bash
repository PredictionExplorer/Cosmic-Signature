#!/usr/bin/env bash

function main()
{
	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	if ! node contract-configuration-params-calculation/contract-configuration-params-calculator.js ; then
		read -r -n 1 -s -p 'Error. contract-configuration-params-calculator.js failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
