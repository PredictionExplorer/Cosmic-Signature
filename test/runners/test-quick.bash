#!/usr/bin/bash

function main()
{
	local -i -r -x LONG_TEST_MODE_CODE=1

	shopt -s execfail
	if ! exec ./test.bash "${@}" ; then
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
