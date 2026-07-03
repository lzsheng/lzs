
# Bug: `jiti`（rsbuild config 加载器）对 `require()` 引入的 CJS 模块做 Proxy 包装，导致 Lightning CSS native binding 无法识别 `browserslist` targets，忽略目标浏览器

## Environment

| Package | Version |
|---------|---------|
| `@rsbuild/core` | 2.1.2 |
| `@rspack/core` | 2.1.2 |
| Node.js | 20.x |
| OS | Windows 11 |

## Description

`rsbuild.config.ts` 不是被原生 Node `require` 直接执行的，而是由 `@rsbuild/core` 内置的 `jiti`（`createJiti(..., { interopDefault: true })`）加载。当配置文件里通过 `require('./config/browserslist')` 引入一个**独立的 `.js` 模块**，并把它的导出值（一个 `browserslist` 查询字符串数组）传给：

- `output.overrideBrowserslist`
- `tools.lightningcssLoader.targets`
- `postcss-preset-env` 的 `browsers` 选项

构建产物会出现：

1. **`-webkit-transform` 等 vendor 前缀被完全去掉**（即使源码和第三方库 CSS 本身就带着这些前缀）。
2. **`top`/`right`/`bottom`/`left` 被合并成 `inset` 简写**，而 `inset` 需要 iOS 15+ / Android 87+ 才支持，与项目实际配置的目标浏览器（iOS ≥ 9 / Android ≥ 4.4）完全不兼容。

这个问题不仅出现在项目自己写的 CSS 里，也出现在 `antd-mobile-v2` 这类预编译第三方库的 CSS 里——库文件本身已经写好了所有必要前缀，构建后反而被去掉了。

**如果不通过 `require()` 引入外部模块，而是直接在 `rsbuild.config.ts` 文件内部写字面量数组，则完全没有问题**：

```ts
// ✅ 没问题 —— 文件内定义的字面量数组
const browserslist = [
    'iOS >= 9',
    'Android >= 4.4',
    'last 2 versions',
    '> 0.2%',
    'not dead',
];
```

```ts
// ❌ 有问题 —— 通过 require 从外部 .js 模块引入、内容完全相同的数组
const browserslist = require('./config/browserslist');
```

两种写法数组内容完全一致（`JSON.stringify` 结果相同），但构建结果截然不同。这是本 issue 排查过程中最终定位到根因的关键线索。

## Steps to Reproduce

### 1. 项目结构

```
demo2/
├── package.json
├── rsbuild.config.ts
├── index.html
├── config/
│   └── browserslist.js      ← 触发点：独立 .js 模块，通过 require() 引入
└── src/
    ├── index.tsx
    ├── App.tsx               ← 使用 antd-mobile-v2 (Modal / Toast / Flex)
    └── App.scss              ← 含 -webkit-transform、分开写的 top/right/bottom/left
```

### 2. `config/browserslist.js`

```js
module.exports = [
    'iOS >= 9',
    'Android >= 4.4',
    'last 2 versions',
    '> 0.2%',
    'not dead',
];
```

### 3. `rsbuild.config.ts` —— 触发点：`require()` 引入外部模块

```ts
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginSass } from '@rsbuild/plugin-sass';

// 触发点：从独立的 .js 文件 require 引入，而不是文件内的字面量数组
const browserslist = require('./config/browserslist');

export default defineConfig({
    plugins: [pluginReact(), pluginSass()],
    output: {
        polyfill: 'entry',
        overrideBrowserslist: browserslist,
    },
    tools: {
        lightningcssLoader: {
            targets: browserslist,
        },
        postcss: (opts) => {
            const autoprefixer = require('postcss-preset-env-v10')({
                browsers: browserslist,
            });
            // ...其余 postcss 插件（postcss-flexbugs-fixes / postcss-pxtorem / postcss-normalize）
            opts.postcssOptions.plugins.push(autoprefixer);
        },
    },
    source: {
        transformImport: [
            { libraryName: 'antd-mobile-v2', libraryDirectory: 'es', style: 'css' },
        ],
    },
});
```

### 4. `src/App.scss` —— 业务代码里分开写的 `top/right/bottom/left`

```scss
.absolute-cover {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    right: 0;
}
```

### 5. `src/App.tsx` —— 引入 antd-mobile-v2 组件，走完整的 loader + minimizer 链路

```tsx
import { Modal, Toast, Flex } from 'antd-mobile-v2';
```

### 6. 执行构建

```bash
pnpm install && rsbuild build
```

## Expected Output

目标浏览器是 `iOS >= 9` / `Android >= 4.4`，因此：

- `-webkit-transform` 等前缀应当被**保留**。
- `top`/`right`/`bottom`/`left` 应保持**分开书写**，不应合并成 `inset`（该简写需要 iOS 15+ / Android 87+）。

```css
/* ✅ 期望 */
.absolute-cover {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    right: 0;
}
.am-modal-wrap {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    right: 0;
    -webkit-transform: translateZ(1px);
    transform: translateZ(1px);
}
```

## Actual Output（本仓库实测，`rsbuild build` 产物）

```css
/* ❌ 实际 —— index.css */
.absolute-cover{position:absolute;inset:0}
.fixed-bar{
    position:fixed;
    inset:auto 0 0;                 /* ← top/right/bottom/left 被合并 */
    transform:translateY(0);         /* ← -webkit-transform 前缀丢失 */
    ...
}

/* ❌ 实际 —— antd-mobile-v2 组件的 CSS（143.css） */
.am-modal-wrap{
    position:fixed;
    inset:0;                         /* ← 同样被合并，iOS 9 不支持 */
    ...
    transform:translateZ(1px)        /* ← -webkit-transform 丢失 */
}
```

实测两份构建产物里 `-webkit-transform` 出现次数均为 **0**（源码和 antd-mobile-v2 库文件里原本都带着这个前缀）。

## Root Cause Analysis

排查过程中依次验证并排除了以下几个方向（均**不是**根因）：

1. **不是** `LightningCssMinimizerRspackPlugin` 不接受字符串数组 targets 的问题——已用裸的 `@rspack/core` API 分别测试过 `{ targets: [...] }` 和 rsbuild 实际传的 `{ minimizerOptions: { targets: [...], errorRecovery: true } }` 两种结构，两者在独立场景下都能正确输出（保留前缀、不使用 `inset`）。
2. **不是** `@rsbuild/core` 2.1.1 / 2.1.2 版本差异——两个版本上都能复现同样的问题，且 `@rspack/core` 与 `@rspack/binding` 的 dist 代码和 native 二进制在两个仓库中经 MD5 校验完全一致。
3. **不是** `caniuse-lite` 数据过期——用项目实际解析路径调用 `browserslist(['iOS >= 9', ...])`，能正确展开出全部 iOS 9+ 的目标版本。
4. **不是**"同一个数组引用被多处配置项共享导致被就地修改（mutate）"——在配置执行前后打印 `JSON.stringify(browserslist)`，内容始终不变，没有被修改的痕迹。字面量数组同样被三处配置项共享同一引用，却完全没有问题，可见"共享引用"本身不是根因。

**真正的根因**：`rsbuild.config.ts` 由 `@rsbuild/core` 内部的 `jiti`（`createJiti(__filename, { interopDefault: true })`）加载执行，而不是原生 `require`/`ts-node`。当配置文件内部再对**其他 `.js` 模块**执行 `require()` 时，jiti 会对该模块的 `module.exports` 返回值进行 Proxy 包装（用于支持它自身的循环依赖处理 / 懒加载等机制）。

实测验证：

```js
const utilTypes = require('util').types;
const fromRequire = require('./config/browserslist');
const literal = ['iOS >= 9', 'Android >= 4.4'];

utilTypes.isProxy(fromRequire); // → true
utilTypes.isProxy(literal);     // → false
```

- 在配置文件**内部**直接写的字面量数组是原生 `Array`，`isProxy` 为 `false`。
- 通过 `require()` 从**外部 `.js` 文件**引入的数组被 jiti 包装成了 `Proxy(Array)`，`isProxy` 为 `true`。

Lightning CSS 的 native binding（Rust 侧通过 N-API 读取 JS 侧传入的 `targets` 数组）在识别这个 Proxy 包装的数组时，未能按预期读取到其中的浏览器查询字符串，导致 Rust 侧实际拿到的 targets 是无效/空的，进而 fallback 到"不带任何浏览器约束"的现代化处理路径——表现为 `-webkit-transform` 被当作冗余前缀去掉、`top/right/bottom/left` 被合并成 `inset`。

**决定性验证**：把 `require()` 的结果用展开语法转成一份全新的原生数组，bug 立即消失：

```ts
// ✅ 用展开语法剥离 Proxy 包装，构建结果恢复正常
const browserslist = [...require('./config/browserslist')];
```

## Verified Fix

有两种同样有效的修复方式，本质都是让最终传给 Lightning CSS 的 `targets` 是一个**原生数组**，而不是被 jiti 包装过的 Proxy：

### 方式一：用展开语法剥离 Proxy 包装

```ts
const browserslist = [...require('./config/browserslist')];
```

### 方式二（本仓库真实项目采用）：把配置模块导出为工厂函数

```js
// config/browserslist.js —— 修复后
module.exports = function () {
    return [
        'iOS >= 9',
        'Android >= 4.4',
        'last 2 versions',
        '> 0.2%',
        'not dead',
    ];
};
```

```ts
// rsbuild.config.ts —— 修复后
const getBrowserslist = require('./config/browserslist');

export default defineConfig({
    output: {
        overrideBrowserslist: getBrowserslist(),
    },
    tools: {
        lightningcssLoader: {
            targets: getBrowserslist(),
        },
        postcss: (opts) => {
            const autoprefixer = require('postcss-preset-env-v10')({
                browsers: getBrowserslist(),
            });
            opts.postcssOptions.plugins.push(autoprefixer);
        },
    },
});
```

工厂函数每次调用时，函数体内的 `return [...]` 是在**调用时、在当前执行上下文里**新建的字面量数组，不是 jiti 包装过的 `module.exports` 本身，因此天然是原生数组，绕开了 Proxy 包装问题。

修复后在真实项目（`tamp-h5`、`tamp-tra`）和本仓库 demo2 上均验证通过：`-webkit-transform` 全部保留，未出现任何不兼容的 `inset` 简写。

同时移除了此前作为临时规避手段引入的 `@rsbuild/plugin-css-minimizer`（cssnano）—— 该 workaround 只是绕开了 Lightning CSS 压缩器，并未解决 Proxy 包装导致 targets 失效的根本问题，修复后不再需要。

## Reproduction in this repo

本仓库 `demo2/` 目前的配置（`config/browserslist.js` 导出普通数组 + `rsbuild.config.ts` 通过 `require()` 引入）即为**未修复、可稳定复现问题的版本**，用于验证根因和向 rsbuild/rspack 团队提交上游 issue。

若需查看修复后的效果，任选以下一种方式：

- 把 `rsbuild.config.ts` 中的 `const browserslist = require('./config/browserslist');` 改成 `const browserslist = [...require('./config/browserslist')];`
- 或把 `config/browserslist.js` 改成工厂函数写法，并同步把 `rsbuild.config.ts` 里三处 `browserslist` 改成 `getBrowserslist()` 调用

## Suggested upstream fix

这个问题的根源在 `jiti` 对 `require()` 引入模块的 Proxy 包装与 Rspack/Lightning CSS native binding 的数组类型识别之间不兼容。可能的上游修复方向：

- `@rsbuild/core` 在把用户配置中的数组类值（如 `overrideBrowserslist`、`lightningcssLoader.targets`）传给 rspack / native binding 之前，主动做一次 `Array.isArray` 校验 + 浅拷贝（如 `Array.from(value)` 或展开语法），消除 Proxy 包装带来的兼容性问题。
- 或者 `jiti` 提供选项，允许配置文件中 `require()` 引入的普通数据模块不被 Proxy 包装（目前的包装可能是为了支持热更新等场景，但对纯数据模块并无必要）。
