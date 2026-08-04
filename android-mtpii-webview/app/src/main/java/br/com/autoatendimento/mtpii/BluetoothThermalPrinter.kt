package br.com.autoatendimento.mtpii

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.text.Normalizer
import java.util.UUID

data class PrintResult(
    val success: Boolean,
    val message: String,
)

data class ReceiptItem(
    val nome: String,
    val quantidade: Int,
    val preco: Double,
    val subtotal: Double,
)

data class ReceiptPayload(
    val orderId: String,
    val customer: String,
    val payment: String,
    val changeFor: Double?,
    val deliveryType: String,
    val mesa: String,
    val observations: String,
    val locationUrl: String,
    val total: Double,
    val address: Map<String, String>,
    val items: List<ReceiptItem>,
    val receiptText: String,
)

class BluetoothThermalPrinter(private val context: Context) {
    private val adapter: BluetoothAdapter? = BluetoothAdapter.getDefaultAdapter()
    @Volatile
    private var printerAddress: String = ""

    fun setPrinterAddress(address: String) {
        printerAddress = address.trim()
    }

    fun printReceiptJson(json: String): PrintResult {
        val payload = try {
            parsePayload(json)
        } catch (error: Exception) {
            return PrintResult(false, "Falha ao ler o pedido: ${error.message ?: "JSON inválido"}")
        }

        return printPayload(payload)
    }

    fun printTestReceipt(): PrintResult {
        val payload = ReceiptPayload(
            orderId = "TESTE",
            customer = "Cliente de teste",
            payment = "Pix",
            changeFor = null,
            deliveryType = "delivery",
            mesa = "",
            observations = "Impressão de teste da MTP-II",
            locationUrl = "",
            total = 15.0,
            address = emptyMap(),
            items = listOf(
                ReceiptItem("Misto Quente", 1, 15.0, 15.0)
            ),
            receiptText = buildReceiptText(
                orderId = "TESTE",
                customer = "Cliente de teste",
                payment = "Pix",
                deliveryType = "delivery",
                mesa = "",
                observations = "Impressão de teste da MTP-II",
                locationUrl = "",
                total = 15.0,
                address = emptyMap(),
                items = listOf(
                    ReceiptItem("Misto Quente", 1, 15.0, 15.0)
                ),
                changeFor = null
            ),
        )

        return printPayload(payload)
    }

    fun close() {
        // Sockets are opened per job, so there is nothing persistent to close here.
    }

    private fun printPayload(payload: ReceiptPayload): PrintResult {
        val target = printerAddress
        if (target.isBlank()) {
            return PrintResult(false, "Informe o MAC da MTP-II no app.")
        }

        if (!hasBluetoothPermission()) {
            return PrintResult(false, "Conceda BLUETOOTH_CONNECT no Android.")
        }

        val text = payload.receiptText.ifBlank {
            buildReceiptText(
                orderId = payload.orderId,
                customer = payload.customer,
                payment = payload.payment,
                deliveryType = payload.deliveryType,
                mesa = payload.mesa,
                observations = payload.observations,
                locationUrl = payload.locationUrl,
                total = payload.total,
                address = payload.address,
                items = payload.items,
                changeFor = payload.changeFor,
            )
        }

        val socket = openSocket(target)
            ?: return PrintResult(false, "Não foi possível conectar à MTP-II.")

        return try {
            socket.outputStream.use { output ->
                output.write(buildEscPosBytes(text))
                output.flush()
            }
            socket.close()
            PrintResult(true, "Pedido enviado para a MTP-II.")
        } catch (error: IOException) {
            try {
                socket.close()
            } catch (_: IOException) {
            }
            PrintResult(false, "Falha ao imprimir: ${error.message ?: "erro desconhecido"}")
        }
    }

    private fun hasBluetoothPermission(): Boolean {
        return if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            true
        } else {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        }
    }

    private fun openSocket(macAddress: String): BluetoothSocket? {
        val bluetoothAdapter = adapter ?: return null
        if (!bluetoothAdapter.isEnabled) return null

        return try {
            val device: BluetoothDevice = bluetoothAdapter.getRemoteDevice(macAddress)
            bluetoothAdapter.cancelDiscovery()
            device.createRfcommSocketToServiceRecord(SPP_UUID).apply {
                connect()
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun parsePayload(json: String): ReceiptPayload {
        val raw = JSONObject(json)
        val items = raw.optJSONArray("items").toReceiptItems()
        val address = raw.optJSONObject("address").toStringMap()

        return ReceiptPayload(
            orderId = raw.opt("orderId")?.toString().orEmpty(),
            customer = raw.optString("customer", "Cliente"),
            payment = raw.optString("payment", ""),
            changeFor = if (raw.isNull("changeFor")) null else raw.optDouble("changeFor"),
            deliveryType = raw.optString("deliveryType", "delivery"),
            mesa = raw.opt("mesa")?.toString().orEmpty(),
            observations = raw.optString("observations", ""),
            locationUrl = raw.optString("locationUrl", ""),
            total = raw.optDouble("total", 0.0),
            address = address,
            items = items,
            receiptText = raw.optString("receiptText", ""),
        )
    }

    private fun buildEscPosBytes(text: String): ByteArray {
        val output = ByteArrayOutputStream()
        output.write(byteArrayOf(0x1B, 0x40)) // Initialize printer
        output.write(byteArrayOf(0x1B, 0x61, 0x00)) // Left align
        output.write(normalizePrintableText(text).toByteArray(Charsets.US_ASCII))
        output.write("\n\n\n".toByteArray(Charsets.US_ASCII))
        return output.toByteArray()
    }

    private fun buildReceiptText(
        orderId: String,
        customer: String,
        payment: String,
        deliveryType: String,
        mesa: String,
        observations: String,
        locationUrl: String,
        total: Double,
        address: Map<String, String>,
        items: List<ReceiptItem>,
        changeFor: Double?,
    ): String {
        val deliveryLabel = if (deliveryType == "retirada") "Retirada no local" else "Delivery"
        val lines = mutableListOf<String>()
        lines += "AUTO ATENDIMENTO"
        lines += "COMANDA TERMICA"
        if (mesa.isNotBlank()) lines += "MESA $mesa"
        lines += "Cliente: $customer"
        lines += "Pagamento: $payment"
        lines += "Entrega: $deliveryLabel"
        if (changeFor != null) lines += "Troco para: ${money(changeFor)}"
        if (observations.isNotBlank()) lines += "Obs: $observations"
        if (address.values.any { it.isNotBlank() }) {
            lines += "Endereco:"
            address["rua"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            address["numero"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            address["bairro"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            address["complemento"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            address["referencia"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
        }
        lines += "Itens:"
        items.forEach { item ->
            lines += "${item.nome} x${item.quantidade} - ${money(item.subtotal)}"
        }
        lines += "Total: ${money(total)}"
        if (orderId.isNotBlank()) lines += "Pedido #$orderId"
        if (locationUrl.isNotBlank()) lines += "Localizacao: $locationUrl"
        return lines.joinToString("\n")
    }

    private fun normalizePrintableText(text: String): String {
        val normalized = Normalizer.normalize(text, Normalizer.Form.NFD)
            .replace("\\p{Mn}+".toRegex(), "")
        return normalized
            .replace("—", "-")
            .replace("–", "-")
            .replace("•", "*")
            .replace("“", "\"")
            .replace("”", "\"")
            .replace("’", "'")
            .replace("\r\n", "\n")
            .replace('\r', '\n')
    }

    private fun money(value: Double): String {
        return "R$ " + String.format(java.util.Locale("pt", "BR"), "%.2f", value)
    }

    private fun JSONArray?.toReceiptItems(): List<ReceiptItem> {
        if (this == null) return emptyList()
        val result = mutableListOf<ReceiptItem>()
        for (index in 0 until length()) {
            val item = optJSONObject(index) ?: continue
            val quantity = item.optInt("quantidade", item.optInt("qty", 0))
            val price = item.optDouble("preco", 0.0)
            val subtotal = item.optDouble("subtotal", price * quantity)
            result += ReceiptItem(
                nome = item.optString("nome", "Item"),
                quantidade = quantity,
                preco = price,
                subtotal = subtotal,
            )
        }
        return result
    }

    private fun JSONObject?.toStringMap(): Map<String, String> {
        if (this == null) return emptyMap()
        val keys = keys()
        val result = linkedMapOf<String, String>()
        while (keys.hasNext()) {
            val key = keys.next()
            result[key] = optString(key, "")
        }
        return result
    }

    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }
}
