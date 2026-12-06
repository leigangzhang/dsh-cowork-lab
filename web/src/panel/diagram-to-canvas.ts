/**
 * 「转为画布」（P7，协议 1.1.0）：Mermaid 源码 → Excalidraw 场景 JSON。
 * 换算要量文字、要 DOM，所以放在面板里做；核心 convertToCanvas 只收结果、建新的 canvas 工作项。
 * 两个库都懒加载，只有点按钮时才载入。
 */
export async function mermaidToCanvasScene(source: string): Promise<string> {
  const [{ parseMermaidToExcalidraw }, { convertToExcalidrawElements }] = await Promise.all([
    import('@excalidraw/mermaid-to-excalidraw'),
    import('@excalidraw/excalidraw'),
  ])
  const { elements, files } = await parseMermaidToExcalidraw(source, { themeVariables: { fontSize: '16px' } })
  const scene = {
    type: 'excalidraw',
    version: 2,
    source: 'dsh-cowork',
    elements: convertToExcalidrawElements(elements, { regenerateIds: false }),
    appState: {},
    files: files ?? {},
  }
  return JSON.stringify(scene)
}
