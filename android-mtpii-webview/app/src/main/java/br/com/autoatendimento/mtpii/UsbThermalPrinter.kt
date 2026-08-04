package br.com.autoatendimento.mtpii

import android.content.Context
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import java.io.IOException

class UsbThermalPrinter(private val context: Context) {
    private val usbManager = context.getSystemService(Context.USB_SERVICE) as? UsbManager
    @Volatile
    private var vendorId: Int? = null
    @Volatile
    private var productId: Int? = null

    fun setUsbFilter(vendorId: Int?, productId: Int?) {
        this.vendorId = vendorId
        this.productId = productId
    }

    fun findTargetDevice(): UsbDevice? {
        val manager = usbManager ?: return null
        val devices = manager.deviceList.values

        return devices.firstOrNull { device ->
            matchesFilter(device) && findPrintableEndpoint(device) != null
        }
    }

    fun requestPermission(device: UsbDevice, pendingIntent: android.app.PendingIntent) {
        usbManager?.requestPermission(device, pendingIntent)
    }

    fun hasPermission(device: UsbDevice): Boolean {
        return usbManager?.hasPermission(device) == true
    }

    fun printReceiptJson(json: String): PrintResult {
        val payload = try {
            ReceiptCodec.parsePayload(json)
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
            items = listOf(ReceiptItem("Misto Quente", 1, 15.0, 15.0)),
            receiptText = "",
        )

        return printPayload(payload)
    }

    private fun printPayload(payload: ReceiptPayload): PrintResult {
        val device = findTargetDevice()
            ?: return PrintResult(false, "Nenhuma impressora USB OTG compatível foi encontrada.")

        if (!hasPermission(device)) {
            return PrintResult(false, "Permita o acesso USB OTG no app e tente novamente.")
        }

        val printerInterface = findPrintableInterface(device)
            ?: return PrintResult(false, "A impressora USB não expõe uma interface de impressão.")
        val endpoint = findBulkOutEndpoint(printerInterface)
            ?: return PrintResult(false, "A impressora USB não expõe uma saída bulk.")
        val text = payload.receiptText.ifBlank {
            ReceiptCodec.buildReceiptText(payload)
        }
        val bytes = ReceiptCodec.buildEscPosBytes(text)
        val connection = usbManager?.openDevice(device)
            ?: return PrintResult(false, "Não foi possível abrir a impressora USB.")

        var claimed = false
        return try {
            if (!connection.claimInterface(printerInterface, true)) {
                return PrintResult(false, "Não foi possível assumir a interface USB.")
            }
            claimed = true

            val result = connection.bulkTransfer(endpoint, bytes, bytes.size, TIMEOUT_MS)
            if (result < 0) {
                PrintResult(false, "Falha ao enviar os dados para a impressora USB.")
            } else {
                PrintResult(true, "Pedido enviado para a MTP-II via USB OTG.")
            }
        } catch (error: IOException) {
            PrintResult(false, "Falha ao imprimir via USB: ${error.message ?: "erro desconhecido"}")
        } finally {
            if (claimed) {
                try {
                    connection.releaseInterface(printerInterface)
                } catch (_: Exception) {
                }
            }
            try {
                connection.close()
            } catch (_: IOException) {
            }
        }
    }

    private fun matchesFilter(device: UsbDevice): Boolean {
        val vendorMatches = vendorId == null || vendorId == 0 || device.vendorId == vendorId
        val productMatches = productId == null || productId == 0 || device.productId == productId
        return vendorMatches && productMatches
    }

    private fun findPrintableInterface(device: UsbDevice): UsbInterface? {
        for (index in 0 until device.interfaceCount) {
            val iface = device.getInterface(index)
            if (findBulkOutEndpoint(iface) != null) {
                return iface
            }
        }
        return null
    }

    private fun findPrintableEndpoint(device: UsbDevice): UsbEndpoint? {
        val iface = findPrintableInterface(device) ?: return null
        return findBulkOutEndpoint(iface)
    }

    private fun findBulkOutEndpoint(iface: UsbInterface): UsbEndpoint? {
        for (index in 0 until iface.endpointCount) {
            val endpoint = iface.getEndpoint(index)
            if (endpoint.type == UsbConstants.USB_ENDPOINT_XFER_BULK && endpoint.direction == UsbConstants.USB_DIR_OUT) {
                return endpoint
            }
        }
        return null
    }

    companion object {
        private const val TIMEOUT_MS = 5000
    }
}
