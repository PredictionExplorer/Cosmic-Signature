#!/usr/bin/bash

function main()
{
	if ! node contract-configuration-params-calculator.js ; then
		read -r -n 1 -s -p 'Error. contract-configuration-params-calculator.js failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
