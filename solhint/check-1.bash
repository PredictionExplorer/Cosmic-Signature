#!/usr/bin/env bash

function main()
{
	local -i outcomeCodeBitMask_=0
	# clear

	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# [Comment-202409124]
	# This file name exists in multiple places.
	# [/Comment-202409124]
	local -r solHintOutputFileName_=solhint/check-1-output.txt

	if ! gio trash --force "${solHintOutputFileName_}" ; then
		read -r -n 1 -s -p 'Error 202409125. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# [Comment-202612285/]
	if ! exec >> "${solHintOutputFileName_}" ; then

		read -r -n 1 -s -p 'Error 202612283. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	local -i -r -x HARDHAT_MODE_CODE=1
	npx hardhat check
	case "${?}" in
		0) ;;
		1)
			# Hardhat Check returns 1 when Solhint reports lint errors.
			# [Comment-202612289]
			# The command near Comment-202612285 can return 1 too, so we ran it separately to eliminate the exit code ambiguity.
			# [/Comment-202612289]
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 2 ))
			;;
		*)
			read -r -n 1 -s -p 'Error. Hardhat Check failed. Press any key to finish.'
			echo 1>&2
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
			;;
	esac

	return "${outcomeCodeBitMask_}"
}

main
