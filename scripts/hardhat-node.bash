#!/usr/bin/bash

function main()
{
	clear

	local -i -r -x HARDHAT_MODE_CODE=2

	# [Comment-202702021]
	# Providing `hostname` to keep the node local even in Docker, where Hardhat defaults to 0.0.0.0.
	# [/Comment-202702021]
	# if ! npx hardhat node --hostname 127.0.0.1 --verbose ; then
	if ! npx hardhat node --hostname 127.0.0.1 ; then

		read -r -n 1 -s -p 'Error. Hardhat Node failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
