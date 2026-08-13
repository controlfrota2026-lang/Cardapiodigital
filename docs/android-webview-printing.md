# Android WebView printing bridge

This project can print thermal receipts from an Android app wrapped around a WebView.

## Recommended bridge contract

Expose one of these JavaScript interface names in Android:

- `AndroidPrinter`
- `AndroidBridge`
- `WebViewBridge`
- `Android`

The web app will try these names in that order.

The bridge method should accept a JSON string:

- `printReceipt(json)`
- `printThermalReceipt(json)`
- `imprimirComanda(json)`
- `printOrder(json)`
- `sendPrintJob(json)`

## Payload shape

The web app sends a JSON object like this:

```json
{
  "app": {
    "name": "Auto Atendimento",
    "platform": "android-webview"
  },
  "orderId": 123,
  "customer": "Cliente",
  "payment": "Pix",
  "changeFor": null,
  "deliveryType": "delivery",
  "mesa": 5,
  "address": {
    "rua": "Rua Exemplo",
    "numero": "123",
    "bairro": "Centro",
    "complemento": "",
    "referencia": ""
  },
  "observations": "",
  "locationUrl": "",
  "total": 32.5,
  "items": [
    {
      "nome": "Misto Quente",
      "quantidade": 1,
      "preco": 15,
      "subtotal": 15
    }
  ],
  "receiptText": "..."
}
```

## Android example

```kotlin
class PrintBridge(
    private val context: Context,
    private val printer: ThermalPrinterService
) {
    @JavascriptInterface
    fun printReceipt(json: String) {
        printer.printJson(json)
    }
}
```

Register the bridge in your `WebView`:

```kotlin
webView.settings.javaScriptEnabled = true
webView.addJavascriptInterface(PrintBridge(this, printer), "AndroidPrinter")
webView.loadUrl("https://your-project.pages.dev")
```

## Permissions

If you print by Bluetooth, request the modern Bluetooth permissions on Android 12+:

- `BLUETOOTH_CONNECT`
- `BLUETOOTH_SCAN`

If you print by USB OTG, use Android USB host APIs.

## Why this works well

- The browser UI stays in the web app.
- Android handles the printer-specific part.
- You keep full control over ESC/POS formatting in Kotlin.

## Notes

- The web app still falls back to browser printing when no Android bridge exists.
- For MTP-II, the native side should send ESC/POS-compatible output.
