"""Read only the Atom and CAP fields used to display official warnings."""
import json
import sys
import xml.etree.ElementTree as ET

ATOM = "{http://www.w3.org/2005/Atom}"
CAP = "{urn:oasis:names:tc:emergency:cap:1.2}"
xml = sys.stdin.buffer.read().decode("utf-8-sig")
if "<!DOCTYPE" in xml or "<!ENTITY" in xml:
    raise ValueError("Unexpected declaration")
root = ET.fromstring(xml)
if root.tag != ATOM + "feed":
    raise ValueError("Expected Atom feed")
atom_fields = {ATOM + key for key in ["id", "title", "summary", "updated"]}
entries = []
for entry in root:
    if entry.tag != ATOM + "entry":
        if entry.tag.endswith("entry") or entry.find(".//" + ATOM + "entry") is not None:
            raise ValueError("Unknown Atom entry namespace")
        continue
    fields = {}
    for node in entry:
        if node.tag.startswith(CAP) or node.tag in atom_fields:
            key = node.tag.split("}")[1]
            if key not in {"polygon", "geocode"}:
                fields[key] = (node.text or "").strip()
    entries.append(fields)
json.dump({"id": root.findtext(ATOM + "id"), "updated": root.findtext(ATOM + "updated"),
           "entries": entries}, sys.stdout)
