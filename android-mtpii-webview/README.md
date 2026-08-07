# Mharmal Printer

This folder contains the `Mharmal Printer` Android app, which wraps the web project in a `WebView`, monitors the central order API, and prints thermal receipts to a paired MTP-II printer over Bluetooth Classic or USB OTG.

## What it does

- loads your menu site inside a WebView
- exposes `AndroidPrinter` to the page via `addJavascriptInterface`
- receives the receipt payload as JSON
- polls the central order API and keeps the next received order queued for printing
- sends a simple ESC/POS-compatible ticket to the printer over Bluetooth Classic or USB OTG

## Files to open in Android Studio

- `android-mtpii-webview/settings.gradle.kts`
- `android-mtpii-webview/build.gradle.kts`
- `android-mtpii-webview/app/build.gradle.kts`
- `android-mtpii-webview/gradlew`
- `android-mtpii-webview/gradlew.bat`

## Important setup

- Pair the MTP-II with the Android device in system Bluetooth settings first.
- Put the printer MAC address in the app field.
- Replace the default site URL with your published Pages URL.
- The app will watch `/api/pedidos` on that same site and detect new `recebido` orders automatically.
- For USB OTG, select `USB OTG` in the app and optionally fill `Vendor ID` and `Product ID`.
- If those fields are blank, the app will try to auto-detect a compatible USB printer interface.
- The wrapper scripts are already in place, but if `gradle-wrapper.jar` is missing, Android Studio will usually recreate it on sync or you can let it generate a fresh wrapper from the IDE.

## Bridge contract

The web app can call any of these methods:

- `AndroidPrinter.printReceipt(json)`
- `AndroidPrinter.printThermalReceipt(json)`
- `AndroidPrinter.imprimirComanda(json)`
- `AndroidPrinter.printOrder(json)`
- `AndroidPrinter.sendPrintJob(json)`

The JSON format is documented in:

- `_auto_atendimento_tmp/docs/android-webview-printing.md`

## Notes

- This project now includes `gradlew`, `gradlew.bat`, and `gradle/wrapper/gradle-wrapper.properties`.
- The only missing wrapper piece in this workspace is `gradle/wrapper/gradle-wrapper.jar`; Android Studio can recreate it on sync if needed.
- If you want, the next step can be adding automatic device scanning and a prettier printer picker.
