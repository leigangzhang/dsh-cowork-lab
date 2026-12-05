/** 构建时 esbuild 以 text loader 引入 .css（scripts/build.mjs），值是样式表文本。 */
declare module '*.css' {
  const text: string
  export default text
}
