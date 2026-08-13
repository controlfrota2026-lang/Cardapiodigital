package br.com.mharmal.printer

import android.Manifest
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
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
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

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
    @Volatile
    private var orderWatcherRunning = false
    @Volatile
    private var lastSeenOrderId = 0L
    private var pendingUsbPrintJson: String? = null
    private var orderWatcherThread: Thread? = null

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

            updateStatus("Permissão USB concedida.")
            processPendingUsbQueue()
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
        startOrderWatcher()
    }

    override fun onDestroy() {
        stopOrderWatcher()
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
            userAgentString = "${userAgentString} MharmalPrinter"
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
        lastSeenOrderId = prefs.getLong(KEY_LAST_SEEN_ORDER_ID, 0L)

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

        printOnBluetoothThread(buildBluetoothTestPayload(), "Impressão de teste enviada para a MTP-II.")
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

    private fun printOnBluetoothThread(json: String, successMessage: String, onResult: ((PrintResult) -> Unit)? = null) {
        Thread {
            val result = bluetoothPrinter.printReceiptJson(json)
            runOnUiThread {
                updateStatus(if (result.success) successMessage else result.message)
            }
            onResult?.invoke(result)
        }.start()
    }

    private fun printOnUsbThread(json: String, successMessage: String, onResult: ((PrintResult) -> Unit)? = null) {
        Thread {
            val result = usbPrinter.printReceiptJson(json)
            runOnUiThread {
                updateStatus(if (result.success) successMessage else result.message)
            }
            onResult?.invoke(result)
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

        printOnBluetoothThread(json, "Pedido enviado para a MTP-II.") { result ->
            if (result.success) {
                extractOrderIdFromPayload(json)?.let { orderId ->
                    updateOrderStatusInCentral(orderId, "impresso")
                }
            }
        }
    }

    private fun printUsbJob(json: String) {
        val device = usbPrinter.findTargetDevice()
        if (device == null) {
            updateStatus("Nenhuma impressora USB OTG compatível foi encontrada.")
            return
        }

        if (!usbPrinter.hasPermission(device)) {
            enqueuePendingUsbJob(json)
            requestUsbPermission(device)
            updateStatus("Autorize o USB OTG para imprimir o pedido.")
            return
        }

        printOnUsbThread(json, "Pedido enviado para a MTP-II via USB OTG.") { result ->
            if (result.success) {
                extractOrderIdFromPayload(json)?.let { orderId ->
                    updateOrderStatusInCentral(orderId, "impresso")
                }
            }
        }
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
            processPendingUsbQueue()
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

    private fun startOrderWatcher() {
        if (orderWatcherRunning) return

        orderWatcherRunning = true
        updateStatus("Mharmal Printer ativo. Monitorando pedidos novos na central...")
        orderWatcherThread = Thread {
            while (orderWatcherRunning && !Thread.currentThread().isInterrupted) {
                try {
                    pollCentralForNewOrders()
                } catch (_: Exception) {
                    // The bridge keeps running even if a poll fails.
                }

                try {
                    Thread.sleep(ORDER_POLL_INTERVAL_MS)
                } catch (_: InterruptedException) {
                    break
                }
            }
        }.apply {
            isDaemon = true
            start()
        }
    }

    private fun stopOrderWatcher() {
        orderWatcherRunning = false
        orderWatcherThread?.interrupt()
        orderWatcherThread = null
    }

    private fun pollCentralForNewOrders() {
        val endpoint = buildOrdersEndpoint() ?: return
        val payload = fetchOrdersPayload(endpoint) ?: return
        val orders = payload.optJSONArray("pedidos") ?: JSONArray()
        if (orders.length() == 0) return

        if (lastSeenOrderId <= 0L) {
            lastSeenOrderId = (0 until orders.length())
                .mapNotNull { index -> orders.optJSONObject(index)?.optLong("id", 0L) }
                .maxOrNull()
                ?: 0L
            persistLastSeenOrderId()
            return
        }

        val newOrders = mutableListOf<JSONObject>()
        for (index in 0 until orders.length()) {
            val order = orders.optJSONObject(index) ?: continue
            val orderId = order.optLong("id", 0L)
            val status = order.optString("status", "")
            if (orderId > lastSeenOrderId && status == "recebido") {
                newOrders.add(order)
            }
        }

        if (newOrders.isEmpty()) return

        newOrders.sortBy { it.optLong("id", 0L) }
        lastSeenOrderId = newOrders.maxOf { it.optLong("id", 0L) }
        persistLastSeenOrderId()
        cachePendingOrders(newOrders)
        printDetectedOrders(newOrders)

        val summary = newOrders.joinToString(", ") { "#${it.optLong("id", 0L)}" }
        runOnUiThread {
            updateStatus("Pedido novo detectado: $summary. Aguardando impressão.")
        }
    }

    private fun buildOrdersEndpoint(): String? {
        val baseUrl = normalizeUrl(urlInput.text?.toString().orEmpty())
        if (baseUrl.isBlank()) return null

        return try {
            Uri.parse(baseUrl)
                .buildUpon()
                .appendPath("api")
                .appendPath("pedidos")
                .appendQueryParameter("after_id", lastSeenOrderId.toString())
                .build()
                .toString()
        } catch (_: Exception) {
            null
        }
    }

    private fun fetchOrdersPayload(endpoint: String): JSONObject? {
        val connection = try {
            (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 5000
                readTimeout = 5000
                setRequestProperty("Accept", "application/json")
            }
        } catch (_: Exception) {
            return null
        }

        return try {
            val statusCode = connection.responseCode
            if (statusCode !in 200..299) return null

            val body = connection.inputStream.bufferedReader().use { reader ->
                reader.readText()
            }
            JSONObject(body)
        } catch (_: Exception) {
            null
        } finally {
            connection.disconnect()
        }
    }

    private fun printDetectedOrders(orders: List<JSONObject>) {
        if (orders.isEmpty()) return

        Thread {
            for (order in orders) {
                val orderId = order.optLong("id", 0L)
                val payload = order.toString()

                val result = when (selectedTransport()) {
                    PrinterTransport.BLUETOOTH -> bluetoothPrinter.printReceiptJson(payload)
                    PrinterTransport.USB_OTG -> printDetectedUsbOrder(payload, orderId)
                }

                if (!result.success) {
                    runOnUiThread {
                        updateStatus("Falha ao imprimir pedido #$orderId: ${result.message}. O pedido permanece como recebido na central.")
                    }
                    break
                }

                val statusUpdated = updateOrderStatusInCentral(orderId, "impresso")
                if (statusUpdated) {
                    removePendingUsbJob(payload)
                }
                runOnUiThread {
                    updateStatus(
                        if (statusUpdated) {
                            "Pedido #$orderId impresso e marcado como impresso."
                        } else {
                            "Pedido #$orderId impresso, mas não consegui atualizar o status na central."
                        }
                    )
                }
            }
        }.start()
    }

    private fun printDetectedUsbOrder(payload: String, orderId: Long): PrintResult {
        val device = usbPrinter.findTargetDevice()
            ?: return PrintResult(false, "Nenhuma impressora USB OTG compatível foi encontrada.")

        if (!usbPrinter.hasPermission(device)) {
            enqueuePendingUsbJob(payload)
            requestUsbPermission(device)
            runOnUiThread {
                updateStatus("Autorize o USB OTG para imprimir o pedido #$orderId.")
            }
            return PrintResult(false, "Permissão USB pendente.")
        }

        return usbPrinter.printReceiptJson(payload)
    }

    private fun updateOrderStatusInCentral(orderId: Long, status: String): Boolean {
        val endpoint = buildOrdersEndpoint() ?: return false

        val connection = try {
            (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
        } catch (_: Exception) {
            return false
        }

        return try {
            val body = """
                {
                  "id": $orderId,
                  "status": "${status.replace("\"", "\\\"")}"
                }
            """.trimIndent()
            connection.outputStream.use { output ->
                output.write(body.toByteArray(Charsets.UTF_8))
                output.flush()
            }

            val code = connection.responseCode
            code in 200..299
        } catch (_: Exception) {
            false
        } finally {
            connection.disconnect()
        }
    }

    private fun cachePendingOrders(orders: List<JSONObject>) {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val existing = readPendingOrders(prefs)
        existing.addAll(orders.map { it.toString() })
        prefs.edit()
            .putString(KEY_PENDING_ORDERS, JSONArray(existing).toString())
            .apply()
    }

    private fun persistPendingUsbQueue(queue: List<String>) {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_PENDING_ORDERS, JSONArray(queue).toString())
            .apply()
    }

    private fun enqueuePendingUsbJob(payload: String) {
        val queue = readPendingOrders(getSharedPreferences(PREFS_NAME, MODE_PRIVATE))
        if (!queue.contains(payload)) {
            queue.add(payload)
        }
        persistPendingUsbQueue(queue)
        pendingUsbPrintJson = queue.firstOrNull()
    }

    private fun removePendingUsbJob(payload: String) {
        val queue = readPendingOrders(getSharedPreferences(PREFS_NAME, MODE_PRIVATE))
        if (queue.remove(payload)) {
            persistPendingUsbQueue(queue)
        }
        pendingUsbPrintJson = queue.firstOrNull()
    }

    private fun processPendingUsbQueue() {
        if (currentTransport != PrinterTransport.USB_OTG) return

        val device = usbPrinter.findTargetDevice() ?: return
        if (!usbPrinter.hasPermission(device)) return

        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val queue = readPendingOrders(prefs)
        if (queue.isEmpty()) {
            pendingUsbPrintJson = null
            return
        }

        Thread {
            val remaining = queue.toMutableList()
            while (remaining.isNotEmpty()) {
                val payload = remaining.first()
                val result = usbPrinter.printReceiptJson(payload)
                if (!result.success) {
                    pendingUsbPrintJson = payload
                    runOnUiThread {
                        updateStatus("Fila pendente: ${result.message}")
                    }
                    break
                }

                val orderId = extractOrderIdFromPayload(payload)
                if (orderId != null) {
                    val statusUpdated = updateOrderStatusInCentral(orderId, "impresso")
                    if (!statusUpdated) {
                        pendingUsbPrintJson = payload
                        runOnUiThread {
                            updateStatus("Pedido #$orderId impresso, mas não consegui atualizar o status na central.")
                        }
                        break
                    }
                }

                remaining.removeAt(0)
            }

            persistPendingUsbQueue(remaining)
            pendingUsbPrintJson = remaining.firstOrNull()
        }.start()
    }

    private fun readPendingOrders(prefs: android.content.SharedPreferences): MutableList<String> {
        val raw = prefs.getString(KEY_PENDING_ORDERS, "[]").orEmpty()
        val queue = mutableListOf<String>()

        try {
            val array = JSONArray(raw)
            for (index in 0 until array.length()) {
                val item = array.optString(index)
                if (item.isNotBlank()) {
                    queue.add(item)
                }
            }
        } catch (_: Exception) {
            return queue
        }

        return queue
    }

    private fun persistLastSeenOrderId() {
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
            .edit()
            .putLong(KEY_LAST_SEEN_ORDER_ID, lastSeenOrderId)
            .apply()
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

    private fun buildBluetoothTestPayload(): String {
        return buildUsbTestPayload()
    }

    private fun extractOrderIdFromPayload(json: String): Long? {
        return try {
            val payload = JSONObject(json)
            val rawId = payload.opt("orderId") ?: payload.opt("id") ?: return null
            rawId.toString().trim().toLongOrNull()
        } catch (_: Exception) {
            null
        }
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
        private const val KEY_LAST_SEEN_ORDER_ID = "last_seen_order_id"
        private const val KEY_PENDING_ORDERS = "pending_orders_json"
        private const val DEFAULT_URL = "https://seu-projeto.pages.dev/"
        private const val ACTION_USB_PERMISSION = "br.com.mharmal.printer.USB_PERMISSION"
        private const val ORDER_POLL_INTERVAL_MS = 15000L
    }
}
