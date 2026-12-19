#!/usr/bin/bash

function main()
{
	# Comment-202505307 applies.
	local -r esLintReportFileName_=eslint-1-report.txt
	local -r esLintPrevReportFileName_=eslint-1-report.bak.txt

	if ! code -nd "${esLintPrevReportFileName_}" "${esLintReportFileName_}" ; then
		read -r -n 1 -s -p 'Visual Studio Code failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
