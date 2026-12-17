#!/usr/bin/bash

function main()
{
	'/usr/bin/clear'

	export HARDHAT_MODE_CODE='2'

	# [Comment-202702021]
	# Providing `hostname` to keep the node local even in Docker, where Hardhat defaults to 0.0.0.0.
	# [/Comment-202702021]
	# 'npx' 'hardhat' 'node' '--hostname' '127.0.0.1' '--verbose'
	'npx' 'hardhat' 'node' '--hostname' '127.0.0.1'

	if [ $? -ne 0 ]; then
		read '-r' '-n' '1' '-s' '-p' 'Error. "hardhat node" failed. Press any key to finish.'
		echo 1>&2
	fi
}

main
