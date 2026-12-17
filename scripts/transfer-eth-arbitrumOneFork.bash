#!/usr/bin/bash

function main()
{
	if [ "$#" -ne 2 ]; then
		read '-r' '-n' '1' '-s' '-p' "Usage: $0 <destination-address> <amount-in-ETH>"$'\nPress any key to finish.'
		echo 1>&2
		return 2
	fi

	export HARDHAT_MODE_CODE='2'
	export HARDHAT_NETWORK='arbitrumOneFork'
	Signer0Address='0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'

	'node' 'transfer-eth.js' "${Signer0Address}" "$1" "$2"
	if [ $? -ne 0 ]; then
		read '-r' '-n' '1' '-s' '-p' 'Error. `transfer-eth.js` failed. Press any key to finish.'
		echo 1>&2
		return 2
	fi

	# return 0
}

main "$@"
