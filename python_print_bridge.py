#!/usr/bin/env python3
from __future__ import annotations

import argparse
import ctypes
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from ctypes import wintypes


DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765


class DOC_INFO_1W(ctypes.Structure):
    _fields_ = [
        ("pDocName", wintypes.LPWSTR),
        ("pOutputFile", wintypes.LPWSTR),
        ("pDatatype", wintypes.LPWSTR),
    ]


def load_winspool():
    if os.name != "nt":
        return None

    winspool = ctypes.WinDLL("winspool.drv")
    winspool.OpenPrinterW.argtypes = [wintypes.LPWSTR, ctypes.POINTER(wintypes.HANDLE), wintypes.LPVOID]
    winspool.OpenPrinterW.restype = wintypes.BOOL
    winspool.ClosePrinter.argtypes = [wintypes.HANDLE]
    winspool.ClosePrinter.restype = wintypes.BOOL
    winspool.StartDocPrinterW.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.POINTER(DOC_INFO_1W)]
    winspool.StartDocPrinterW.restype = wintypes.DWORD
    winspool.EndDocPrinter.argtypes = [wintypes.HANDLE]
    winspool.EndDocPrinter.restype = wintypes.BOOL
    winspool.StartPagePrinter.argtypes = [wintypes.HANDLE]
    winspool.StartPagePrinter.restype = wintypes.BOOL
    winspool.EndPagePrinter.argtypes = [wintypes.HANDLE]
    winspool.EndPagePrinter.restype = wintypes.BOOL
    winspool.WritePrinter.argtypes = [wintypes.HANDLE, wintypes.LPVOID, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD)]
    winspool.WritePrinter.restype = wintypes.BOOL
    winspool.GetDefaultPrinterW.argtypes = [wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    winspool.GetDefaultPrinterW.restype = wintypes.BOOL
    return winspool


def get_default_printer_name(winspool) -> str | None:
    if winspool is None:
        return None

    size = wintypes.DWORD(0)
    winspool.GetDefaultPrinterW(None, ctypes.byref(size))
    if size.value == 0:
        return None

    buffer = ctypes.create_unicode_buffer(size.value)
    if not winspool.GetDefaultPrinterW(buffer, ctypes.byref(size)):
        return None

    value = buffer.value.strip()
    return value or None


def resolve_printer_name(explicit: str | None) -> str | None:
    explicit = (explicit or "").strip()
    if explicit:
        return explicit

    env_name = os.getenv("AUTO_ATENDIMENTO_PRINTER_NAME", "").strip()
    if env_name:
        return env_name

    winspool = load_winspool()
    return get_default_printer_name(winspool)


def to_number(value, fallback=0.0):
    try:
        if value in (None, ""):
            return fallback
        return float(str(value).replace(",", "."))
    except Exception:
        return fallback


def money(value) -> str:
    number = to_number(value, 0.0)
    return f"R$ {number:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def build_receipt_text(payload: dict) -> str:
    settings = payload.get("settings") or {}
    title = settings.get("site_nome") or "Auto Atendimento"
    customer = payload.get("customer") or "Cliente"
    payment = payload.get("payment") or ""
    delivery_type = payload.get("deliveryType") or "delivery"
    delivery_label = "Retirada no local" if delivery_type == "retirada" else "Delivery"
    mesa = payload.get("mesa")
    observations = payload.get("observations") or ""
    location_url = payload.get("locationUrl") or ""
    order_id = payload.get("orderId") or ""
    change_for = to_number(payload.get("changeFor"), 0.0)
    address = payload.get("address") or {}
    items = payload.get("items") if isinstance(payload.get("items"), list) else []

    total = to_number(payload.get("total"), 0.0)
    if not total:
        total = sum(to_number(item.get("subtotal"), 0.0) for item in items)

    lines = [
        title,
        "Comanda termica",
    ]

    if mesa not in (None, ""):
        lines.append(f"Mesa {mesa}")

    lines.extend([
        f"Cliente: {customer}",
        f"Pagamento: {payment}",
        f"Entrega: {delivery_label}",
    ])

    if change_for:
        lines.append(f"Troco para: {money(change_for)}")

    if observations:
        lines.append(f"Observacoes: {observations}")

    if address.get("rua") or address.get("bairro") or address.get("referencia"):
        lines.append("Endereco")
        if address.get("rua"):
            rua = address.get("rua")
            if address.get("numero"):
                rua = f"{rua}, {address.get('numero')}"
            lines.append(rua)
        if address.get("bairro"):
            lines.append(str(address.get("bairro")))
        if address.get("complemento"):
            lines.append(str(address.get("complemento")))
        if address.get("referencia"):
            lines.append(str(address.get("referencia")))

    lines.append("Itens")
    for item in items:
        nome = str(item.get("nome") or "Item")
        quantidade = int(to_number(item.get("quantidade") or item.get("qty"), 0))
        subtotal = to_number(item.get("subtotal"), 0.0)
        if not subtotal:
            subtotal = to_number(item.get("preco"), 0.0) * max(quantidade, 0)
        lines.append(f"{nome} x{quantidade} - {money(subtotal)}")

    lines.extend([
        f"Total: {money(total)}",
    ])

    if order_id:
        lines.append(f"Pedido #{order_id}")
    if location_url:
        lines.append(f"Localizacao: {location_url}")

    return "\n".join(lines)


def encode_escpos(text: str) -> bytes:
    for encoding in ("cp850", "cp1252", "latin-1"):
        try:
            return text.encode(encoding, errors="replace")
        except LookupError:
            continue
    return text.encode("ascii", errors="replace")


def build_escpos_bytes(payload: dict) -> bytes:
    text = (payload.get("receiptText") or "").strip() or build_receipt_text(payload)
    lines = [line.rstrip() for line in text.splitlines()]

    data = bytearray()
    data += b"\x1b@"
    data += b"\x1bt\x02"

    for index, line in enumerate(lines):
        if index == 0:
            data += b"\x1ba\x01"
            data += b"\x1bE\x01"
            data += encode_escpos(line.strip() or "Auto Atendimento")
            data += b"\n"
            data += b"\x1bE\x00"
            data += b"\x1ba\x00"
            continue

        data += encode_escpos(line)
        data += b"\n"

    data += b"\n\x1dV\x00"
    return bytes(data)


def print_raw_bytes(printer_name: str, data: bytes) -> None:
    if os.name != "nt":
        raise RuntimeError("This bridge only prints on Windows.")

    winspool = load_winspool()
    if winspool is None:
        raise RuntimeError("Windows spooler is unavailable.")

    handle = wintypes.HANDLE()
    if not winspool.OpenPrinterW(printer_name, ctypes.byref(handle), None):
        raise RuntimeError(f"Could not open printer: {printer_name}")

    doc = DOC_INFO_1W("Auto Atendimento", None, "RAW")
    job_id = winspool.StartDocPrinterW(handle, 1, ctypes.byref(doc))
    if not job_id:
        winspool.ClosePrinter(handle)
        raise RuntimeError("Could not start print job.")

    page_started = False
    try:
        if not winspool.StartPagePrinter(handle):
            raise RuntimeError("Could not start printer page.")
        page_started = True

        buffer = ctypes.create_string_buffer(data)
        written = wintypes.DWORD(0)
        if not winspool.WritePrinter(handle, ctypes.cast(buffer, wintypes.LPVOID), len(data), ctypes.byref(written)):
            raise RuntimeError("Could not write data to printer.")
    finally:
        if page_started:
            try:
                winspool.EndPagePrinter(handle)
            except Exception:
                pass
        try:
            winspool.EndDocPrinter(handle)
        except Exception:
            pass
        try:
            winspool.ClosePrinter(handle)
        except Exception:
            pass


def json_response(handler: BaseHTTPRequestHandler, status: int, payload: dict) -> None:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.end_headers()
    handler.wfile.write(body)


class BridgeHandler(BaseHTTPRequestHandler):
    server_version = "AutoAtendimentoPrintBridge/1.0"

    def log_message(self, format, *args):
        return

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def do_GET(self):
        if self.path not in ("/", "/health"):
            json_response(self, 404, {"ok": False, "error": "Not found"})
            return

        printer_name = resolve_printer_name(None)
        json_response(self, 200, {
            "ok": True,
            "printer": printer_name,
            "message": "Print bridge is running",
        })

    def do_POST(self):
        if self.path != "/print":
            json_response(self, 404, {"ok": False, "error": "Not found"})
            return

        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"

        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            json_response(self, 400, {"ok": False, "error": f"Invalid JSON: {exc}"})
            return

        printer_name = resolve_printer_name(None)
        if not printer_name:
            json_response(self, 500, {
                "ok": False,
                "error": "No printer configured. Set the Windows default printer or AUTO_ATENDIMENTO_PRINTER_NAME.",
            })
            return

        try:
            data = build_escpos_bytes(payload)
            print_raw_bytes(printer_name, data)
        except Exception as exc:
            json_response(self, 500, {"ok": False, "error": str(exc), "printer": printer_name})
            return

        json_response(self, 200, {
            "ok": True,
            "printer": printer_name,
            "bytes": len(data),
        })


def main() -> int:
    parser = argparse.ArgumentParser(description="Local print bridge for Auto Atendimento.")
    parser.add_argument("--host", default=DEFAULT_HOST, help="Host to bind to.")
    parser.add_argument("--port", type=int, default=int(os.getenv("AUTO_ATENDIMENTO_PORT", DEFAULT_PORT)), help="Port to bind to.")
    parser.add_argument("--printer", default=os.getenv("AUTO_ATENDIMENTO_PRINTER_NAME", ""), help="Windows printer name. Defaults to the system default printer.")
    args = parser.parse_args()

    if args.printer:
        os.environ["AUTO_ATENDIMENTO_PRINTER_NAME"] = args.printer

    printer_name = resolve_printer_name(args.printer)
    if not printer_name:
        print("No printer configured. Set the Windows default printer or use --printer.", flush=True)
    else:
        print(f"Using printer: {printer_name}", flush=True)

    server = ThreadingHTTPServer((args.host, args.port), BridgeHandler)
    print(f"Listening on http://{args.host}:{args.port}", flush=True)
    print("POST /print with the receipt payload from the site.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopping.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
