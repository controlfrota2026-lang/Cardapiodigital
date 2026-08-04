package br.com.autoatendimento.mtpii

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var urlInput: EditText
    private lateinit var macInput: EditText
    private lateinit var statusView: TextView
    private lateinit var printer: BluetoothThermalPrinter

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { updatePermissionStatus() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        printer = BluetoothThermalPrinter(applicationContext)
        bindViews()
        setupWebView()
        loadSavedValues()
        bindActions()
        updatePermissionStatus()
    }

    override fun onDestroy() {
        webView.destroy()
        printer.close()
        super.onDestroy()
    }

    private fun bindViews() {
        webView = findViewById(R.id.webView)
        urlInput = findViewById(R.id.urlInput)
        macInput = findViewById(R.id.macInput)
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
        webView.addJavascriptInterface(WebAppBridge(this, printer), "AndroidPrinter")
    }

    private fun loadSavedValues() {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val savedUrl = prefs.getString(KEY_URL, DEFAULT_URL).orEmpty()
        val savedMac = prefs.getString(KEY_MAC, "").orEmpty()

        urlInput.setText(savedUrl.ifBlank { DEFAULT_URL })
        macInput.setText(savedMac)
        printer.setPrinterAddress(savedMac)
        updateStatus(
            if (savedMac.isBlank()) {
                "Defina o MAC da MTP-II e abra o cardápio."
            } else {
                "Pronto para conectar na MTP-II."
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
    }

    private fun saveSettings(keepStatus: Boolean = false) {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val nextUrl = normalizeUrl(urlInput.text?.toString().orEmpty())
        val nextMac = macInput.text?.toString().orEmpty().trim()

        prefs.edit()
            .putString(KEY_URL, nextUrl)
            .putString(KEY_MAC, nextMac)
            .apply()

        printer.setPrinterAddress(nextMac)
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
        updateStatus("Carregando ${url}")
    }

    private fun runPrintTest() {
        if (!ensureBluetoothPermission()) {
            updateStatus("Conceda a permissão de Bluetooth para imprimir.")
            return
        }

        Thread {
            val result = printer.printTestReceipt()
            runOnUiThread {
                updateStatus(result.message)
            }
        }.start()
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
        if (ensureBluetoothPermission()) {
            val current = statusView.text?.toString().orEmpty()
            updateStatus(current.ifBlank { "Permissão Bluetooth OK." })
            return
        }

        permissionLauncher.launch(arrayOf(Manifest.permission.BLUETOOTH_CONNECT))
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
        private const val DEFAULT_URL = "https://seu-projeto.pages.dev/"
    }
}
