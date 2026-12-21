#!/usr/bin/env bash

# Pass the solc process ID as an argument.
# Before running this script, check the value of `ramMaxLimit_`.

function main()
{
	local -i -r ramMaxLimit_=$(( 64 * 1024 * 1024 * 1024 ))

	if (( "${#}" != 1 )) || [[ ! "${1}" =~ ^[0-9]+$ ]] ; then
		read -r -n 1 -s -p "Usage: ${0} <solc-process-id>"$'\nPress any key to finish.'
		echo 1>&2
		return 4
	fi

	prlimit --pid "${1}" --as="${ramMaxLimit_}"
	local -i -r prlimitExitCode_="${?}"
	if (( prlimitExitCode_ != 0 )) ; then
		read -r -n 1 -s -p "Error. prlimit exited with ${prlimitExitCode_}. Press any key to finish."
		echo 1>&2
		return 4
	fi
}

main "${@}"
