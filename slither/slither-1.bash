#!/usr/bin/bash

function main()
{
	local -i outcomeCodeBitMask_=0
	clear

	# [Comment-202409112]
	# This file name exists in multiple places.
	# [/Comment-202409112]
	local -r slitherOutputFileName_=slither-1-output.md

	if ! gio trash --force "${slitherOutputFileName_}" ; then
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

	# Comment-202503302 applies.
	"${slitherCommand_}" --filter-paths '/contracts/tests/|/node_modules/' \
		--hardhat-artifacts-directory artifacts/production --show-ignored-findings --checklist .. >> "${slitherOutputFileName_}"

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
	# 	if ! sed -i 's/\(](\)\(\w\+\/\)/\1..\/\2/g' "${slitherOutputFileName_}" ; then
	# 		read -r -n 1 -s -p 'Error 202409117. Press any key to finish.'
	# 		echo 1>&2
	# 		outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
	# 	fi
	# fi

	return "${outcomeCodeBitMask_}"
}

main
