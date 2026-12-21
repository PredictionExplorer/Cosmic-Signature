#!/usr/bin/env bash

function main()
{
	# Comment-202702022 relates and/or applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"

	if ! python3 -- "${scriptFolderPath_}compile-1.py" ; then
		read -r -n 1 -s -p 'Error. compile-1.py failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
