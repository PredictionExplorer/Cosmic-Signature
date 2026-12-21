import datetime
import os
from pathlib import Path
import subprocess
import sys
import time
import traceback


def main():
    # Generate unique ID.
    unique_id_number = datetime.datetime.now().strftime('%Y%m%d%H%M%S')

    # Moving to the project root folder containing `hardhat.config.js`.
    try:
        os.chdir(Path(__file__).resolve().parent.parent)
    except OSError as error:
        print(f'Error 202409019. {error}', file=sys.stderr)
        return 4

    # Set environment variables.
    os.environ['HARDHAT_MODE_CODE'] = '1'
    os.environ['ENABLE_HARDHAT_PREPROCESSOR'] = 'true'
    os.environ['ENABLE_ASSERTS'] = 'true'
    os.environ['ENABLE_SMTCHECKER'] = '2'

    # # Run Hardhat clean commands.
    # # Comment-202409012 applies.
    # # But this appears to be unnecessary, given that we are going to force-compile them.
    # if (subprocess.run(['npx', 'hardhat', 'clean']).returncode != 0 or
    #         subprocess.run(['npx', 'hardhat', 'clean', '--global']).returncode != 0):
    #     print('Error 202409015.', file=sys.stderr)
    #     return 4

    # [Comment-202409014]
    # This folder name exists in multiple places.
    # [/Comment-202409014]
    smt_checker_output_folder_name = 'smtchecker/compile-1-output'

    # Create output directory.
    os.makedirs(smt_checker_output_folder_name, exist_ok=True)

    output_file_name = f"{smt_checker_output_folder_name}/{unique_id_number}.txt"
    start_time = time.monotonic()

    # Run Hardhat compile.
    # Comment-202409012 applies.
    with open(output_file_name, 'ab') as output_file:
        result = subprocess.run(
            ['npx', 'hardhat', 'compile', '--force'],
            stdout=output_file,
            stderr=subprocess.STDOUT,
        )

    end_time = time.monotonic()
    print(f"Compilation took {end_time - start_time:.2f} seconds")

    if result.returncode != 0:
        print(f'Error. Hardhat Compile failed. See {output_file_name}.', file=sys.stderr)
        return 4
    return 0


if __name__ == "__main__":
    try:
        exit_code = main()
    except Exception:
        traceback.print_exc()
        exit_code = 4
    sys.exit(exit_code)
