/**
 * A small made-up clothing store for browser tests ("Northwind Threads"),
 * served from this computer. It has what a real brand store has: product
 * pages with structured data, and a products.json feed Zero Q can read.
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { photo } from "./photos.mjs";

export const PRODUCTS = [
  { handle: "blue-denim-jacket", title: "Blue denim jacket", type: "Jacket", price: 2499, colour: "Blue", img: "stock-teen-7.jpg" },
  { handle: "black-relaxed-tee", title: "Black relaxed t-shirt", type: "T-shirt", price: 799, colour: "Black", img: "stock-teen-5.jpg" },
  { handle: "tan-ribbed-top", title: "Tan ribbed top", type: "Top", price: 1299, colour: "Beige", img: "stock-teen-1.jpg" },
  { handle: "black-longline-jacket", title: "Black longline jacket", type: "Jacket", price: 2199, colour: "Black", img: "stock-teen-2.jpg" },
  { handle: "tan-knit-sweater", title: "Tan knit sweater", type: "Sweater", price: 1799, colour: "Beige", img: "stock-teen-4.jpg" },
  { handle: "white-lace-top", title: "White lace top", type: "Top", price: 1499, colour: "White", img: "stock-models-9.jpg" },
];

const page = (p, origin) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${p.title} | Northwind Threads</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "Product", name: p.title, image: [`${origin}/img/${p.img}`], brand: { "@type": "Brand", name: "Northwind Threads" }, color: p.colour, description: `${p.type} in ${p.colour.toLowerCase()} cotton. Regular fit.`, aggregateRating: { "@type": "AggregateRating", ratingValue: 4.4, reviewCount: 212 }, offers: { "@type": "Offer", price: p.price, priceCurrency: "INR", availability: "https://schema.org/InStock" } })}</script>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#222}header{padding:18px 32px;border-bottom:1px solid #eee;font-weight:700;letter-spacing:.08em}main{display:grid;grid-template-columns:minmax(0,520px) 1fr;gap:40px;padding:32px;max-width:1100px;margin:0 auto}img{width:100%;border-radius:4px}h1{font-size:28px;margin:0 0 8px}.price{font-size:22px}button{margin-top:20px;padding:14px 28px;border:0;background:#222;color:#fff;font:inherit}</style></head>
<body><header>NORTHWIND THREADS</header><main><img src="/img/${p.img}" alt="${p.title}"><div><h1>${p.title}</h1><div class="price">₹${p.price.toLocaleString("en-IN")}</div><p>${p.type} in ${p.colour.toLowerCase()} cotton. Regular fit. A made-up product for testing.</p><button>Add to bag</button></div></main></body></html>`;

/** Starts the store. Returns its address and a way to stop it. */
export async function startStore() {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const origin = `http://${req.headers.host}`;
    if (url.pathname === "/products.json") {
      const first = (url.searchParams.get("page") ?? "1") === "1";
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ products: first ? PRODUCTS.map((p) => ({ title: p.title, handle: p.handle, vendor: "Northwind Threads", product_type: p.type, tags: [p.colour], body_html: `<p>${p.type} in ${p.colour.toLowerCase()} cotton.</p>`, options: [{ name: "Color", values: [p.colour] }], variants: [{ price: String(p.price), available: true }], images: [{ src: `${origin}/img/${p.img}` }] })) : [] }));
    }
    const img = url.pathname.match(/^\/img\/([\w.-]+\.jpg)$/);
    if (img) { res.writeHead(200, { "content-type": "image/jpeg", "access-control-allow-origin": "*" }); return res.end(readFileSync(photo(img[1]))); }
    const p = PRODUCTS.find((x) => url.pathname === `/products/${x.handle}`);
    if (p) { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(page(p, origin)); }
    res.writeHead(404).end("Not found");
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { origin: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
}
