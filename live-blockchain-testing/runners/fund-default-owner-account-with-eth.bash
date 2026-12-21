#!/usr/bin/env bash

function main()
{
	# clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}../.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local -r signer0Address_=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
	local -i -r -x HARDHAT_MODE_CODE=2
	local -r -x HARDHAT_NETWORK=hardhat_on_localhost

	# Transfer ETH to the owner account generated from the default hardcoded seed.
	# See Comment-202508313.
	local -r ownerAddress_=0x1A7C40ed72789d777abA9692C32de20710E1A29A
	if ! node scripts/transfer-eth.js "${signer0Address_}" "${ownerAddress_}" 0.2 ; then
		read -r -n 1 -s -p 'Error. transfer-eth.js failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
