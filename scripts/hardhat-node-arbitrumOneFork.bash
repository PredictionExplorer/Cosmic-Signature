#!/usr/bin/bash

# Comment-202612246 relates and/or applies.

function main()
{
	'/usr/bin/clear'

	# Remember to specify the fork block near Comment-202612236.
	export FORK_ARBITRUM_ONE='true'

	export HARDHAT_MODE_CODE='2'

	# Comment-202702021 applies.
	'npx' 'hardhat' 'node' '--hostname' '127.0.0.1' '--port' '8546'

	if [ $? -ne 0 ]; then
		read '-r' '-n' '1' '-s' '-p' 'Error. "hardhat node" failed. Press any key to finish.'
		echo 1>&2
	fi
}

main
