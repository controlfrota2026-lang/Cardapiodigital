package br.com.autoatendimento.mtpii

import android.webkit.JavascriptInterface

class WebAppBridge(
    private val activity: MainActivity,
    private val printer: BluetoothThermalPrinter,
) {
    @JavascriptInterface
    fun printReceipt(json: String) = printPayload(json)

    @JavascriptInterface
    fun printThermalReceipt(json: String) = printPayload(json)

    @JavascriptInterface
    fun imprimirComanda(json: String) = printPayload(json)

    @JavascriptInterface
    fun printOrder(json: String) = printPayload(json)

    @JavascriptInterface
    fun sendPrintJob(json: String) = printPayload(json)

    private fun printPayload(json: String) {
        activity.runOnUiThread {
            activity.findViewById<android.widget.TextView>(R.id.statusView).text = "Enviando para a impressora..."
        }

        Thread {
            val result = printer.printReceiptJson(json)
            activity.runOnUiThread {
                activity.findViewById<android.widget.TextView>(R.id.statusView).text = result.message
            }
        }.start()
    }
}
