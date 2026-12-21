#!/usr/bin/env bash

function main()
{
	clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local slitherFolderPath_="${HOME}/My-Documents/Computers/Software/Development/202511/Technologies/Blockchains/Ethereum/Tools/Hardhat/Prototyping/Hardhat-3-Ethers-Mocha-Template-Project/.venv/bin/"
	if [[ ! -d "${slitherFolderPath_}" ]] ; then
		slitherFolderPath_=
	fi
	readonly slitherFolderPath_
	local -r slitherCommand_="${slitherFolderPath_}slither-check-upgradeability"

	local -i -r -x HARDHAT_MODE_CODE=1

	if ! "${slitherCommand_}" . --hardhat-artifacts-directory artifacts/production \
		CosmicSignatureGame --new-contract-name CosmicSignatureGameOpenBid ; then
		read -r -n 1 -s -p 'Error. slither-check-upgradeability failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
