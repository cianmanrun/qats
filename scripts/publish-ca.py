"""Publish a qats CA or TBA with the signed-in GitHub CLI."""
import argparse
import base64
import json
import subprocess
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument("address")
args = parser.parse_args()
address = args.address.strip()
if address.lower() == "tba":
    address = "TBA"
else:
    alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    number = 0
    for char in address:
        if char not in alphabet:
            parser.error("Invalid base58 address")
        number = number * 58 + alphabet.index(char)
    if len(address) - len(address.lstrip("1")) + (number.bit_length() + 7) // 8 != 32:
        parser.error("Expected a 32-byte Solana address")

def github(*args, body=None):
    data = subprocess.check_output(["gh", "api", *args], input=body)
    return json.loads(data)

endpoint = "repos/cianmanrun/qats/contents/ca.json"
old = github(endpoint + "?ref=ca-live")
revision = json.loads(base64.b64decode(old["content"]))["revision"] + 1
record = json.dumps({"ca": address, "revision": revision}).encode() + b"\n"
body = {"branch": "ca-live", "sha": old["sha"], "message": "Update official CA record",
        "content": base64.b64encode(record).decode()}
result = github("--method", "PUT", endpoint, "--input", "-", body=json.dumps(body).encode())
print("Published revision", revision, result["commit"]["sha"], flush=True)
request = urllib.request.Request("https://ntfy.sh/qats-ca-cianmanrun-v1",
                                 data=result["commit"]["sha"].encode(), method="POST")
with urllib.request.urlopen(request, timeout=10) as response:
    print("Refresh notification", response.status)
