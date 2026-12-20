"""Contrastar la IPv4 comunicada por el proveedor con interfaces y DNS del servidor."""
import json
import socket
import subprocess
import sys

expected = "85.239.247.55"
interfaces = json.loads(subprocess.check_output(["ip", "-j", "address", "show"]))
addresses = {entry["local"] for item in interfaces for entry in item["addr_info"]}
if expected not in addresses:
    sys.exit("IPv4 ausente de las interfaces. Verificar NAT o proveedor antes de continuar.")
for host in ("theedudev.com", "www.theedudev.com"):
    values = {r[4][0] for r in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    if values != {expected}:
        sys.exit(f"Revisar DNS de {host} antes de continuar.")
    print(host, expected)
print("Comprobación local correcta. Confirmar también A y AAAA por DNS externo.")
