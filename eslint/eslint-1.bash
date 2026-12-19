#!/usr/bin/bash

# Comment-202506016 relates.
# todo-1 Remember to run this script.

function main()
{
	local -i outcomeCodeBitMask_=0
	# clear

	# [Comment-202505307]
	# These file names exist in multiple places.
	# [/Comment-202505307]
	local -r esLintReportFileName_=eslint-1-report.txt
	local -r esLintPrevReportFileName_=eslint-1-report.bak.txt

	if [[ -e "${esLintReportFileName_}" || -L "${esLintReportFileName_}" ]] && ! mv -f "${esLintReportFileName_}" "${esLintPrevReportFileName_}" ; then
		read -r -n 1 -s -p 'Error 202505319. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	if ! cd -- .. ; then
		read -r -n 1 -s -p 'Error 202506011. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# Comment-202612285 applies.
	if ! exec >> "eslint/${esLintReportFileName_}" ; then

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
