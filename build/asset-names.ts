// Имена файлов сборки, общие для новой версии и legacy.
//
// Клей onnxruntime-web (ort-wasm-*.mjs) отдаём с расширением .js: браузер грузит его как модуль
// и требует JavaScript-MIME. nginx на проде отдаёт .mjs как application/octet-stream, из-за этого
// динамический import падал и нейросеть не запускалась ни в версии A, ни в B.
export const ortAssetNames = (asset: { names?: string[] }): string =>
  asset.names?.some((n) => n.endsWith(".mjs")) ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]";
