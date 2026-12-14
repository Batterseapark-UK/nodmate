import { readFileSync, writeFileSync } from "node:fs";

const brand = JSON.parse(readFileSync(new URL("../brand.json", import.meta.url), "utf8"));
const pkgPath = new URL("../package.json", import.meta.url);
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.name = brand.packageName;
pkg.description = brand.tagline;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

const readmePath = new URL("../README.md", import.meta.url);
const readme = readFileSync(readmePath, "utf8");
const block = `<!-- BRAND:START -->
- Product name: ${brand.productName}
- Package name: ${brand.packageName}
- Tagline: ${brand.tagline}
<!-- BRAND:END -->`;
if (!readme.includes("<!-- BRAND:START -->") || !readme.includes("<!-- BRAND:END -->")) {
  throw new Error("README is missing the BRAND block.");
}
const next = readme
  .replace(/^# .+$/m, `# ${brand.productName}`)
  .replace(/<!-- BRAND:START -->[\s\S]*?<!-- BRAND:END -->/, block);
if (next !== readme) writeFileSync(readmePath, next);

const schemaPath = new URL("../protocol/nodmate.schema.json", import.meta.url);
const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
schema.title = `${brand.productName} snapshot`;
writeFileSync(schemaPath, `${JSON.stringify(schema, null, 2)}\n`);
