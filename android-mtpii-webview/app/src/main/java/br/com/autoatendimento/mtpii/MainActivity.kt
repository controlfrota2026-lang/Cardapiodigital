package br.com.autoatendimento.mtpii

import android.Manifest
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.RadioGroup
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var urlInput: EditText
    private lateinit var macInput: EditText
    private lateinit var usbVendorInput: EditText
    private lateinit var usbProductInput: EditText
    private lateinit var transportGroup: RadioGroup
    private lateinit var statusView: TextView
    private lateinit var bluetoothPrinter: BluetoothThermalPrinter
    private lateinit var usbPrinter: UsbThermalPrinter

    @Volatile
    private var currentTransport: PrinterTransport = PrinterTransport.BLUETOOTH
    private var pendingUsbPrintJson: String? = null

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { updatePermissionStatus() }

    private val usbPermissionReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (ACTION_USB_PERMISSION != intent.action) return

            val device = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(UsbManager.EXTRA_DEVICE)
            }

            val granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
            if (!granted || device == null) {
                updateStatus("Permissão USB negada.")
                pendingUsbPrintJson = null
                return
            }

            val pendingJson = pendingUsbPrintJson
            if (pendingJson.isNullOrBlank()) {
                updateStatus("Permissão USB concedida.")
                return
            }

            pendingUsbPrintJson = null
            printOnUsbThread(pendingJson, "Pedido enviado para a MTP-II via USB OTG.")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bluetoothPrinter = BluetoothThermalPrinter(applicationContext)
        usbPrinter = UsbThermalPrinter(applicationContext)
        bindViews()
        setupWebView()
        registerUsbReceiver()
        loadSavedValues()
        bindActions()
        updatePermissionStatus()
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(usbPermissionReceiver)
        } catch (_: Exception) {
        }
        webView.destroy()
        bluetoothPrinter.close()
        super.onDestroy()
    }

    private fun bindViews() {
        webView = findViewById(R.id.webView)
        urlInput = findViewById(R.id.urlInput)
        macInput = findViewById(R.id.macInput)
        usbVendorInput = findViewById(R.id.usbVendorInput)
        usbProductInput = findViewById(R.id.usbProductInput)
        transportGroup = findViewById(R.id.transportGroup)
        statusView = findViewById(R.id.statusView)
    }

    private fun setupWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowContentAccess = true
            allowFileAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            userAgentString = "${userAgentString} AutoAtendimentoMTPii"
        }

        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {}
        webView.addJavascriptInterface(WebAppBridge(this), "AndroidPrinter")
    }

    private fun registerUsbReceiver() {
        val filter = IntentFilter(ACTION_USB_PERMISSION)
        ContextCompat.registerReceiver(
            this,
            usbPermissionReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
    }

    private fun loadSavedValues() {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val savedUrl = prefs.getString(KEY_URL, DEFAULT_URL).orEmpty()
        val savedMac = prefs.getString(KEY_MAC, "").orEmpty()
        val savedTransport = prefs.getString(KEY_TRANSPORT, PrinterTransport.BLUETOOTH.name).orEmpty()
        val savedVendor = prefs.getString(KEY_USB_VENDOR, "").orEmpty()
        val savedProduct = prefs.getString(KEY_USB_PRODUCT, "").orEmpty()

        currentTransport = if (savedTransport == PrinterTransport.USB_OTG.name) {
            PrinterTransport.USB_OTG
        } else {
            PrinterTransport.BLUETOOTH
        }
        urlInput.setText(savedUrl.ifBlank { DEFAULT_URL })
        macInput.setText(savedMac)
        usbVendorInput.setText(savedVendor)
        usbProductInput.setText(savedProduct)
        transportGroup.check(
            if (savedTransport == PrinterTransport.USB_OTG.name) {
                R.id.transportUsb
            } else {
                R.id.transportBluetooth
            }
        )

        bluetoothPrinter.setPrinterAddress(savedMac)
        usbPrinter.setUsbFilter(savedVendor.toIntOrNull(), savedProduct.toIntOrNull())

        updateStatus(
            when (selectedTransport()) {
                PrinterTransport.USB_OTG -> "Modo USB OTG pronto."
                PrinterTransport.BLUETOOTH -> if (savedMac.isBlank()) {
                    "Defina o MAC da MTP-II e abra o cardápio."
                } else {
                    "Pronto para conectar na MTP-II."
                }
            }
        )
    }

    private fun bindActions() {
        findViewById<Button>(R.id.btnSave).setOnClickListener {
            saveSettings()
        }

        findViewById<Button>(R.id.btnLoad).setOnClickListener {
            saveSettings(keepStatus = true)
            loadWebUrl()
        }

        findViewById<Button>(R.id.btnTestPrint).setOnClickListener {
            saveSettings(keepStatus = true)
            runPrintTest()
        }

        transportGroup.setOnCheckedChangeListener { _, _ ->
            currentTransport = if (transportGroup.checkedRadioButtonId == R.id.transportUsb) {
                PrinterTransport.USB_OTG
            } else {
                PrinterTransport.BLUETOOTH
            }
            saveSettings(keepStatus = true)
            updateTransportHint()
        }
    }

    private fun saveSettings(keepStatus: Boolean = false) {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val nextUrl = normalizeUrl(urlInput.text?.toString().orEmpty())
        val nextMac = macInput.text?.toString().orEmpty().trim()
        val nextVendor = usbVendorInput.text?.toString().orEmpty().trim()
        val nextProduct = usbProductInput.text?.toString().orEmpty().trim()

        prefs.edit()
            .putString(KEY_URL, nextUrl)
            .putString(KEY_MAC, nextMac)
            .putString(KEY_USB_VENDOR, nextVendor)
            .putString(KEY_USB_PRODUCT, nextProduct)
            .putString(KEY_TRANSPORT, currentTransport.name)
            .apply()

        bluetoothPrinter.setPrinterAddress(nextMac)
        usbPrinter.setUsbFilter(nextVendor.toIntOrNull(), nextProduct.toIntOrNull())
        urlInput.setText(nextUrl)

        if (!keepStatus) {
            updateStatus("Configurações salvas.")
        }
    }

    private fun loadWebUrl() {
        val url = normalizeUrl(urlInput.text?.toString().orEmpty())
        if (url.isBlank()) {
            updateStatus("Informe a URL do cardápio.")
            return
        }

        webView.loadUrl(url)
        updateStatus("Carregando $url")
    }

    private fun runPrintTest() {
        when (selectedTransport()) {
            PrinterTransport.BLUETOOTH -> runBluetoothTest()
            PrinterTransport.USB_OTG -> runUsbTest()
        }
    }

    private fun runBluetoothTest() {
        if (!ensureBluetoothPermission()) {
            updateStatus("Conceda a permissão de Bluetooth para imprimir.")
            return
        }

        Thread {
            val result = bluetoothPrinter.printTestReceipt()
            runOnUiThread { updateStatus(result.message) }
        }.start()
    }

    private fun runUsbTest() {
        val device = usbPrinter.findTargetDevice()
        if (device == null) {
            updateStatus("Nenhuma impressora USB OTG compatível foi encontrada.")
            return
        }

        if (!usbPrinter.hasPermission(device)) {
            pendingUsbPrintJson = buildUsbTestPayload()
            requestUsbPermission(device)
            updateStatus("Autorize o USB OTG para imprimir o teste.")
            return
        }

        printOnUsbThread(buildUsbTestPayload(), "Impressão de teste enviada via USB OTG.")
    }

    private fun printOnUsbThread(json: String, successMessage: String) {
        Thread {
            val result = usbPrinter.printReceiptJson(json)
            runOnUiThread {
                updateStatus(if (result.success) successMessage else result.message)
            }
        }.start()
    }

    fun handlePrintJob(json: String) {
        runOnUiThread {
            when (selectedTransport()) {
                PrinterTransport.BLUETOOTH -> printBluetoothJob(json)
                PrinterTransport.USB_OTG -> printUsbJob(json)
            }
        }
    }

    fun handleNativeTestPrint() {
        runOnUiThread {
            runPrintTest()
        }
    }

    private fun printBluetoothJob(json: String) {
        if (!ensureBluetoothPermission()) {
            updateStatus("Conceda a permissão de Bluetooth para imprimir.")
            return
        }

        Thread {
            val result = bluetoothPrinter.printReceiptJson(json)
            runOnUiThread { updateStatus(result.message) }
        }.start()
    }

    private fun printUsbJob(json: String) {
        val device = usbPrinter.findTargetDevice()
        if (device == null) {
            updateStatus("Nenhuma impressora USB OTG compatível foi encontrada.")
            return
        }

        if (!usbPrinter.hasPermission(device)) {
            pendingUsbPrintJson = json
            requestUsbPermission(device)
            updateStatus("Autorize o USB OTG para imprimir o pedido.")
            return
        }

        printOnUsbThread(json, "Pedido enviado para a MTP-II via USB OTG.")
    }

    private fun requestUsbPermission(device: UsbDevice) {
        val intent = Intent(ACTION_USB_PERMISSION).setPackage(packageName)
        val pendingIntent = PendingIntent.getBroadcast(
            this,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE
        )
        usbPrinter.requestPermission(device, pendingIntent)
    }

    private fun ensureBluetoothPermission(): Boolean {
        return if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            true
        } else {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        }
    }

    private fun updatePermissionStatus() {
        if (currentTransport == PrinterTransport.USB_OTG) {
            val current = statusView.text?.toString().orEmpty()
            updateStatus(current.ifBlank { "Modo USB OTG pronto." })
            return
        }

        if (ensureBluetoothPermission()) {
            val current = statusView.text?.toString().orEmpty()
            updateStatus(current.ifBlank { "Permissão Bluetooth OK." })
            return
        }

        permissionLauncher.launch(arrayOf(Manifest.permission.BLUETOOTH_CONNECT))
    }

    private fun updateTransportHint() {
        val message = when (currentTransport) {
            PrinterTransport.BLUETOOTH -> "Modo Bluetooth ativo."
            PrinterTransport.USB_OTG -> "Modo USB OTG ativo."
        }
        updateStatus(message)
    }

    private fun selectedTransport(): PrinterTransport {
        return currentTransport
    }

    private fun buildUsbTestPayload(): String {
        return """
            {
              "orderId": "TESTE",
              "customer": "Cliente de teste",
              "payment": "Pix",
              "changeFor": null,
              "deliveryType": "delivery",
              "mesa": "",
              "observations": "Impressão de teste da MTP-II",
              "locationUrl": "",
              "total": 15.0,
              "address": {},
              "items": [
                {
                  "nome": "Misto Quente",
                  "quantidade": 1,
                  "preco": 15.0,
                  "subtotal": 15.0
                }
              ],
              "receiptText": ""
            }
        """.trimIndent()
    }

    private fun updateStatus(message: String) {
        statusView.text = message
    }

    private fun normalizeUrl(value: String): String {
        val trimmed = value.trim()
        if (trimmed.isBlank()) return DEFAULT_URL
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed
        return "https://$trimmed"
    }

    companion object {
        private const val PREFS_NAME = "auto_atendimento_mtpii"
        private const val KEY_URL = "app_url"
        private const val KEY_MAC = "printer_mac"
        private const val KEY_USB_VENDOR = "usb_vendor_id"
        private const val KEY_USB_PRODUCT = "usb_product_id"
        private const val KEY_TRANSPORT = "printer_transport"
        private const val DEFAULT_URL = "https://seu-projeto.pages.dev/"
        private const val ACTION_USB_PERMISSION = "br.com.autoatendimento.mtpii.USB_PERMISSION"
    }
}
