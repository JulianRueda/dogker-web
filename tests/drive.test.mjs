// Parser del Word de Drive (scripts/catalogo-drive.mjs) y fotos extra referenciadas.
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { prices, stock, plan, BLOCKS } from "../scripts/catalogo-drive.mjs";

assert.deepStrictEqual(prices(["Precios: S: $29.100; M, L y XL: agotado"]), [{ label: "S", price: 29100 }, { label: "M", out: true }, { label: "L", out: true }, { label: "XL", out: true }]);
assert.deepStrictEqual(prices(["Precios:", "Collar talla S: agotado", "Correa: $42.300"]), [{ label: "Collar talla S", out: true }, { label: "Correa", price: 42300 }]);
assert.deepStrictEqual(prices(["Precio: $37.500"]), [{ label: null, price: 37500 }]);
assert.strictEqual(stock("Comedero Romance - NO DISPONIUBLE"), "out");
assert.deepStrictEqual(stock("Collar Atomic - SOLO DISPONIBLE TALLA S"), ["S"]);
assert.deepStrictEqual(stock("Arnés Honey - DISPONIBLE SOLO TALLA XS, S Y L"), ["XS", "S", "L"]);
assert.deepStrictEqual(stock("Furmipets - Cepillo deslanador - disponible solo S"), ["S"]);
assert.deepStrictEqual(stock("Collar Running - DISPONIBLE TALLA S, L & XL"), ["S", "L", "XL"]);
assert.deepStrictEqual(stock("Pañal postquirúrgico y antimarcas para macho - SOLO DISPONIBLE SOLO TALLA S Y L"), ["S", "L"]);
assert.deepStrictEqual(stock("Correa & Collar Extreme Sólido - DISPONIBLE SOLO CORREA"), ["CORREA"]);
assert.strictEqual(stock("Collar para gatos Minimalista DISPONIBLE SOLO ROSADO"), null);
assert.ok(BLOCKS.length > 120);
assert.ok(!readFileSync(new URL("../supabase/catalogo-drive.txt", import.meta.url), "utf8").match(/porcentaje|margen/i), "el Word público no lleva márgenes");

const live = [{ slug: "collar-running", name: "x", description: "", dimensions: null, is_active: true, product_variants: [
  { size_label: "S (2 cm)", price: 1, sale_price: null, in_stock: true }, { size_label: "M (3 cm)", price: 1, sale_price: null, in_stock: true }] }];
const { sql } = plan(live);
assert.ok(sql.some((s) => /price = 29800/.test(s) && /'S \(2 cm\)'/.test(s)));
assert.ok(sql.some((s) => /in_stock = false/.test(s) && /'M \(3 cm\)'/.test(s)));

for (const m of ["fotos-extra-2.sql", "fotos-finales.sql"].map((f) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8")).join("\n").matchAll(/'\/imagenes\/([^']+)'/g))
  assert.ok(existsSync(new URL(`../public/imagenes/${m[1]}`, import.meta.url)), m[1]);
console.log("drive ok");
