#!/usr/bin/bash

function main()
{
	# clear

	local -i -r -x HARDHAT_MODE_CODE=1
	if ! npx hardhat clean --global ; then
		read -r -n 1 -s -p 'Error. Hardhat Clean Global failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
