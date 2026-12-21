#!/usr/bin/env bash

# Comment-202506016 relates.
# todo-1 Remember to run this script.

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

	# [Comment-202505307]
	# These file names exist in multiple places.
	# [/Comment-202505307]
	local -r esLintReportFilePath_=eslint/eslint-1-report.txt
	local -r esLintPrevReportFilePath_=eslint/eslint-1-report.bak.txt

	if [[ -e "${esLintReportFilePath_}" || -L "${esLintReportFilePath_}" ]] && ! mv -f "${esLintReportFilePath_}" "${esLintPrevReportFilePath_}" ; then
		read -r -n 1 -s -p 'Error 202505319. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# Comment-202612285 applies.
	if ! exec >> "${esLintReportFilePath_}" ; then

		read -r -n 1 -s -p 'Error 202612287. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	npx eslint .
	case "${?}" in
		0) ;;
		1)
			# ESLint reported lint errors.
			# Comment-202612289 applies.
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 2 ))
			;;
		*)
			read -r -n 1 -s -p 'Error. ESLint failed. Press any key to finish.'
			echo 1>&2
			outcomeCodeBitMask_=$(( outcomeCodeBitMask_ | 4 ))
			;;
	esac

	return "${outcomeCodeBitMask_}"
}

main
