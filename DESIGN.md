# DESIGN.md — Homework 1.1

## 概述

本次作业在 HW1 领域对象的基础上，通过 **Store Adapter 模式**将 `Sudoku` / `Game` 领域对象真正接入 Svelte 3 的响应式游戏流程。

---

## A. 领域对象如何被消费

### 1. View 层直接消费的是什么？

View 层（`.svelte` 组件）**不直接消费** `Game` 或 `Sudoku` 对象。它们消费的是由 Store Adapter 暴露的 **Svelte 可订阅 store**：

- `userGrid`（`writable` store）— 当前用户填写的 9×9 棋盘
- `invalidCells`（`derived` store）— 当前冲突格子的坐标列表
- `canUndo`（`writable` store）— 是否可以撤销
- `canRedo`（`writable` store）— 是否可以重做

这四个 store 均从 `@sudoku/stores/grid.js` 导出。

> 核心思路：Store Adapter（`createUserGrid()`）内部持有一个 `_game: Game` 对象，并在每次状态变更后调用 `syncFromGame()` 将领域对象的最新状态写回 Svelte store，从而驱动 UI 刷新。

### 2. View 层拿到的数据是什么？

| 数据 | 来源 | 使用方 |
|------|------|--------|
| `$userGrid` | `Game → Sudoku.getGrid()` | `Board/index.svelte` 渲染每个格子的值 |
| `$invalidCells` | 由 `$userGrid` 派生 | `Board/index.svelte` 标红冲突格子 |
| `$canUndo` | `Game.canUndo()` | `Actions.svelte` 控制 Undo 按钮的禁用状态 |
| `$canRedo` | `Game.canRedo()` | `Actions.svelte` 控制 Redo 按钮的禁用状态 |
| `$grid` | 原始题目格（不变）| 判断某格是否为初始数字（用于颜色区分）|

### 3. 用户操作如何进入领域对象？

**输入数字（`Keyboard.svelte`）：**

```
用户按键 / 点击数字键
  → handleKeyButton(num)
  → userGrid.set($cursor, num)       // Store Adapter 的 set() 方法
  → _game.guess({ row, col, value }) // 路由到 Game 域对象
  → syncFromGame()                   // 将新 grid 写回 Svelte store
  → Svelte 响应式触发 UI 重渲染
```

**Undo（`Actions.svelte`）：**

```
用户点击 Undo 按钮
  → on:click={userGrid.undo}
  → userGrid.undo()                  // Store Adapter 的 undo() 方法
  → _game.undo()                     // 路由到 Game 域对象
  → syncFromGame()                   // 将上一步的 grid 写回 store
  → Svelte 响应式触发 UI 重渲染
```

**Redo（`Actions.svelte`）：**

```
用户点击 Redo 按钮
  → on:click={userGrid.redo}
  → userGrid.redo()                  // Store Adapter 的 redo() 方法
  → _game.redo()                     // 路由到 Game 域对象
  → syncFromGame()
  → Svelte 响应式触发 UI 重渲染
```

**开始新游戏（`@sudoku/game.js`）：**

```
startNew(difficulty) / startCustom(sencode)
  → grid.generate() / grid.decodeSencode()  // 更新题目 grid store
  → createUserGrid 内部的 grid.subscribe 回调触发
  → 创建新的 Sudoku 和 Game 域对象
  → 初始化 userGrid / canUndo / canRedo store
```

### 4. 领域对象变化后，Svelte 为什么会更新？

领域对象（`_game`）是**普通 JavaScript 对象**，Svelte 无法感知其内部变化。

关键机制是 `syncFromGame()`：

```js
function syncFromGame() {
    userGrid.set(_game.getSudoku().getGrid()); // 显式调用 writable store 的 set()
    canUndo.set(_game.canUndo());
    canRedo.set(_game.canRedo());
}
```

每次领域对象状态发生变化（`guess` / `undo` / `redo`），Store Adapter **主动将新状态赋值给 Svelte writable store**。`userGrid.set(newGrid)` 会通知所有订阅了 `userGrid` 的组件，Svelte 的 `$userGrid` 自动更新，触发对应 `{#each}` 块的重渲染。

---

## B. 响应式机制说明

### 1. 依赖的 Svelte 响应式机制

| 机制 | 使用场景 |
|------|---------|
| `writable` store | `userGrid`、`canUndo`、`canRedo`、`grid` |
| `derived` store | `invalidCells`（从 `userGrid` 派生）、`gameWon`（从 `userGrid` 和 `invalidCells` 派生）|
| `$store` 语法 | 所有 `.svelte` 文件中订阅 store |
| `$:` reactive statement | `hintsAvailable`、`buttonDisabled` 等计算属性 |

### 2. 哪些数据是响应式暴露给 UI 的？

- `$userGrid` — 完整棋盘（包含题目数字和用户输入）
- `$invalidCells` — 冲突格子列表
- `$canUndo` / `$canRedo` — 撤销/重做可用性
- `$gameWon` — 是否已完成游戏
- `$gamePaused` — 游戏是否暂停

### 3. 哪些状态留在领域对象内部（不对 UI 直接可见）？

- `_undoStack` — 撤销栈（`Game` 内部）
- `_redoStack` — 重做栈（`Game` 内部）
- `_current: Sudoku` — 当前 Sudoku 对象的引用（`Game` 内部）
- `_grid: number[][]` — Sudoku 内部的实际网格数组（`Sudoku` 内部）

UI 只能通过 Store Adapter 暴露的接口（`getGrid()`、`canUndo()`、`canRedo()`）访问这些数据，无法直接修改。

### 4. 如果不用 Store Adapter，而是直接 mutate 内部对象，会出现什么问题？

**示例（错误做法）：**

```js
// 直接修改 Sudoku 内部的二维数组
_game.getSudoku()._grid[0][0] = 5; // Svelte 完全不知道这件事！
```

**问题根源：**

Svelte 3 的响应式是基于**赋值触发**的（assignment-triggered reactivity）。`writable` store 只有在调用 `.set()` 或 `.update()` 时才会通知订阅者。如果直接修改 JavaScript 对象的内部字段，store 的引用没有变化，Svelte 无法检测到改变，**界面不会刷新**。

同理，对于二维数组：

```js
// 错误：直接修改数组元素
$userGrid[0][0] = 5;
// $userGrid 的引用没有变化，Svelte 不会重新渲染
```

正确做法是通过 `userGrid.set(newArray)` 触发 store 更新，或使用 `userGrid.update(...)` 并返回新值。

本项目通过 `syncFromGame()` 每次都调用 `userGrid.set(...)` 传入新的数组（由 `getGrid()` 深拷贝返回），保证 Svelte 能正确检测到变化。

---

## C. 改进说明

### 1. 相比 HW1，改进了什么？

| 方面 | HW1 | HW1.1 |
|------|-----|-------|
| 领域对象接入 | 只在测试中使用，UI 走旧逻辑 | UI 所有主要操作（输入、撤销、重做、提示）都通过领域对象 |
| Undo / Redo | UI 按钮存在但未连接，功能缺失 | 完整接入 `Game.undo()` / `Game.redo()`，按钮动态启用/禁用 |
| `userGrid.set()` | 直接修改二维数组 | 路由到 `Game.guess()`，历史记录正确维护 |
| `applyHint()` | 直接修改二维数组 | 路由到 `Game.guess()`，提示操作也进入撤销历史 |
| 新游戏时 | `userGrid` 独立重置 | `grid.subscribe` 触发 `Game` 重建，领域层与 UI 层始终同步 |

### 2. 为什么 HW1 中的做法不足以支撑真实接入？

HW1 中 `Sudoku` / `Game` 只在测试文件中被实例化和调用。真实 UI 继续使用原始的 `userGrid.update()` 直接操作二维数组，导致：

- `Game` 的 undo/redo 历史与 UI 实际状态完全脱节
- 领域对象的"校验"、"序列化"等能力无法发挥作用
- Undo/Redo 按钮形同虚设

### 3. 新设计的 trade-off

| 优点 | 缺点 |
|------|------|
| 领域逻辑集中在 `Game` / `Sudoku`，组件只做渲染 | 每次 `syncFromGame()` 都深拷贝一次 9×9 数组，有轻微性能开销 |
| Undo/Redo 历史完全由领域对象管理，逻辑清晰 | `applyHint` 提示操作现在也会进入撤销历史（可能不是所有用户期望的行为）|
| Store Adapter 是稳定的适配层，未来迁移到 Svelte 5 只需修改该层 | 领域对象本身不是响应式的，必须依赖 Adapter 的显式同步 |

---

## 课堂讨论准备

1. **你的 view 层直接消费的是谁？**
   消费的是 `@sudoku/stores/grid.js` 导出的 `userGrid`、`invalidCells`、`canUndo`、`canRedo` 这几个 Svelte store，而不是直接消费 `Game` 或 `Sudoku` 对象。

2. **为什么你的 UI 在领域对象变化后会刷新？**
   因为每次领域对象状态变化后，Store Adapter 都会调用 `userGrid.set(newGrid)` 显式通知 Svelte store，触发所有订阅组件的重渲染。

3. **你的方案中，响应式边界在哪里？**
   响应式边界在 `syncFromGame()` 函数处。领域对象内部是普通 JS 对象，边界之外的 Svelte store 是响应式的。每次跨越边界（域对象 → store）都通过显式 `set()` 完成。

4. **你的 `Sudoku` / `Game` 哪些状态对 UI 可见，哪些不可见？**
   - 可见（通过 store 暴露）：当前 grid、canUndo、canRedo
   - 不可见（内部封装）：_undoStack、_redoStack、_current（Sudoku 引用）

5. **如果将来迁移到 Svelte 5，你的哪一层最稳定，哪一层最可能改动？**
   - 最稳定：`Sudoku` / `Game` 领域对象（纯 JS，与框架无关）
   - 最可能改动：Store Adapter（`createUserGrid` 函数），需要将 `writable` store 替换为 Svelte 5 的 `$state` rune，`syncFromGame()` 的显式赋值可能变为响应式类的属性赋值。
