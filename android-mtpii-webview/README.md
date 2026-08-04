# Android MTP-II WebView App

This folder contains an Android app that wraps the web project in a `WebView` and can print thermal receipts to a paired MTP-II printer over Bluetooth Classic or USB OTG.

## What it does

- loads your menu site inside a WebView
- exposes `AndroidPrinter` to the page via `addJavascriptInterface`
- receives the receipt payload as JSON
- sends a simple ESC/POS-compatible ticket to the printer over Bluetooth Classic or USB OTG

## Files to open in Android Studio

- `android-mtpii-webview/settings.gradle.kts`
- `android-mtpii-webview/build.gradle.kts`
- `android-mtpii-webview/app/build.gradle.kts`

## Important setup

- Pair the MTP-II with the Android device in system Bluetooth settings first.
- Put the printer MAC address in the app field.
- Replace the default site URL with your published Pages URL.
- For USB OTG, select `USB OTG` in the app and optionally fill `Vendor ID` and `Product ID`.
- If those fields are blank, the app will try to auto-detect a compatible USB printer interface.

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

- This is a starter project, not a complete Android Studio wrapper with Gradle wrapper files.
- Open it in Android Studio and let the IDE generate or sync the wrapper if needed.
- If you want, the next step can be adding automatic device scanning and a prettier printer picker.
