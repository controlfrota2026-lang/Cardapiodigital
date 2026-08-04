package br.com.autoatendimento.mtpii

import android.webkit.JavascriptInterface

class WebAppBridge(
    private val activity: MainActivity,
) {
    @JavascriptInterface
    fun printReceipt(json: String) = activity.handlePrintJob(json)

    @JavascriptInterface
    fun printThermalReceipt(json: String) = activity.handlePrintJob(json)

    @JavascriptInterface
    fun imprimirComanda(json: String) = activity.handlePrintJob(json)

    @JavascriptInterface
    fun printOrder(json: String) = activity.handlePrintJob(json)

    @JavascriptInterface
    fun sendPrintJob(json: String) = activity.handlePrintJob(json)

    @JavascriptInterface
    fun testPrint() = activity.handleNativeTestPrint()
}
