package br.com.autoatendimento.mtpii

enum class PrinterTransport {
    BLUETOOTH,
    USB_OTG,
}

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
