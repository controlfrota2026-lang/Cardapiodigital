package br.com.autoatendimento.mtpii

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import java.io.IOException
import java.util.UUID

class BluetoothThermalPrinter(private val context: Context) {
    private val adapter: BluetoothAdapter? = BluetoothAdapter.getDefaultAdapter()
    @Volatile
    private var printerAddress: String = ""

    fun setPrinterAddress(address: String) {
        printerAddress = address.trim()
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
            items = listOf(
                ReceiptItem("Misto Quente", 1, 15.0, 15.0)
            ),
            receiptText = "",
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
            ReceiptCodec.buildReceiptText(payload)
        }

        val socket = openSocket(target)
            ?: return PrintResult(false, "Não foi possível conectar à MTP-II.")

        return try {
            socket.outputStream.use { output ->
                output.write(ReceiptCodec.buildEscPosBytes(text))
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

    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }
}
