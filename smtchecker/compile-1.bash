#!/usr/bin/bash

function main()
{
	if ! python3 compile-1.py ; then
		read -r -n 1 -s -p 'Error. compile-1.py failed. Press any key to finish.'
		echo 1>&2
		return 4
	fi
}

main
