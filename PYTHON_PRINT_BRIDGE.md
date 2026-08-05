# Python print bridge

Use this file if you want to print the orders without Android Studio.

## How it works

- The site sends the receipt payload to `http://127.0.0.1:8765/print`
- The Python bridge prints to the Windows default printer
- If needed, you can override the printer name with `AUTO_ATENDIMENTO_PRINTER_NAME`

## Quick setup

1. Install the MTP-II/PT210/PT200 as a normal Windows printer.
2. Set it as the Windows default printer, or note its exact printer name.
3. Run `start-python-print-bridge.bat`.
4. Open the site and click the print button.

## Optional override

If the printer is not the Windows default printer, start the bridge like this:

```bat
python python_print_bridge.py --printer "NOME EXATO DA IMPRESSORA"
```

Or set the environment variable:

```bat
set AUTO_ATENDIMENTO_PRINTER_NAME=NOME EXATO DA IMPRESSORA
```

## Notes

- The bridge expects a Windows printer queue.
- If your printer only works by Bluetooth inside Android, this Python bridge will not bypass that limitation.
- If the print button does nothing, make sure the bridge window is open and listening on port 8765.
