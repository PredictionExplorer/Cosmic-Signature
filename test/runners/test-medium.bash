#!/usr/bin/env bash

function main()
{
	local -i -r -x LONG_TEST_MODE_CODE=2

	# Comment-202702022 relates and/or applies.
	shopt -s extglob execfail
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	local -r scriptFolderNonEmptyPath_="${scriptFolderPath_:-./}"

	if ! exec -- "${scriptFolderNonEmptyPath_}test.bash" "${@}" ; then
		if [[ "${1}" == -b ]] ; then
			echo 'Error. Could not start test.bash .' 1>&2
		else
			read -r -n 1 -s -p 'Error. Could not start test.bash . Press any key to finish.'
			echo 1>&2
		fi
		return 4
	fi
}

main "${@}"
