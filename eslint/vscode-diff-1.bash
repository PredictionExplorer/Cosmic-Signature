#!/usr/bin/env bash

function main()
{
	# Comment-202702022 applies.
	shopt -s extglob
	local -r scriptFolderPath_="${BASH_SOURCE[0]%%+([!/])}"
	if ! CDPATH='' cd -P -- "${scriptFolderPath_}.." ; then
		read -r -n 1 -s -p 'Error. Could not cd to the project root folder. Press any key to finish.'
		echo 1>&2
		return 4
	fi

	# Comment-202505307 applies.
	local -r esLintReportFilePath_=eslint/eslint-1-report.txt
	local -r esLintPrevReportFilePath_=eslint/eslint-1-report.bak.txt

	if ! code -nd "${esLintPrevReportFilePath_}" "${esLintReportFilePath_}" ; then
		read -r -n 1 -s -p 'Visual Studio Code failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
