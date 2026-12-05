/**
 * 尚未实现的规则模块。列在这里的模块，其表格用例以 node:test 的 todo 运行：
 * 失败会在输出里显示（# TODO），但不让 `npm run check` 变红。
 *
 * DSH 补完某个模块的实现后，从这里删掉它；从此它的用例就是硬门禁。
 * 只能删，不能加回去；用例的期望值不能改（见 AGENTS.md）。
 */
export const PENDING_RULES: ReadonlySet<string> = new Set(['scheduler', 'router'])

/** 给 node:test 的 options：模块未实现时标为 todo。 */
export function ruleOptions(module: string): { todo?: string } {
  return PENDING_RULES.has(module) ? { todo: `${module} 尚未实现（tests/rules/pending.ts）` } : {}
}
