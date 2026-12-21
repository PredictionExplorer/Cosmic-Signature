### Slither Online Docs

https://github.com/crytic/slither

https://github.com/crytic/slither/wiki

https://github.com/crytic/slither/wiki/Usage

### How to Use

Paths and command examples below are relative to the project root folder containing `hardhat.config.js`.

- Make sure Python is already installed.

  ```bash
  python3 --version
  ```

- If necessary, install PIP.\
  Begin with checking that it's not yet installed.

  ```bash
  pip3 --version
  sudo apt install python3-pip
  pip3 --version
  ```

- Install Slither.\
  It would probably be a good idea to install it into a virtual environment (per project), but, to keep it simple, let's install it globally.

  ```bash
  python3 -m pip install slither-analyzer
  ```

- If Slither is already installed, upgrade it to the latest version.

  ```bash
  python3 -m pip install --upgrade slither-analyzer
  ```

- To analyze the current folder, run the following command.

  ```bash
  slither .
  ```

- Or, you can run it in a different folder and specify a project folder in the command line.

  ```bash
  slither path/to/hardhat-project
  ```

- Slither supports a number of command line parameters, some of which the `slither-1.bash` script provides.

- For this project, run `slither/slither-1.bash`.\
  The script writes <!-- Comment-202409112 applies. --> `slither/slither-1-output.md`.

- Open the file in VS Code and press Ctrl+Shift+V to open Markdown Preview. In there, you can click links to navigate to relevant locations in Solidity source files.
