# Sudoku Homework 1.1 Design Notes

## 领域对象与职责

### Sudoku
- 位于 `src/domain/index.js`
- 负责持有当前 9x9 数独数据
- 提供核心接口：
  - `getGrid()`：返回当前数独状态的深拷贝
  - `guess({ row, col, value })`：填写或清除指定位置的值
  - `validate()`：校验当前数独，返回是否有效及冲突单元格
  - `clone()`：复制当前对象，支持历史管理
  - `toJSON()` / `toString()`：外部序列化与文本展示
- 该对象负责数据演进，但不直接管理 UI 状态
- 维护初始题目格与当前填写格，支持“固定单元格”逻辑

### Game
- 位于 `src/domain/index.js`
- 负责持有当前 `Sudoku` 和历史状态
- 提供游戏级命令：
  - `guess(...)`
  - `undo()` / `redo()`
  - `canUndo()` / `canRedo()`
  - `toJSON()` / `createGameFromJSON(...)`
- 该对象把对局逻辑与撤销/重做逻辑封装成可复用模块

## Svelte 集成方式

### Store Adapter

`src/node_modules/@sudoku/game.js` 现在用作 Svelte 的领域对象适配层：
- 内部持有 `activeGame`（领域对象）
- 对外暴露可被组件直接调用的方法：
  - `startNew()` / `startCustom()`
  - `guess()`
  - `undo()` / `redo()`
  - `hint()`
- 同时对外暴露响应式状态：
  - `canUndo`
  - `canRedo`

### 响应式视图状态

- 原始题目盘 `grid` 存储起始数独
- 当前盘 `userGrid` 存储当前填写状态
- 这些 store 在 `game` 操作后通过 `syncGameState()` 同步
- Svelte 组件如 `Board` 和 `Keyboard` 继续消费 store，但现在这些 store 的变化来自领域对象

## 回答两个核心问题

1. **Svelte 的响应式机制如何与领域对象协作？**
   - 领域对象本身不是 Svelte store。
   - 我们用 `@sudoku/game.js` 作为适配层：当领域对象变化时，把新的游戏状态写回 `userGrid` store。
   - 这样组件仍然使用 `$userGrid`、`$invalidCells` 等 reactive state，保证界面自动刷新。

2. **View 层如何消费 `Sudoku` / `Game`？**
   - 组件中的用户输入不再直接修改 `userGrid`。
   - 例如键盘输入调用 `guess(row, col, value)`，由领域对象处理后同步到 `userGrid`。
   - 撤销/重做按钮调用 `undo()` / `redo()`。
   - 这样主要流程从 "store 直接修改" 变成 "领域对象处理，再更新 store"。
