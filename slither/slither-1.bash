#!/usr/bin/env bash

function main()
{
	local -i outcomeCodeBitMask_=0
	clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# [Comment-202409112]
	# This file name exists in multiple places.
	# [/Comment-202409112]
	local -r slitherOutputFilePath_=slither/slither-1-output.md

	if ! gio trash --force "${slitherOutputFilePath_}" ; then
		read -r -n 1 -s -p 'Error 202409118. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local slitherFolderPath_="${HOME}/My-Documents/Computers/Software/Development/202511/Technologies/Blockchains/Ethereum/Tools/Hardhat/Prototyping/Hardhat-3-Ethers-Mocha-Template-Project/.venv/bin/"
	if [[ ! -d "${slitherFolderPath_}" ]] ; then
		slitherFolderPath_=
	fi
	readonly slitherFolderPath_
	local -r slitherCommand_="${slitherFolderPath_}slither"

	local -i -r -x HARDHAT_MODE_CODE=1

	# The Markdown report is one folder below the project root.
	# Comment-202503302 applies.
	"${slitherCommand_}" --filter-paths '/contracts/tests/|/node_modules/' \
		--hardhat-artifacts-directory artifacts/production --show-ignored-findings --markdown-root ../ --checklist . >> "${slitherOutputFilePath_}"

	case "${?}" in
		0) ;;
		255)
			# Slither returns 255 when it reports findings.
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 2 ))
			;;
		*)
			read -r -n 1 -s -p 'Error. Slither failed. Press any key to finish.'
			echo 1>&2
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
			;;
	esac

	# if (( (outcomeCodeBitMask_ & 4) == 0 )) ; then
	# 	if ! sed -i 's/\(](\)\(\w\+\/\)/\1..\/\2/g' "${slitherOutputFilePath_}" ; then
	# 		read -r -n 1 -s -p 'Error 202409117. Press any key to finish.'
	# 		echo 1>&2
	# 		outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
	# 	fi
	# fi

	return "${outcomeCodeBitMask_}"
}

main
