#!/usr/bin/bash

function main()
{
	if (( "${#}" != 2 )) ; then
		read -r -n 1 -s -p "Usage: ${0} <destination-address> <amount-in-ETH>"$'\nPress any key to finish.'
		echo 1>&2
		return 4
	fi

	local -r signer0Address_=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
	local -i -r -x HARDHAT_MODE_CODE=2
	local -r -x HARDHAT_NETWORK=arbitrumOneFork

	if ! node transfer-eth.js "${signer0Address_}" "${1}" "${2}" ; then
		read -r -n 1 -s -p 'Error. transfer-eth.js failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main "${@}"
