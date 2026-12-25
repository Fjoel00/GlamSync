"""
Exporta el catálogo activo y ordenado (SKUs canónicos <MARCA3><PROD3><PRES3>)
desde Almeriabeauty-Shopify/data/almeriabeauty.db a un JSON local (en datos-privados/, ignorado por Git)
para importarlo en GlamSync de forma limpia y repetible.
"""
import json
import os
import sqlite3
import sys

DEFAULT_DB = r"C:\Users\Usuario\Documents\Almeriabeauty-Shopify\data\almeriabeauty.db"
DEFAULT_OUT = os.path.join(os.path.dirname(__file__), "..", "datos-privados", "shopify-catalog-export.json")

db_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_DB
out_path = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OUT)

if not os.path.exists(db_path):
    print(f"ERROR: No se encontró la base Shopify en {db_path}", file=sys.stderr)
    sys.exit(1)

con = sqlite3.connect(db_path)
con.row_factory = sqlite3.Row
cur = con.cursor()

rows = cur.execute("""
    SELECT
        pr.id_pres AS sku,
        pr.nombre_pres AS name,
        p.id_producto AS product_code,
        p.nombre_producto AS family_name,
        m.id_marca AS brand_code,
        m.nombre_marca AS brand,
        l.id_linea AS line_code,
        l.nombre_linea AS line_name,
        p.tipo_producto AS product_type,
        pr.opcion1_valor AS variant_label,
        pr.opcion2_valor AS format,
        pr.codigo_barras AS barcode,
        pr.precio_pvp AS pvp,
        pr.costo_compra AS cost,
        pr.activo AS pres_active,
        p.activo AS prod_active,
        m.activo AS brand_active
    FROM presentaciones pr
    JOIN productos p ON p.id_producto = pr.id_producto
    JOIN marcas m ON m.id_marca = p.id_marca
    LEFT JOIN lineas l ON l.id_linea = p.id_linea
    ORDER BY m.id_marca, p.id_producto, pr.id_pres
""").fetchall()

def infer_category(line_name, family_name, name):
    text = f"{line_name or ''} {family_name or ''} {name or ''}".upper()
    if any(k in text for k in ("COLOR", "TINTE", "MATIZ", "DECOLOR", "OXID", "OXIGEN")):
        return "Coloración y Técnicos"
    if any(k in text for k in ("STYL", "LACA", "CERA", "GEL", "ESPUMA", "SPRAY", "FIJ")):
        return "Styling y Acabado"
    if any(k in text for k in ("TREAT", "CHAMP", "MASCAR", "ACONDIC", "SERUM", "ACEITE", "KERAT", "AMPOLL", "LOCION")):
        return "Cuidado Capilar"
    if any(k in text for k in ("BARB", "AFEIT", "AFTER SHAVE", "BIGOTE")):
        return "Barbería"
    if any(k in text for k in ("SECAD", "PLANCH", "MAQUIN", "TIJER", "CEPILL", "PEINE", "CAPA", "PINZA", "ACCES")):
        return "Aparatología y Accesorios"
    if any(k in text for k in ("PACK", "KIT", "COFRE", "PROMO")):
        return "Packs y Promociones"
    return "Peluquería Profesional"

items = []
active_count = 0
for r in rows:
    is_active = bool(r["pres_active"] == 1 and r["prod_active"] == 1 and r["brand_active"] == 1)
    if is_active:
        active_count += 1
    items.append({
        "sku": (r["sku"] or "").strip().upper(),
        "name": (r["name"] or r["family_name"] or "").strip(),
        "brand": (r["brand"] or "GENERAL").strip().upper(),
        "brandCode": (r["brand_code"] or "").strip().upper(),
        "line": (r["line_name"] or "").strip() or None,
        "familyName": (r["family_name"] or r["name"] or "").strip(),
        "category": (r["product_type"] or "").strip() or infer_category(r["line_name"], r["family_name"], r["name"]),
        "variantLabel": (r["variant_label"] or "").strip() or None,
        "format": (r["format"] or "").strip() or None,
        "barcode": (r["barcode"] or "").strip() or None,
        "basePrice": float(r["pvp"]) if r["pvp"] and float(r["pvp"]) > 0 else None,
        "costPrice": float(r["cost"]) if r["cost"] and float(r["cost"]) > 0 else None,
        "isActive": is_active,
    })

os.makedirs(os.path.dirname(out_path), exist_ok=True)
with open(out_path, "w", encoding="utf-8") as f:
    json.dump({"source": db_path, "total": len(items), "active": active_count, "items": items}, f, ensure_ascii=False, indent=2)

print(f"Exportado catálogo Shopify: {len(items)} presentaciones totales ({active_count} activas) -> {out_path}")
