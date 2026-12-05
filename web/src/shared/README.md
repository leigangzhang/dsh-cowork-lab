# 共享控件（从 dsh-cowork 复制）

- 来源：leigangzhang/dsh-cowork `src/client/theme.ts` 与 `src/client/ui/*`，复制自 main `53aab4c`。
- 不改这里的文件；dsh-cowork 那边更新时整目录重新复制，并改上面的 commit。
- lab 不反向依赖 dsh-cowork：迁回时界面代码改成从 dsh-cowork 的同名路径导入即可。
- 新控件先写在 `web/src/panel/` 里，定稿后随界面一起迁回，再由 dsh-cowork 决定是否提升为共享控件。
