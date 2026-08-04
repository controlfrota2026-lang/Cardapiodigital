package br.com.autoatendimento.mtpii

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.text.Normalizer

object ReceiptCodec {
    fun parsePayload(json: String): ReceiptPayload {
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

    fun buildReceiptText(payload: ReceiptPayload): String {
        val deliveryLabel = if (payload.deliveryType == "retirada") "Retirada no local" else "Delivery"
        val lines = mutableListOf<String>()
        lines += "AUTO ATENDIMENTO"
        lines += "COMANDA TERMICA"
        if (payload.mesa.isNotBlank()) lines += "MESA ${payload.mesa}"
        lines += "Cliente: ${payload.customer}"
        lines += "Pagamento: ${payload.payment}"
        lines += "Entrega: $deliveryLabel"
        if (payload.changeFor != null) lines += "Troco para: ${money(payload.changeFor)}"
        if (payload.observations.isNotBlank()) lines += "Obs: ${payload.observations}"
        if (payload.address.values.any { it.isNotBlank() }) {
            lines += "Endereco:"
            payload.address["rua"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            payload.address["numero"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            payload.address["bairro"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            payload.address["complemento"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
            payload.address["referencia"].orEmpty().takeIf { it.isNotBlank() }?.let { lines += it }
        }
        lines += "Itens:"
        payload.items.forEach { item ->
            lines += "${item.nome} x${item.quantidade} - ${money(item.subtotal)}"
        }
        lines += "Total: ${money(payload.total)}"
        if (payload.orderId.isNotBlank()) lines += "Pedido #${payload.orderId}"
        if (payload.locationUrl.isNotBlank()) lines += "Localizacao: ${payload.locationUrl}"
        return lines.joinToString("\n")
    }

    fun buildEscPosBytes(text: String): ByteArray {
        val output = ByteArrayOutputStream()
        output.write(byteArrayOf(0x1B, 0x40)) // Initialize printer
        output.write(byteArrayOf(0x1B, 0x61, 0x00)) // Left align
        output.write(normalizePrintableText(text).toByteArray(Charsets.US_ASCII))
        output.write("\n\n\n".toByteArray(Charsets.US_ASCII))
        return output.toByteArray()
    }

    private fun money(value: Double): String {
        return "R$ " + String.format(java.util.Locale("pt", "BR"), "%.2f", value)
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
}
