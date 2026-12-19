#!/usr/bin/bash

function main()
{
	# clear

	local -i -r -x HARDHAT_MODE_CODE=1
	if ! node generate-random-uint256.js 10 ; then
		read -r -n 1 -s -p 'Error. generate-random-uint256.js failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
