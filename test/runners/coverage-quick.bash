#!/usr/bin/env bash

# Measures Solidity coverage using the quick smoke-test profile, which may miss paths exercised by longer runs.

function main()
{
	local -i -r -x LONG_TEST_MODE_CODE=1

	# Comment-202702022 relates and/or applies.
	shopt -s extglob execfail
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	local -r scriptFolderNonEmptyPath_="${scriptFolderPath_:-./}"

	if ! exec -- "${scriptFolderNonEmptyPath_}coverage.bash" "${@}" ; then
		if [[ "${1}" == -b ]] ; then
			echo 'Error. Could not start coverage.bash .' 1>&2
		else
			read -r -n 1 -s -p 'Error. Could not start coverage.bash . Press any key to finish.'
			echo 1>&2
		fi
		return 4
	fi
}

main "${@}"
